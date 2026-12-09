import { supabase } from "./supabase";

type TablaRealtime = "productos" | "categorias" | "configuracion" | "pedidos";

interface EntradaSuscripcion {
  listeners: Set<() => void>;
  channel: ReturnType<typeof supabase.channel> | null;
  debounceTimer: ReturnType<typeof setTimeout> | null;
  retryTimer: ReturnType<typeof setTimeout> | null;
  retryDelayMs: number;
  filter?: string;
}

const canales = new Map<string, EntradaSuscripcion>();
let globalesInicializados = false;
// Contador para dar a cada canal un topic único. supabase.channel(nombre) devuelve
// el canal existente si ya hay uno con ese topic, y removeChannel() es asíncrono:
// reconectar con el mismo nombre devolvía el canal viejo (ya suscripto o cerrándose),
// .on() lanzaba excepción y la tabla quedaba sin tiempo real hasta recargar.
let secuenciaCanal = 0;
let ultimoResyncGlobal = 0;

function obtenerClave(tabla: TablaRealtime, filter?: string): string {
  return filter ? `${tabla}:${filter}` : tabla;
}

function notificarListenersConDebounce(clave: string) {
  const entrada = canales.get(clave);
  if (!entrada) return;

  if (entrada.debounceTimer) clearTimeout(entrada.debounceTimer);
  entrada.debounceTimer = setTimeout(() => {
    const actual = canales.get(clave);
    if (!actual) return;
    actual.listeners.forEach((cb) => {
      try {
        cb();
      } catch (err) {
        console.error("Error en callback realtime:", err);
      }
    });
  }, 150);
}

function conectarCanal(clave: string, tabla: TablaRealtime, filter?: string) {
  const entrada = canales.get(clave);
  if (!entrada || entrada.listeners.size === 0) return;

  if (entrada.retryTimer) {
    clearTimeout(entrada.retryTimer);
    entrada.retryTimer = null;
  }
  if (entrada.channel) {
    const viejo = entrada.channel;
    entrada.channel = null;
    void supabase.removeChannel(viejo);
  }

  const pgConfig: {
    event: "*";
    schema: "public";
    table: string;
    filter?: string;
  } = {
    event: "*",
    schema: "public",
    table: tabla,
  };
  if (filter) {
    pgConfig.filter = filter;
  }

  secuenciaCanal += 1;
  const channel = supabase
    .channel(`rt-shared-${clave}-${secuenciaCanal}`)
    .on("postgres_changes", pgConfig, () => {
      notificarListenersConDebounce(clave);
    });
  entrada.channel = channel;

  channel.subscribe((status) => {
      const actual = canales.get(clave);
      if (!actual || actual.listeners.size === 0) return;
      // Ignorar eventos de canales viejos (p. ej. el CLOSED que emite un canal
      // reemplazado al removerse); si no, disparaban reconexiones en bucle.
      if (actual.channel !== channel) return;

      if (status === "SUBSCRIBED") {
        actual.retryDelayMs = 2000;
        return;
      }

      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (actual.retryTimer) clearTimeout(actual.retryTimer);
        const delay = actual.retryDelayMs;
        actual.retryDelayMs = Math.min(actual.retryDelayMs * 2, 30000);

        actual.retryTimer = setTimeout(() => {
          const vigente = canales.get(clave);
          if (vigente && vigente.listeners.size > 0) {
            conectarCanal(clave, tabla, filter);
            notificarListenersConDebounce(clave);
          }
        }, delay);
      }
    });
}

function resincronizarTodos() {
  const ahora = Date.now();
  if (ahora - ultimoResyncGlobal < 1500) return;
  ultimoResyncGlobal = ahora;

  canales.forEach((entrada, clave) => {
    if (entrada.listeners.size === 0) return;
    const [tabla, ...resto] = clave.split(":");
    const filter = resto.length > 0 ? resto.join(":") : undefined;

    if (!entrada.channel || entrada.channel.state !== "joined") {
      conectarCanal(clave, tabla as TablaRealtime, filter);
    }
    entrada.listeners.forEach((cb) => {
      try {
        cb();
      } catch (err) {
        console.error("Error al resincronizar:", err);
      }
    });
  });
}

function asegurarListenersGlobales() {
  if (globalesInicializados || typeof window === "undefined") return;
  globalesInicializados = true;

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      resincronizarTodos();
    }
  });

  window.addEventListener("online", () => {
    resincronizarTodos();
  });
}

/**
 * Suscribe un callback a cambios en una tabla de Supabase sin duplicar canales.
 * Recupera automáticamente la conexión ante cortes o reactivación de pestaña.
 */
export function suscribirTablaRealtime(
  tabla: TablaRealtime,
  onCambio: () => void,
  filter?: string
): () => void {
  asegurarListenersGlobales();

  const clave = obtenerClave(tabla, filter);
  let entrada = canales.get(clave);

  if (!entrada) {
    entrada = {
      listeners: new Set(),
      channel: null,
      debounceTimer: null,
      retryTimer: null,
      retryDelayMs: 2000,
      filter,
    };
    canales.set(clave, entrada);
  }

  const estabaVacia = entrada.listeners.size === 0;
  entrada.listeners.add(onCambio);

  if (estabaVacia || !entrada.channel) {
    conectarCanal(clave, tabla, filter);
  }

  return () => {
    const actual = canales.get(clave);
    if (!actual) return;
    actual.listeners.delete(onCambio);

    if (actual.listeners.size === 0) {
      if (actual.debounceTimer) clearTimeout(actual.debounceTimer);
      if (actual.retryTimer) clearTimeout(actual.retryTimer);
      const canal = actual.channel;
      actual.channel = null;
      canales.delete(clave);
      if (canal) {
        void supabase.removeChannel(canal);
      }
    }
  };
}

"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../context/AuthContext";
import {
  useConfig,
  HorariosConfig,
  AccesoRapidoConfig,
  CONFIG_DEFAULTS,
} from "../../context/ConfigContext";
import { esUrlSegura, mensajeErrorUrl } from "../../lib/urlValidation";
import {
  REDES_SOCIALES_CATALOGO,
  RedSocialId,
  RedSocialItem,
  normalizarRedesSociales,
  validarUrlRedSocial,
} from "../../lib/redesSociales";
import { SocialIcon } from "../../components/SocialIcons";

const COLORES_DISPONIBLES = [
  { label: "Naranja", value: "#F5A623" },
  { label: "Azul institucional", value: "#1B87C8" },
  { label: "Verde", value: "#38A169" },
  { label: "Púrpura", value: "#805AD5" },
  { label: "Rojo", value: "#DC2626" },
  { label: "Dorado", value: "#D69E2E" },
];

const EMOJIS_SUGERIDOS = ["⏳", "🛒", "📦", "🌐", "⚙️", "👥", "📈", "🔧", "💬", "🏢", "🚚", "📑"];

export default function AdminConfiguracion() {
  const { user } = useAuth();
  const { refreshConfig } = useConfig();

  // Estados generales
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  // 1. Tienda y Ventas
  const [descuento, setDescuento] = useState(30);
  const [costoEnvio, setCostoEnvio] = useState(0);
  const [envioDomicilioHabilitado, setEnvioDomicilioHabilitado] = useState(true);
  const [formasPago, setFormasPago] = useState<string[]>([]);
  const [nuevaFormaPago, setNuevaFormaPago] = useState("");

  // 2. Contacto institucional
  const [telefono, setTelefono] = useState("");
  const [whatsappContacto, setWhatsappContacto] = useState("");
  const [emailContacto, setEmailContacto] = useState("");
  const [direccion, setDireccion] = useState("");

  // 3. Horarios
  const [horarios, setHorarios] = useState<HorariosConfig>(CONFIG_DEFAULTS.horarios);

  // 4. Redes sociales (6 redes fijas: Instagram, Facebook, WhatsApp, TikTok, YouTube, X)
  const [redesSociales, setRedesSociales] = useState<RedSocialItem[]>(
    () => normalizarRedesSociales([])
  );
  const puedeEditarRedes = user?.rol === "superadmin" || user?.rol === "admin";

  // 5. Accesos rápidos
  const [accesosRapidos, setAccesosRapidos] = useState<AccesoRapidoConfig[]>([]);

  // Textos de la tienda y marcas del filtro (superadmin)
  const [textoCatalogo, setTextoCatalogo] = useState("");
  const [textoPortada, setTextoPortada] = useState("");
  const [marcasFiltro, setMarcasFiltro] = useState<string[]>([]);
  const [modoMarcas, setModoMarcas] = useState<"todas" | "elegidas">("todas");
  // Valores tal como vinieron de la base, para enviar solo lo que cambió.
  const [textosOriginales, setTextosOriginales] = useState({ catalogo: "", portada: "", marcas: "[]" });
  const [marcasCatalogo, setMarcasCatalogo] = useState<{ marca: string; cantidad: number }[]>([]);
  const [cargandoMarcas, setCargandoMarcas] = useState(false);
  const [buscarMarca, setBuscarMarca] = useState("");
  const [nuevoAccesoEtiqueta, setNuevoAccesoEtiqueta] = useState("");
  const [nuevoAccesoIcono, setNuevoAccesoIcono] = useState("📌");
  const [nuevoAccesoUrl, setNuevoAccesoUrl] = useState("");
  const [nuevoAccesoColor, setNuevoAccesoColor] = useState("#1B87C8");
  const [nuevoAccesoRoles, setNuevoAccesoRoles] = useState<("superadmin" | "admin" | "vendedor")[]>([
    "superadmin",
    "admin",
    "vendedor",
  ]);

  useEffect(() => {
    async function fetchConfig() {
      try {
        const { data, error } = await supabase
          .from("configuracion")
          .select("*")
          .eq("id", 1)
          .single();

        if (!error && data) {
          setDescuento(data.descuento_porcentaje ?? CONFIG_DEFAULTS.descuento_porcentaje);
          setCostoEnvio(data.costo_envio ?? CONFIG_DEFAULTS.costo_envio);
          setEnvioDomicilioHabilitado(data.envio_domicilio_habilitado !== false);
          setFormasPago(Array.isArray(data.formas_pago) ? data.formas_pago : CONFIG_DEFAULTS.formas_pago);
          setTelefono(data.telefono || CONFIG_DEFAULTS.telefono);
          setWhatsappContacto(data.whatsapp_contacto || CONFIG_DEFAULTS.whatsapp_contacto);
          setEmailContacto(data.email_contacto || CONFIG_DEFAULTS.email_contacto);
          setDireccion(data.direccion || CONFIG_DEFAULTS.direccion);
          setHorarios(data.horarios && typeof data.horarios === "object" ? { ...CONFIG_DEFAULTS.horarios, ...data.horarios } : CONFIG_DEFAULTS.horarios);
          setRedesSociales(normalizarRedesSociales(data.redes_sociales));
          setAccesosRapidos(Array.isArray(data.accesos_rapidos) && data.accesos_rapidos.length > 0 ? data.accesos_rapidos : CONFIG_DEFAULTS.accesos_rapidos);
          const catalogo = typeof data.texto_catalogo === "string" ? data.texto_catalogo : "";
          const portada = typeof data.texto_portada === "string" ? data.texto_portada : "";
          const marcas: string[] = Array.isArray(data.marcas_filtro)
            ? data.marcas_filtro.filter((m: unknown): m is string => typeof m === "string")
            : [];
          setTextoCatalogo(catalogo || CONFIG_DEFAULTS.texto_catalogo);
          setTextoPortada(portada || CONFIG_DEFAULTS.texto_portada);
          setMarcasFiltro(marcas);
          setModoMarcas(marcas.length > 0 ? "elegidas" : "todas");
          setTextosOriginales({
            catalogo: catalogo || CONFIG_DEFAULTS.texto_catalogo,
            portada: portada || CONFIG_DEFAULTS.texto_portada,
            marcas: JSON.stringify(marcas),
          });
        }
      } catch (err) {
        console.error("Error al cargar configuración:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchConfig();
  }, []);

  // Marcas existentes en el catálogo (para elegir cuáles mostrar en el filtro)
  useEffect(() => {
    if (user?.rol !== "superadmin") return;
    let cancelado = false;
    async function cargarMarcas() {
      setCargandoMarcas(true);
      try {
        const conteo = new Map<string, number>();
        const lote = 1000;
        for (let desde = 0; desde < 50000; desde += lote) {
          const { data, error } = await supabase
            .from("productos")
            .select("marca")
            .eq("activo", true)
            .order("id")
            .range(desde, desde + lote - 1);
          if (error || !data) break;
          (data as { marca: string | null }[]).forEach(({ marca }) => {
            const m = (marca || "").trim();
            if (m) conteo.set(m, (conteo.get(m) || 0) + 1);
          });
          if (data.length < lote) break;
        }
        if (!cancelado) {
          setMarcasCatalogo(
            Array.from(conteo, ([marca, cantidad]) => ({ marca, cantidad })).sort((a, b) =>
              a.marca.localeCompare(b.marca, "es")
            )
          );
        }
      } finally {
        if (!cancelado) setCargandoMarcas(false);
      }
    }
    void cargarMarcas();
    return () => {
      cancelado = true;
    };
  }, [user?.rol]);

  // Marcas elegidas que ya no tienen productos activos también se listan, para poder quitarlas.
  const marcasListado = useMemo(() => {
    const existentes = new Set(marcasCatalogo.map((m) => m.marca));
    const huerfanas = marcasFiltro
      .filter((m) => !existentes.has(m))
      .map((marca) => ({ marca, cantidad: 0 }));
    const termino = buscarMarca.trim().toLowerCase();
    return [...marcasCatalogo, ...huerfanas].filter((m) => m.marca.toLowerCase().includes(termino));
  }, [marcasCatalogo, marcasFiltro, buscarMarca]);

  function alternarMarcaFiltro(marca: string) {
    setMarcasFiltro((prev) => (prev.includes(marca) ? prev.filter((m) => m !== marca) : [...prev, marca]));
  }

  // Handlers para formas de pago
  const agregarFormaPago = () => {
    if (nuevaFormaPago.trim() && !formasPago.includes(nuevaFormaPago.trim())) {
      setFormasPago([...formasPago, nuevaFormaPago.trim()]);
      setNuevaFormaPago("");
    }
  };

  const eliminarFormaPago = (index: number) => {
    setFormasPago(formasPago.filter((_, i) => i !== index));
  };

  // Handler para actualizar solo el enlace de una red social predefinida
  const actualizarEnlaceRedSocial = (id: RedSocialId, url: string) => {
    setRedesSociales((prev) =>
      prev.map((r) => (r.id === id ? { ...r, url, activo: Boolean(url.trim()) } : r))
    );
  };

  // Handlers para accesos rápidos
  const agregarAccesoRapido = () => {
    const errorUrl = mensajeErrorUrl(nuevoAccesoUrl);
    if (errorUrl) {
      setMensaje({ tipo: "error", texto: errorUrl });
      return;
    }
    if (!nuevoAccesoEtiqueta.trim()) {
      setMensaje({ tipo: "error", texto: "Ingresá una etiqueta para el acceso rápido." });
      return;
    }

    const nuevo: AccesoRapidoConfig = {
      id: `acc-${Date.now()}`,
      etiqueta: nuevoAccesoEtiqueta.trim(),
      icono: nuevoAccesoIcono || "📌",
      url: nuevoAccesoUrl.trim(),
      color: nuevoAccesoColor,
      rolesPermitidos: nuevoAccesoRoles.length > 0 ? nuevoAccesoRoles : ["superadmin"],
    };

    setAccesosRapidos([...accesosRapidos, nuevo]);
    setNuevoAccesoEtiqueta("");
    setNuevoAccesoUrl("");
    setNuevoAccesoIcono("📌");
  };

  const moverAcceso = (index: number, direccionMov: "arriba" | "abajo") => {
    const nuevoIndex = direccionMov === "arriba" ? index - 1 : index + 1;
    if (nuevoIndex < 0 || nuevoIndex >= accesosRapidos.length) return;
    const clon = [...accesosRapidos];
    const temp = clon[index];
    clon[index] = clon[nuevoIndex];
    clon[nuevoIndex] = temp;
    setAccesosRapidos(clon);
  };

  const eliminarAcceso = (id: string) => {
    setAccesosRapidos(accesosRapidos.filter((a) => a.id !== id));
  };

  const toggleRolAcceso = (
    accesoId: string,
    rol: "superadmin" | "admin" | "vendedor"
  ) => {
    setAccesosRapidos(
      accesosRapidos.map((a) => {
        if (a.id !== accesoId) return a;
        const yaTiene = a.rolesPermitidos?.includes(rol);
        const rolesActualizados = yaTiene
          ? a.rolesPermitidos.filter((r) => r !== rol)
          : [...(a.rolesPermitidos || []), rol];
        return {
          ...a,
          rolesPermitidos: rolesActualizados.length > 0 ? rolesActualizados : ["superadmin"],
        };
      })
    );
  };

  // Guardar en Supabase
  async function guardar() {
    setGuardando(true);
    setMensaje(null);

    // Validar URLs de accesos rápidos
    for (const a of accesosRapidos) {
      if (!esUrlSegura(a.url)) {
        setMensaje({
          tipo: "error",
          texto: `La URL del acceso '${a.etiqueta}' (${a.url}) no es segura. Debe iniciar con / o con https://`,
        });
        setGuardando(false);
        return;
      }
    }

    // Validar URLs de redes sociales (solo cuando el rol puede editarlas)
    const redesLimpias = redesSociales.map((r) => ({
      ...r,
      url: r.url.trim(),
      activo: Boolean(r.url.trim()),
    }));

    if (puedeEditarRedes) {
      for (const r of redesLimpias) {
        const resVal = validarUrlRedSocial(r.url);
        if (!resVal.valida) {
          setMensaje({
            tipo: "error",
            texto: `Enlace inválido para ${r.red}: ${resVal.error}`,
          });
          setGuardando(false);
          return;
        }
      }
    }

    const payload: Record<string, unknown> = {
      descuento_porcentaje: Number(descuento) || 0,
    };

    if (puedeEditarRedes) {
      payload.redes_sociales = redesLimpias.filter((r) => r.url.length > 0);
    }

    if (user?.rol === "superadmin") {
      payload.costo_envio = Number(costoEnvio) || 0;
      payload.envio_domicilio_habilitado = envioDomicilioHabilitado;
      payload.formas_pago = formasPago;
      payload.telefono = telefono.trim();
      payload.whatsapp_contacto = whatsappContacto.trim();
      payload.email_contacto = emailContacto.trim();
      payload.direccion = direccion.trim();
      payload.horarios = horarios;
      payload.accesos_rapidos = accesosRapidos;

      // Se envían solo si cambiaron, así guardar no falla si la migración de
      // textos/marcas todavía no se ejecutó en Supabase.
      if (textoCatalogo.trim() !== textosOriginales.catalogo) {
        payload.texto_catalogo =
          textoCatalogo.trim() === CONFIG_DEFAULTS.texto_catalogo ? null : textoCatalogo.trim();
      }
      if (textoPortada.trim() !== textosOriginales.portada) {
        payload.texto_portada =
          textoPortada.trim() === CONFIG_DEFAULTS.texto_portada ? null : textoPortada.trim();
      }
      const marcasAGuardar = modoMarcas === "elegidas" ? marcasFiltro : [];
      if (modoMarcas === "elegidas" && marcasFiltro.length === 0) {
        setMensaje({ tipo: "error", texto: "Elegí al menos una marca para el filtro, o marcá \"Todas las marcas\"." });
        setGuardando(false);
        return;
      }
      if (JSON.stringify(marcasAGuardar) !== textosOriginales.marcas) {
        payload.marcas_filtro = marcasAGuardar.length > 0 ? marcasAGuardar : null;
      }
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setMensaje({ tipo: "error", texto: "Tu sesión expiró. Volvé a iniciar sesión." });
        setGuardando(false);
        return;
      }

      const res = await fetch("/api/admin/configuracion", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setMensaje({
          tipo: "error",
          texto: `No se pudo guardar la configuración: ${json?.error || res.statusText}`,
        });
      } else {
        setMensaje({ tipo: "ok", texto: "¡Configuración actualizada y sincronizada en toda la web correctamente!" });
        if (user?.rol === "superadmin") {
          setTextosOriginales({
            catalogo: textoCatalogo.trim(),
            portada: textoPortada.trim(),
            marcas: JSON.stringify(modoMarcas === "elegidas" ? marcasFiltro : []),
          });
        }
        await refreshConfig();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error de red";
      setMensaje({ tipo: "error", texto: `Error al guardar configuración: ${msg}` });
    }

    setGuardando(false);
    setTimeout(() => setMensaje(null), 5000);
  }

  const inputStyle = {
    width: "100%",
    padding: "9px 12px",
    fontSize: "13px",
    borderRadius: "8px",
    border: "1.5px solid rgba(0,0,0,0.12)",
    outline: "none",
    background: "#fafafa",
  };

  const labelStyle = "block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5";

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16 text-gray-400">
        <div className="flex flex-col items-center gap-2">
          <div className="text-3xl animate-pulse">⚙️</div>
          <p className="text-sm">Cargando configuración...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto pb-16">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1
            className="font-black uppercase text-3xl sm:text-4xl leading-none text-gray-900"
            style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
          >
            Configuración del <span style={{ color: "#1B87C8" }}>Sitio</span>
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Personalizá los parámetros de la tienda, datos de contacto, horarios y accesos directos
          </p>
        </div>

        <button
          onClick={guardar}
          disabled={guardando}
          className="self-start sm:self-auto px-6 py-3 rounded-xl font-bold text-sm text-white transition-all shadow-md hover:brightness-105 disabled:opacity-50 flex items-center gap-2"
          style={{ background: "#1B87C8" }}
        >
          <span>{guardando ? "⏳" : "💾"}</span>
          <span>{guardando ? "Guardando cambios..." : "Guardar cambios"}</span>
        </button>
      </div>

      {mensaje && (
        <div
          className={`rounded-xl px-5 py-3.5 mb-6 text-sm font-semibold flex items-center gap-2 transition-all animate-fade-in ${
            mensaje.tipo === "error"
              ? "bg-red-50 text-red-700 border border-red-200"
              : "bg-emerald-50 text-emerald-800 border border-emerald-200"
          }`}
        >
          <span>{mensaje.tipo === "error" ? "❌" : "✅"}</span>
          <span>{mensaje.texto}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* COLUMNA 1: TIENDA, VENTAS Y CONTACTO */}
        <div className="flex flex-col gap-8">
          {/* SECCIÓN 1: PARÁMETROS DE VENTA */}
          <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs flex flex-col gap-5">
            <div className="flex items-center gap-2 border-b border-black/8 pb-3">
              <span className="text-xl">🏷️</span>
              <h3 className="font-black text-lg uppercase text-gray-900" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>
                Descuento y Pagos
              </h3>
            </div>

            <div>
              <label className={labelStyle}>Porcentaje de descuento en Banner Principal</label>
              <p className="text-xs text-gray-400 mb-2">Se muestra en "HASTA X% DE DESCUENTO" en la portada.</p>
              <div className="flex items-center gap-2 w-36">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={descuento}
                  onChange={(e) => setDescuento(Number(e.target.value))}
                  style={inputStyle}
                  className="font-bold text-center"
                />
                <span className="font-bold text-gray-700">%</span>
              </div>
            </div>

            {user?.rol === "superadmin" && (
              <>
                <div className="border-t border-black/5 pt-4">
                  <label className={labelStyle}>Envío a domicilio</label>
                  <p className="text-xs text-gray-400 mb-2">
                    Si lo desactivás, los clientes solo podrán elegir retiro en el local al comprar.
                  </p>
                  <label className="inline-flex items-center gap-3 cursor-pointer select-none">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={envioDomicilioHabilitado}
                      onClick={() => setEnvioDomicilioHabilitado((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        envioDomicilioHabilitado ? "bg-[#38A169]" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                          envioDomicilioHabilitado ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                    <span className={`text-sm font-bold ${envioDomicilioHabilitado ? "text-[#38A169]" : "text-gray-500"}`}>
                      {envioDomicilioHabilitado ? "Habilitado" : "Deshabilitado (solo retiro en el local)"}
                    </span>
                  </label>
                </div>

                <div className={`border-t border-black/5 pt-4 ${envioDomicilioHabilitado ? "" : "opacity-50"}`}>
                  <label className={labelStyle}>Costo fijo de envío a domicilio ($)</label>
                  <p className="text-xs text-gray-400 mb-2">Se sumará automáticamente en el checkout para entrega a domicilio.</p>
                  <div className="w-48">
                    <input
                      type="number"
                      min={0}
                      value={costoEnvio}
                      onChange={(e) => setCostoEnvio(Number(e.target.value))}
                      style={inputStyle}
                      placeholder="0"
                    />
                  </div>
                </div>

                <div className="border-t border-black/5 pt-4">
                  <label className={labelStyle}>Formas de pago aceptadas</label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      placeholder="Ej. Cheque a 30 días"
                      value={nuevaFormaPago}
                      onChange={(e) => setNuevaFormaPago(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          agregarFormaPago();
                        }
                      }}
                      style={inputStyle}
                    />
                    <button
                      type="button"
                      onClick={agregarFormaPago}
                      className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#1B87C8] hover:bg-[#1569A0] transition-colors"
                    >
                      Agregar
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 mt-2">
                    {formasPago.map((fp, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200"
                      >
                        {fp}
                        <button
                          type="button"
                          onClick={() => eliminarFormaPago(i)}
                          className="text-gray-400 hover:text-red-500 font-bold ml-1"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* SECCIÓN: TEXTOS Y FILTROS DE LA TIENDA (SOLO SUPERADMIN) */}
          {user?.rol === "superadmin" && (
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs flex flex-col gap-5">
              <div className="flex items-center gap-2 border-b border-black/8 pb-3">
                <span className="text-xl">🛍️</span>
                <h3 className="font-black text-lg uppercase text-gray-900" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>
                  Textos y Filtros de la Tienda
                </h3>
              </div>

              <div>
                <label className={labelStyle}>Texto de la página Productos</label>
                <p className="text-xs text-gray-400 mb-2">Aparece debajo de &quot;Catálogo de Productos&quot;.</p>
                <input
                  type="text"
                  maxLength={300}
                  value={textoCatalogo}
                  onChange={(e) => setTextoCatalogo(e.target.value)}
                  style={inputStyle}
                  placeholder={CONFIG_DEFAULTS.texto_catalogo}
                />
              </div>

              <div>
                <label className={labelStyle}>Texto de la portada</label>
                <p className="text-xs text-gray-400 mb-2">Aparece debajo de &quot;Todo para tu obra y hogar&quot; en la página de inicio.</p>
                <textarea
                  maxLength={300}
                  rows={2}
                  value={textoPortada}
                  onChange={(e) => setTextoPortada(e.target.value)}
                  style={{ ...inputStyle, resize: "vertical" }}
                  placeholder={CONFIG_DEFAULTS.texto_portada}
                />
              </div>

              <div className="border-t border-black/5 pt-4">
                <label className={labelStyle}>Marcas en el filtro de búsqueda</label>
                <p className="text-xs text-gray-400 mb-3">
                  Elegí qué marcas pueden filtrar los clientes en la página Productos.
                </p>
                <div className="flex flex-col sm:flex-row gap-2 mb-3">
                  <label className={`flex-1 flex items-start gap-2 p-3 rounded-xl border cursor-pointer ${modoMarcas === "todas" ? "border-[#1B87C8] bg-[#F0F7FD]" : "border-black/10"}`}>
                    <input
                      type="radio"
                      name="modo-marcas"
                      checked={modoMarcas === "todas"}
                      onChange={() => setModoMarcas("todas")}
                      className="mt-0.5 accent-[#1B87C8]"
                    />
                    <span>
                      <span className="block text-sm font-bold text-gray-900">Todas las marcas</span>
                      <span className="block text-xs text-gray-500">Se muestran automáticamente las de los productos activos.</span>
                    </span>
                  </label>
                  <label className={`flex-1 flex items-start gap-2 p-3 rounded-xl border cursor-pointer ${modoMarcas === "elegidas" ? "border-[#1B87C8] bg-[#F0F7FD]" : "border-black/10"}`}>
                    <input
                      type="radio"
                      name="modo-marcas"
                      checked={modoMarcas === "elegidas"}
                      onChange={() => setModoMarcas("elegidas")}
                      className="mt-0.5 accent-[#1B87C8]"
                    />
                    <span>
                      <span className="block text-sm font-bold text-gray-900">Solo las que elija</span>
                      <span className="block text-xs text-gray-500">Las demás no aparecen como filtro.</span>
                    </span>
                  </label>
                </div>

                {modoMarcas === "elegidas" && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        placeholder="Buscar marca..."
                        value={buscarMarca}
                        onChange={(e) => setBuscarMarca(e.target.value)}
                        style={{ ...inputStyle, width: "auto", flex: 1, minWidth: 160 }}
                      />
                      <button
                        type="button"
                        onClick={() => setMarcasFiltro(marcasCatalogo.map((m) => m.marca))}
                        className="text-xs font-semibold text-[#1B87C8] hover:underline"
                      >
                        Seleccionar todas
                      </button>
                      <button
                        type="button"
                        onClick={() => setMarcasFiltro([])}
                        className="text-xs font-semibold text-gray-500 hover:underline"
                      >
                        Ninguna
                      </button>
                    </div>
                    <p className="text-xs text-gray-500">
                      <strong>{marcasFiltro.length}</strong> de {marcasCatalogo.length} marcas seleccionadas
                    </p>
                    <div className="max-h-64 overflow-y-auto rounded-xl border border-black/8 p-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                      {cargandoMarcas && <span className="text-xs text-gray-400">Cargando marcas...</span>}
                      {!cargandoMarcas && marcasListado.length === 0 && (
                        <span className="text-xs text-gray-400">No hay marcas que coincidan.</span>
                      )}
                      {marcasListado.map(({ marca, cantidad }) => (
                        <label key={marca} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={marcasFiltro.includes(marca)}
                            onChange={() => alternarMarcaFiltro(marca)}
                            className="accent-[#1B87C8] h-4 w-4"
                          />
                          <span className="flex-1 truncate">{marca}</span>
                          <span className={`text-xs ${cantidad === 0 ? "text-amber-600" : "text-gray-400"}`}>
                            {cantidad === 0 ? "sin productos" : cantidad}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECCIÓN 2: DATOS DE CONTACTO (SOLO SUPERADMIN) */}
          {user?.rol === "superadmin" && (
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs flex flex-col gap-4">
              <div className="flex items-center gap-2 border-b border-black/8 pb-3">
                <span className="text-xl">📍</span>
                <h3 className="font-black text-lg uppercase text-gray-900" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>
                  Datos de Contacto Institucionales
                </h3>
              </div>

              <div>
                <label className={labelStyle}>Dirección física</label>
                <input
                  type="text"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  style={inputStyle}
                  placeholder="Ignacio Crespo 1136, Recreo — Santa Fe"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelStyle}>Teléfono institucional</label>
                  <input
                    type="text"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    style={inputStyle}
                    placeholder="(0342) 5128458"
                  />
                </div>
                <div>
                  <label className={labelStyle}>WhatsApp de atención (sin 0 ni 15)</label>
                  <input
                    type="text"
                    value={whatsappContacto}
                    onChange={(e) => setWhatsappContacto(e.target.value)}
                    style={inputStyle}
                    placeholder="3425128458"
                  />
                </div>
              </div>

              <div>
                <label className={labelStyle}>Email de contacto oficial</label>
                <input
                  type="email"
                  value={emailContacto}
                  onChange={(e) => setEmailContacto(e.target.value)}
                  style={inputStyle}
                  placeholder="electricidadnestorrecreo@gmail.com"
                />
              </div>
            </div>
          )}

          {/* SECCIÓN 3: HORARIOS DE ATENCIÓN (SOLO SUPERADMIN) */}
          {user?.rol === "superadmin" && (
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs flex flex-col gap-4">
              <div className="flex items-center gap-2 border-b border-black/8 pb-3">
                <span className="text-xl">🕐</span>
                <h3 className="font-black text-lg uppercase text-gray-900" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>
                  Horarios de Atención
                </h3>
              </div>

              <div className="flex flex-col gap-3">
                <div>
                  <label className={labelStyle}>Lunes a Viernes</label>
                  <input
                    type="text"
                    value={horarios.dias_semana}
                    onChange={(e) => setHorarios({ ...horarios, dias_semana: e.target.value })}
                    style={inputStyle}
                    placeholder="Lun–Vie 8:00–18:00"
                  />
                </div>

                <div>
                  <label className={labelStyle}>Sábados</label>
                  <input
                    type="text"
                    value={horarios.sabados}
                    onChange={(e) => setHorarios({ ...horarios, sabados: e.target.value })}
                    style={inputStyle}
                    placeholder="Sáb 8:00–13:00"
                  />
                </div>

                <div>
                  <label className={labelStyle}>Domingos / Feriados</label>
                  <input
                    type="text"
                    value={horarios.domingos}
                    onChange={(e) => setHorarios({ ...horarios, domingos: e.target.value })}
                    style={inputStyle}
                    placeholder="Cerrado"
                  />
                </div>
              </div>

              {/* VISTA PREVIA HORARIOS */}
              <div className="mt-3 p-3.5 rounded-xl bg-gray-900 text-white text-xs">
                <span className="text-[10px] font-bold uppercase text-gray-400 block mb-1">
                  Vista previa en Barra Superior:
                </span>
                <span className="font-mono text-gray-200">
                  🕐 {horarios.dias_semana || "Lun–Vie 8:00–18:00"} | {horarios.sabados || "Sáb 8:00–13:00"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* COLUMNA 2: ACCESOS RÁPIDOS Y REDES SOCIALES */}
        <div className="flex flex-col gap-8">
          {/* SECCIÓN 4: ACCESOS RÁPIDOS DEL DASHBOARD (SOLO SUPERADMIN) */}
          {user?.rol === "superadmin" && (
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-black/8 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl">⚡</span>
                  <h3 className="font-black text-lg uppercase text-gray-900" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>
                    Accesos Rápidos del Dashboard ({accesosRapidos.length})
                  </h3>
                </div>
              </div>

              {/* Lista actual con reordenamiento y casillas de roles */}
              <div className="flex flex-col gap-3">
                {accesosRapidos.map((acc, idx) => (
                  <div
                    key={acc.id}
                    className="p-4 rounded-xl border border-black/8 bg-gray-50 flex flex-col gap-3 transition-all hover:bg-white hover:shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shadow-xs"
                          style={{ background: `${acc.color}20`, border: `1px solid ${acc.color}40` }}
                        >
                          {acc.icono}
                        </span>
                        <div>
                          <div className="text-sm font-bold text-gray-900">{acc.etiqueta}</div>
                          <div className="text-xs text-gray-400 font-mono truncate max-w-[220px]">
                            {acc.url}
                          </div>
                        </div>
                      </div>

                      {/* Botones de orden y borrado */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moverAcceso(idx, "arriba")}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg border border-black/10 text-xs font-bold hover:bg-gray-100 disabled:opacity-30"
                          title="Subir posición"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          onClick={() => moverAcceso(idx, "abajo")}
                          disabled={idx === accesosRapidos.length - 1}
                          className="p-1.5 rounded-lg border border-black/10 text-xs font-bold hover:bg-gray-100 disabled:opacity-30"
                          title="Bajar posición"
                        >
                          ▼
                        </button>
                        <button
                          type="button"
                          onClick={() => eliminarAcceso(acc.id)}
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 text-xs font-bold ml-1"
                          title="Eliminar acceso"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>

                    {/* Casillas de Roles Permitidos */}
                    <div className="pt-2 border-t border-black/5 flex flex-wrap items-center gap-4 text-xs">
                      <span className="font-bold text-gray-500 text-[11px] uppercase">Visible para:</span>
                      <label className="flex items-center gap-1.5 text-purple-700 font-bold cursor-default">
                        <input type="checkbox" checked disabled className="accent-purple-600 rounded" />
                        Superadmin
                      </label>
                      <label className="flex items-center gap-1.5 text-blue-700 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={acc.rolesPermitidos?.includes("admin")}
                          onChange={() => toggleRolAcceso(acc.id, "admin")}
                          className="accent-[#1B87C8] rounded cursor-pointer"
                        />
                        Administrador
                      </label>
                      <label className="flex items-center gap-1.5 text-emerald-700 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={acc.rolesPermitidos?.includes("vendedor")}
                          onChange={() => toggleRolAcceso(acc.id, "vendedor")}
                          className="accent-emerald-600 rounded cursor-pointer"
                        />
                        Vendedor
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              {/* Formulario para agregar nuevo acceso */}
              <div className="p-4 rounded-xl border border-dashed border-[#1B87C8]/40 bg-[#F0F7FD] flex flex-col gap-3">
                <span className="text-xs font-bold uppercase text-[#1B87C8]">Agregar nuevo acceso rápido</span>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <input
                      type="text"
                      placeholder="Etiqueta (ej: Nuevo Pedido)"
                      value={nuevoAccesoEtiqueta}
                      onChange={(e) => setNuevoAccesoEtiqueta(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <select
                      value={nuevoAccesoIcono}
                      onChange={(e) => setNuevoAccesoIcono(e.target.value)}
                      style={inputStyle}
                    >
                      {EMOJIS_SUGERIDOS.map((e) => (
                        <option key={e} value={e}>{e}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <input
                      type="text"
                      placeholder="URL (ej: /admin/productos o https://...)"
                      value={nuevoAccesoUrl}
                      onChange={(e) => setNuevoAccesoUrl(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <select
                      value={nuevoAccesoColor}
                      onChange={(e) => setNuevoAccesoColor(e.target.value)}
                      style={inputStyle}
                    >
                      {COLORES_DISPONIBLES.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={nuevoAccesoRoles.includes("admin")}
                        onChange={(e) => {
                          if (e.target.checked) setNuevoAccesoRoles([...nuevoAccesoRoles, "admin"]);
                          else setNuevoAccesoRoles(nuevoAccesoRoles.filter((r) => r !== "admin"));
                        }}
                      />
                      Admin
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={nuevoAccesoRoles.includes("vendedor")}
                        onChange={(e) => {
                          if (e.target.checked) setNuevoAccesoRoles([...nuevoAccesoRoles, "vendedor"]);
                          else setNuevoAccesoRoles(nuevoAccesoRoles.filter((r) => r !== "vendedor"));
                        }}
                      />
                      Vendedor
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={agregarAccesoRapido}
                    className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#1B87C8] hover:bg-[#1569A0] transition-colors ml-auto"
                  >
                    + Agregar acceso
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SECCIÓN 5: REDES SOCIALES (SUPERADMIN Y ADMINISTRADOR) */}
          {puedeEditarRedes && (
            <div className="bg-white rounded-2xl p-6 border border-black/8 shadow-xs flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-black/8 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🌐</span>
                  <div>
                    <h3 className="font-black text-lg uppercase text-gray-900" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>
                      Redes Sociales
                    </h3>
                    <p className="text-xs text-gray-400">
                      Cargá únicamente el enlace de cada red. Las redes vacías no se mostrarán en el sitio.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {REDES_SOCIALES_CATALOGO.map((meta) => {
                  const actual = redesSociales.find((r) => r.id === meta.id);
                  const urlVal = actual?.url || "";
                  const validacion = validarUrlRedSocial(urlVal);
                  return (
                    <div key={meta.id} className="flex flex-col gap-1">
                      <label className="text-xs font-bold text-gray-700 flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-gray-900 text-white flex items-center justify-center flex-shrink-0">
                          <SocialIcon id={meta.id} className="w-3.5 h-3.5" />
                        </span>
                        <span>{meta.nombre}</span>
                        {urlVal.trim() && validacion.valida && (
                          <span className="ml-auto text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                            Visible
                          </span>
                        )}
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          placeholder={meta.placeholder}
                          value={urlVal}
                          onChange={(e) => actualizarEnlaceRedSocial(meta.id, e.target.value)}
                          style={{
                            ...inputStyle,
                            borderColor: !validacion.valida ? "#DC2626" : "rgba(0,0,0,0.12)",
                          }}
                        />
                        {urlVal && (
                          <button
                            type="button"
                            onClick={() => actualizarEnlaceRedSocial(meta.id, "")}
                            className="px-3 py-2 rounded-lg text-xs font-semibold text-gray-500 hover:text-red-600 hover:bg-red-50 border border-black/10 transition-colors cursor-pointer"
                            title={`Quitar enlace de ${meta.nombre}`}
                          >
                            Limpiar
                          </button>
                        )}
                      </div>
                      {!validacion.valida && (
                        <span className="text-[11px] text-red-600 font-medium">
                          {validacion.error}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* VISTA PREVIA DE REDES ACTIVAS */}
              <div className="p-4 rounded-xl bg-[#1A1A1A] text-white flex flex-col gap-2">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">
                  Vista previa de íconos visibles en la barra y pie de página:
                </span>
                <div className="flex flex-wrap gap-2">
                  {redesSociales.filter((r) => r.url.trim() && validarUrlRedSocial(r.url).valida).length > 0 ? (
                    redesSociales
                      .filter((r) => r.url.trim() && validarUrlRedSocial(r.url).valida)
                      .map((r) => (
                        <div
                          key={r.id}
                          className="w-9 h-9 rounded-full flex items-center justify-center"
                          style={{ background: "rgba(255,255,255,0.12)", color: "white" }}
                          title={r.red}
                        >
                          <SocialIcon id={r.id} className="w-4 h-4" />
                        </div>
                      ))
                  ) : (
                    <span className="text-xs text-gray-400">
                      Ninguna red configurada por el momento (no se mostrará la barra flotante).
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCart } from "../context/CartContext";
import { useCategorias } from "../context/CategoriasContext";
import { useConfig } from "../context/ConfigContext";
import { supabase } from "../lib/supabase";
import { suscribirTablaRealtime } from "../lib/realtimeManager";
import ProductDetailModal from "../components/ProductDetailModal";
import { iconoCategoria } from "../lib/categorias";
import PrecioProducto from "../components/PrecioProducto";
import { colsProductoPublicas, esErrorFaltaPrecioAnterior, formatoPrecio } from "../lib/productos";

interface Producto {
  id: string;
  nombre: string;
  marca: string;
  sku: string;
  precio: number;
  icono: string;
  imagen_url: string | null;
  badge: string | null;
  en_oferta?: boolean;
  stock: number;
  categoria_id: number;
  precio_anterior?: number | null;
}

const PAGE_SIZE = 24;

const ORDENAMIENTO = [
  { value: "recomendados", label: "Recomendados" },
  { value: "precio_asc", label: "Precio: menor a mayor" },
  { value: "precio_desc", label: "Precio: mayor a menor" },
  { value: "nombre_asc", label: "Nombre: A–Z" },
  { value: "nombre_desc", label: "Nombre: Z–A" },
  { value: "nuevos", label: "Más nuevos" },
] as const;
type Orden = (typeof ORDENAMIENTO)[number]["value"];

const RANGOS_RAPIDOS = [
  { label: "Hasta $5.000", min: null, max: 5000 },
  { label: "$5.000 – $20.000", min: 5000, max: 20000 },
  { label: "$20.000 – $50.000", min: 20000, max: 50000 },
  { label: "Más de $50.000", min: 50000, max: null },
];

const UMBRAL_ULTIMAS_UNIDADES = 5;
const MARCAS_VISIBLES = 8;

interface Filtros {
  q: string;
  categoria: number;
  ofertas: boolean;
  conStock: boolean;
  min: number | null;
  max: number | null;
  marcas: string[];
  orden: Orden;
  pagina: number; // 0-based
}

function sanitizarBusquedaPostgrest(texto: string): string {
  return texto.replace(/[,%()]/g, " ").trim();
}

function numeroONull(v: string | null): number | null {
  if (v === null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** La URL es la fuente de verdad: así los filtros se pueden compartir y "atrás" funciona. */
function leerFiltros(params: URLSearchParams): Filtros {
  const ordenParam = params.get("orden");
  const orden = ORDENAMIENTO.some((o) => o.value === ordenParam) ? (ordenParam as Orden) : "recomendados";
  const cat = Number(params.get("categoria"));
  const pag = Number(params.get("pagina"));
  return {
    q: params.get("search") ?? "",
    categoria: Number.isFinite(cat) && cat > 0 ? cat : 0,
    ofertas: params.get("ofertas") === "1" || params.get("ofertas") === "true",
    conStock: params.get("stock") === "1",
    min: numeroONull(params.get("min")),
    max: numeroONull(params.get("max")),
    marcas: params.getAll("marca").filter(Boolean),
    orden,
    pagina: Number.isFinite(pag) && pag > 1 ? pag - 1 : 0,
  };
}

function escribirFiltros(f: Filtros): string {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("search", f.q.trim());
  if (f.categoria > 0) p.set("categoria", String(f.categoria));
  if (f.ofertas) p.set("ofertas", "1");
  if (f.conStock) p.set("stock", "1");
  if (f.min !== null) p.set("min", String(f.min));
  if (f.max !== null) p.set("max", String(f.max));
  f.marcas.forEach((m) => p.append("marca", m));
  if (f.orden !== "recomendados") p.set("orden", f.orden);
  if (f.pagina > 0) p.set("pagina", String(f.pagina + 1));
  const qs = p.toString();
  return qs ? `/productos?${qs}` : "/productos";
}

function ProductosContenido() {
  const { addItem } = useCart();
  const { categorias, loading: loadingCategorias, error: errorCategorias } = useCategorias();
  const { config } = useConfig();
  const searchParams = useSearchParams();
  const router = useRouter();

  const filtros = useMemo(() => leerFiltros(new URLSearchParams(searchParams.toString())), [searchParams]);

  const [productos, setProductos] = useState<Producto[]>([]);
  const [totalProductos, setTotalProductos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [productoSeleccionado, setProductoSeleccionado] = useState<Producto | null>(null);
  const [panelMovilAbierto, setPanelMovilAbierto] = useState(false);
  const [agregadoId, setAgregadoId] = useState<string | null>(null);

  // Marcas disponibles (según categoría / ofertas / búsqueda) y rango de precios.
  const [marcasDisponibles, setMarcasDisponibles] = useState<{ marca: string; cantidad: number }[]>([]);
  const [rangoPrecios, setRangoPrecios] = useState<{ min: number; max: number } | null>(null);
  const [verTodasMarcas, setVerTodasMarcas] = useState(false);
  const [buscarMarca, setBuscarMarca] = useState("");

  // Campos editables que se aplican con demora o con botón.
  const [busqueda, setBusqueda] = useState(filtros.q);
  const [qPrevia, setQPrevia] = useState(filtros.q);
  const [minInput, setMinInput] = useState(filtros.min?.toString() ?? "");
  const [maxInput, setMaxInput] = useState(filtros.max?.toString() ?? "");
  const [rangoPrevio, setRangoPrevio] = useState(`${filtros.min}-${filtros.max}`);

  // Si la URL cambia desde afuera (buscador del menú, "atrás"), sincronizar los campos.
  if (filtros.q !== qPrevia) {
    setQPrevia(filtros.q);
    setBusqueda(filtros.q);
  }
  const rangoActual = `${filtros.min}-${filtros.max}`;
  if (rangoActual !== rangoPrevio) {
    setRangoPrevio(rangoActual);
    setMinInput(filtros.min?.toString() ?? "");
    setMaxInput(filtros.max?.toString() ?? "");
  }

  const actualizar = useCallback(
    (cambios: Partial<Filtros>, opciones: { mantenerPagina?: boolean } = {}) => {
      const nuevos: Filtros = { ...filtros, ...cambios };
      if (!opciones.mantenerPagina && cambios.pagina === undefined) nuevos.pagina = 0;
      router.replace(escribirFiltros(nuevos), { scroll: false });
    },
    [filtros, router]
  );

  // Búsqueda con demora para no consultar en cada tecla.
  useEffect(() => {
    if (busqueda === filtros.q) return;
    const timer = setTimeout(() => actualizar({ q: busqueda }), 300);
    return () => clearTimeout(timer);
  }, [busqueda, filtros.q, actualizar]);

  const aplicarFiltrosBase = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (query: any, { incluirMarcas = true, incluirPrecio = true } = {}) => {
      let q = query.eq("activo", true);
      if (filtros.categoria > 0) q = q.eq("categoria_id", filtros.categoria);
      if (filtros.ofertas) q = q.or("en_oferta.eq.true,badge.eq.Oferta");
      if (filtros.conStock) q = q.gt("stock", 0);
      if (incluirPrecio && filtros.min !== null) q = q.gte("precio", filtros.min);
      if (incluirPrecio && filtros.max !== null) q = q.lte("precio", filtros.max);
      if (incluirMarcas && filtros.marcas.length > 0) q = q.in("marca", filtros.marcas);
      const texto = sanitizarBusquedaPostgrest(filtros.q);
      if (texto) {
        // Cada palabra debe aparecer en nombre, marca o SKU ("cable 2.5" encuentra "Cable unipolar 2.5mm").
        texto
          .split(/\s+/)
          .filter(Boolean)
          .forEach((palabra) => {
            q = q.or(`nombre.ilike.%${palabra}%,marca.ilike.%${palabra}%,sku.ilike.%${palabra}%`);
          });
      }
      return q;
    },
    [filtros]
  );

  const fetchProductos = useCallback(
    async (modoSilencioso = false) => {
      await Promise.resolve();
      if (modoSilencioso) setRefrescando(true);
      else setLoading(true);

      try {
        const consultar = () => {
          let query = aplicarFiltrosBase(
            supabase.from("productos").select(colsProductoPublicas(), { count: "exact" })
          );
          switch (filtros.orden) {
            case "precio_asc":
              query = query.order("precio", { ascending: true });
              break;
            case "precio_desc":
              query = query.order("precio", { ascending: false });
              break;
            case "nombre_asc":
              query = query.order("nombre", { ascending: true });
              break;
            case "nombre_desc":
              query = query.order("nombre", { ascending: false });
              break;
            case "nuevos":
              query = query.order("id", { ascending: false });
              break;
            default:
              // Recomendados: ofertas primero, luego los que tienen más stock.
              query = query
                .order("en_oferta", { ascending: false, nullsFirst: false })
                .order("stock", { ascending: false })
                .order("nombre", { ascending: true });
          }
          const desde = filtros.pagina * PAGE_SIZE;
          return query.range(desde, desde + PAGE_SIZE - 1);
        };

        let { data, count, error } = await consultar();
        if (error && esErrorFaltaPrecioAnterior(error)) {
          ({ data, count, error } = await consultar());
        }

        if (error) {
          setErrorCarga(error.message || "Error al consultar el catálogo");
        } else {
          setProductos((data || []) as Producto[]);
          setTotalProductos(count || 0);
          setErrorCarga(null);
        }
      } catch (err: unknown) {
        setErrorCarga(err instanceof Error ? err.message : "Error de conexión");
      } finally {
        setLoading(false);
        setRefrescando(false);
      }
    },
    [aplicarFiltrosBase, filtros.orden, filtros.pagina]
  );

  // Facetas: marcas y rango de precio del conjunto actual (sin aplicar el propio filtro).
  const fetchFacetas = useCallback(async () => {
    try {
      const [resMarcas, resMin, resMax] = await Promise.all([
        aplicarFiltrosBase(supabase.from("productos").select("marca"), { incluirMarcas: false }).range(0, 4999),
        aplicarFiltrosBase(supabase.from("productos").select("precio"), { incluirPrecio: false })
          .order("precio", { ascending: true })
          .limit(1),
        aplicarFiltrosBase(supabase.from("productos").select("precio"), { incluirPrecio: false })
          .order("precio", { ascending: false })
          .limit(1),
      ]);

      if (!resMarcas.error && resMarcas.data) {
        const conteo = new Map<string, number>();
        (resMarcas.data as { marca: string | null }[]).forEach(({ marca }) => {
          const m = (marca || "").trim();
          if (m) conteo.set(m, (conteo.get(m) || 0) + 1);
        });
        setMarcasDisponibles(
          Array.from(conteo, ([marca, cantidad]) => ({ marca, cantidad })).sort(
            (a, b) => b.cantidad - a.cantidad || a.marca.localeCompare(b.marca, "es")
          )
        );
      }
      const min = (resMin.data as { precio: number }[] | null)?.[0]?.precio;
      const max = (resMax.data as { precio: number }[] | null)?.[0]?.precio;
      setRangoPrecios(typeof min === "number" && typeof max === "number" ? { min, max } : null);
    } catch {
      // Las facetas son opcionales: si fallan, el catálogo sigue funcionando.
    }
  }, [aplicarFiltrosBase]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchProductos(false);
    }, 0);
    return () => clearTimeout(t);
  }, [fetchProductos]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchFacetas();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchFacetas]);

  useEffect(() => {
    return suscribirTablaRealtime("productos", () => {
      void fetchProductos(true);
      void fetchFacetas();
    });
  }, [fetchProductos, fetchFacetas]);

  // Bloquear el scroll del fondo con el panel de filtros abierto en el celular.
  useEffect(() => {
    if (!panelMovilAbierto) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [panelMovilAbierto]);

  const totalPaginas = Math.max(1, Math.ceil(totalProductos / PAGE_SIZE));
  const esEnOferta = (p: Producto) => Boolean(p.en_oferta) || p.badge === "Oferta";

  function aplicarPrecio() {
    const min = numeroONull(minInput);
    let max = numeroONull(maxInput);
    if (min !== null && max !== null && max < min) max = min;
    actualizar({ min, max });
  }

  function alternarMarca(marca: string) {
    const marcas = filtros.marcas.includes(marca)
      ? filtros.marcas.filter((m) => m !== marca)
      : [...filtros.marcas, marca];
    actualizar({ marcas });
  }

  function limpiarTodo() {
    setBusqueda("");
    router.replace(escribirFiltros({ ...leerFiltros(new URLSearchParams()), orden: filtros.orden }), {
      scroll: false,
    });
  }

  function irAPagina(p: number) {
    actualizar({ pagina: p });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function agregarAlCarrito(p: Producto) {
    addItem({ id: p.sku, name: p.nombre, price: p.precio, brand: p.marca, icon: p.icono });
    setAgregadoId(p.id);
    setTimeout(() => setAgregadoId((actual) => (actual === p.id ? null : actual)), 1500);
  }

  // Chips de filtros activos
  const categoriaNombre = categorias.find((c) => c.id === filtros.categoria);
  const chips: { key: string; label: string; quitar: () => void }[] = [];
  if (filtros.q) chips.push({ key: "q", label: `“${filtros.q}”`, quitar: () => { setBusqueda(""); actualizar({ q: "" }); } });
  if (filtros.categoria > 0)
    chips.push({
      key: "cat",
      label: `${iconoCategoria(categoriaNombre?.emoji)} ${categoriaNombre?.nombre ?? "Categoría"}`,
      quitar: () => actualizar({ categoria: 0, marcas: [] }),
    });
  if (filtros.ofertas) chips.push({ key: "of", label: "🔥 En oferta", quitar: () => actualizar({ ofertas: false }) });
  if (filtros.conStock) chips.push({ key: "st", label: "✅ Con stock", quitar: () => actualizar({ conStock: false }) });
  if (filtros.min !== null || filtros.max !== null) {
    const label =
      filtros.min !== null && filtros.max !== null
        ? `${formatoPrecio(filtros.min)} – ${formatoPrecio(filtros.max)}`
        : filtros.min !== null
        ? `Desde ${formatoPrecio(filtros.min)}`
        : `Hasta ${formatoPrecio(filtros.max!)}`;
    chips.push({ key: "pr", label, quitar: () => actualizar({ min: null, max: null }) });
  }
  filtros.marcas.forEach((m) => chips.push({ key: `m-${m}`, label: m, quitar: () => alternarMarca(m) }));
  const cantidadFiltros = chips.filter((c) => c.key !== "q" && c.key !== "cat").length;

  // El superadmin puede limitar qué marcas aparecen en el filtro (Configuración).
  const marcasPermitidas = config.marcas_filtro.length > 0 ? new Set(config.marcas_filtro) : null;
  const marcasHabilitadas = marcasPermitidas
    ? marcasDisponibles.filter((m) => marcasPermitidas.has(m.marca) || filtros.marcas.includes(m.marca))
    : marcasDisponibles;
  const marcasFiltradas = marcasHabilitadas.filter((m) =>
    m.marca.toLowerCase().includes(buscarMarca.trim().toLowerCase())
  );
  // Las marcas seleccionadas siempre visibles, aunque no estén entre las primeras.
  const marcasAMostrar =
    verTodasMarcas || buscarMarca
      ? marcasFiltradas
      : [
          ...marcasFiltradas.slice(0, MARCAS_VISIBLES),
          ...marcasFiltradas.slice(MARCAS_VISIBLES).filter((m) => filtros.marcas.includes(m.marca)),
        ];

  const panelFiltros = (
    <div className="flex flex-col gap-6">
      {/* Disponibilidad */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">Disponibilidad</h3>
        <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer mb-2">
          <input
            type="checkbox"
            checked={filtros.conStock}
            onChange={(e) => actualizar({ conStock: e.target.checked })}
            className="accent-[#1B87C8] h-4 w-4"
          />
          Solo productos con stock
        </label>
        <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={filtros.ofertas}
            onChange={(e) => actualizar({ ofertas: e.target.checked })}
            className="accent-emerald-600 h-4 w-4"
          />
          Solo ofertas 🔥
        </label>
      </div>

      {/* Precio */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">Precio</h3>
        <div className="flex flex-col gap-1.5 mb-3">
          {RANGOS_RAPIDOS.map((r) => {
            const activo = filtros.min === r.min && filtros.max === r.max;
            return (
              <button
                key={r.label}
                type="button"
                onClick={() => actualizar(activo ? { min: null, max: null } : { min: r.min, max: r.max })}
                className={`text-left text-sm px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  activo ? "bg-[#1B87C8] text-white font-semibold" : "text-gray-700 hover:bg-[#F0F7FD]"
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            aplicarPrecio();
          }}
        >
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={rangoPrecios ? `Mín ${Math.floor(rangoPrecios.min)}` : "Mínimo"}
            value={minInput}
            onChange={(e) => setMinInput(e.target.value)}
            className="w-full min-w-0 border border-black/10 rounded-lg px-2.5 py-1.5 text-sm outline-none focus:border-[#1B87C8]"
            aria-label="Precio mínimo"
          />
          <span className="text-gray-400">–</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={rangoPrecios ? `Máx ${Math.ceil(rangoPrecios.max)}` : "Máximo"}
            value={maxInput}
            onChange={(e) => setMaxInput(e.target.value)}
            className="w-full min-w-0 border border-black/10 rounded-lg px-2.5 py-1.5 text-sm outline-none focus:border-[#1B87C8]"
            aria-label="Precio máximo"
          />
          <button
            type="submit"
            className="shrink-0 w-9 h-9 rounded-lg bg-[#1B87C8] text-white font-bold hover:bg-[#1569A0] cursor-pointer"
            aria-label="Aplicar rango de precio"
          >
            ›
          </button>
        </form>
      </div>

      {/* Marcas */}
      {marcasHabilitadas.length > 0 && (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">Marca</h3>
          {marcasHabilitadas.length > MARCAS_VISIBLES && (
            <input
              type="text"
              placeholder="Buscar marca..."
              value={buscarMarca}
              onChange={(e) => setBuscarMarca(e.target.value)}
              className="w-full border border-black/10 rounded-lg px-2.5 py-1.5 text-sm outline-none focus:border-[#1B87C8] mb-2"
            />
          )}
          <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-1">
            {marcasAMostrar.map(({ marca, cantidad }) => (
              <label key={marca} className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filtros.marcas.includes(marca)}
                  onChange={() => alternarMarca(marca)}
                  className="accent-[#1B87C8] h-4 w-4"
                />
                <span className="flex-1 truncate">{marca}</span>
                <span className="text-xs text-gray-400">{cantidad}</span>
              </label>
            ))}
            {marcasAMostrar.length === 0 && <span className="text-xs text-gray-400">Sin coincidencias</span>}
          </div>
          {!buscarMarca && marcasHabilitadas.length > MARCAS_VISIBLES && (
            <button
              type="button"
              onClick={() => setVerTodasMarcas((v) => !v)}
              className="text-xs font-semibold text-[#1B87C8] hover:underline mt-2 cursor-pointer"
            >
              {verTodasMarcas ? "Ver menos" : `Ver todas (${marcasHabilitadas.length})`}
            </button>
          )}
        </div>
      )}

      {chips.length > 0 && (
        <button
          type="button"
          onClick={limpiarTodo}
          className="text-sm font-semibold text-red-600 hover:underline text-left cursor-pointer"
        >
          Limpiar todos los filtros
        </button>
      )}
    </div>
  );

  return (
    <main>
      {/* HERO */}
      <section className="bg-[#1A1A1A] text-white py-14 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-sm text-white/50 mb-3">
            Inicio › <span className="text-white font-semibold">Productos</span>
          </div>
          <h1 className="font-bold text-3xl sm:text-5xl tracking-tight mb-3">
            Catálogo de <span className="text-[#1B87C8]">Productos</span>
          </h1>
          <p className="text-white/60 text-base">
            {config.texto_catalogo}
          </p>
        </div>
      </section>

      {/* BARRA DE BÚSQUEDA Y ORDEN */}
      <section className="bg-white border-b border-black/8 py-4 px-6 sticky top-16 z-40">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row gap-3 items-stretch md:items-center">
          <div className="flex-1 flex bg-[#F0F7FD] border border-[#D6EAF8] rounded-full overflow-hidden focus-within:border-[#1B87C8] transition-colors">
            <input
              type="search"
              placeholder="Buscar por nombre, marca o SKU..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="bg-transparent flex-1 px-5 py-2 text-sm outline-none"
              aria-label="Buscar productos"
            />
            <span className="bg-[#1B87C8] text-white px-5 flex items-center text-sm">🔍</span>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <button
              type="button"
              onClick={() => setPanelMovilAbierto(true)}
              className="lg:hidden shrink-0 whitespace-nowrap flex items-center gap-1.5 border border-black/10 rounded-full px-4 py-2 text-sm font-semibold bg-white cursor-pointer"
            >
              ⚙️ Filtros
              {cantidadFiltros > 0 && (
                <span className="bg-[#1B87C8] text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  {cantidadFiltros}
                </span>
              )}
            </button>
            <label className="sr-only" htmlFor="orden-productos">Ordenar por</label>
            <select
              id="orden-productos"
              value={filtros.orden}
              onChange={(e) => actualizar({ orden: e.target.value as Orden })}
              className="min-w-0 w-full md:w-auto border border-black/10 rounded-full px-4 py-2 text-sm outline-none focus:border-[#1B87C8] bg-white transition-colors flex-1 md:flex-initial cursor-pointer"
            >
              {ORDENAMIENTO.map((o) => (
                <option key={o.value} value={o.value}>
                  Ordenar: {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* CATEGORÍAS */}
      <section className="bg-[#F0F7FD] border-b border-black/8 py-3 px-6 overflow-x-auto">
        <div className="max-w-6xl mx-auto flex gap-2 whitespace-nowrap">
          <button
            onClick={() => actualizar({ categoria: 0, ofertas: false, marcas: [] })}
            className={`font-medium text-sm px-4 py-2 rounded-full transition-all border cursor-pointer ${
              filtros.categoria === 0 && !filtros.ofertas
                ? "bg-[#1B87C8] text-white border-[#1B87C8]"
                : "bg-white border-black/10 text-[#555] hover:bg-[#1B87C8] hover:text-white hover:border-[#1B87C8]"
            }`}
          >
            🔍 Todos
          </button>
          <button
            onClick={() => actualizar({ ofertas: !filtros.ofertas })}
            className={`font-semibold text-sm px-4 py-2 rounded-full transition-all border cursor-pointer ${
              filtros.ofertas
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600"
            }`}
          >
            🔥 Ofertas
          </button>
          {categorias.map((cat) => (
            <button
              key={cat.id}
              onClick={() =>
                actualizar({ categoria: filtros.categoria === cat.id ? 0 : cat.id, marcas: [] })
              }
              className={`font-medium text-sm px-4 py-2 rounded-full transition-all border cursor-pointer ${
                filtros.categoria === cat.id
                  ? "bg-[#1B87C8] text-white border-[#1B87C8]"
                  : "bg-white border-black/10 text-[#555] hover:bg-[#1B87C8] hover:text-white hover:border-[#1B87C8]"
              }`}
            >
              {iconoCategoria(cat.emoji)} {cat.nombre}
            </button>
          ))}
          {loadingCategorias && categorias.length === 0 && (
            <span className="text-xs text-[#555] py-2 px-3">Cargando categorías...</span>
          )}
          {errorCategorias && <span className="text-xs text-red-600 py-2 px-3">Error al cargar categorías</span>}
        </div>
      </section>

      {/* CONTENIDO */}
      <section className="py-8 px-6">
        <div className="max-w-6xl mx-auto flex gap-8">
          {/* Filtros (escritorio) */}
          <aside className="hidden lg:block w-56 shrink-0">
            <div className="sticky top-40">{panelFiltros}</div>
          </aside>

          <div className="flex-1 min-w-0">
            {/* Resumen + chips */}
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <span className="text-sm text-[#555] mr-1">
                <strong className="text-gray-900">{totalProductos.toLocaleString("es-AR")}</strong>{" "}
                {totalProductos === 1 ? "producto" : "productos"}
              </span>
              {refrescando && <span className="text-xs text-[#1B87C8] animate-pulse">Actualizando...</span>}
              {chips.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={c.quitar}
                  className="flex items-center gap-1.5 text-xs font-semibold bg-[#F0F7FD] border border-[#D6EAF8] text-[#1569A0] rounded-full pl-3 pr-2 py-1 hover:bg-[#D6EAF8] cursor-pointer"
                  aria-label={`Quitar filtro ${c.label}`}
                >
                  {c.label} <span className="text-sm leading-none">×</span>
                </button>
              ))}
              {chips.length > 1 && (
                <button
                  type="button"
                  onClick={limpiarTodo}
                  className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  Limpiar todo
                </button>
              )}
            </div>

            {loading && (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                  <div key={i} className="bg-gray-100 rounded-xl h-72 animate-pulse" />
                ))}
              </div>
            )}

            {!loading && errorCarga && (
              <div className="p-8 rounded-2xl bg-red-50 border border-red-200 text-center my-8">
                <p className="text-sm font-semibold text-red-700 mb-3">❌ No se pudo cargar el catálogo: {errorCarga}</p>
                <button
                  type="button"
                  onClick={() => fetchProductos(false)}
                  className="px-6 py-2 rounded-full text-sm font-bold bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
                >
                  Reintentar
                </button>
              </div>
            )}

            {!loading && !errorCarga && productos.length === 0 && (
              <div className="text-center py-20 text-gray-400">
                <div className="text-6xl mb-4">🔍</div>
                <p className="font-semibold text-lg text-gray-600">No encontramos productos</p>
                <p className="text-sm mt-2">Probá con otra palabra, quitá algún filtro o consultanos por WhatsApp.</p>
                {chips.length > 0 && (
                  <button
                    onClick={limpiarTodo}
                    className="mt-6 bg-[#1B87C8] text-white px-6 py-2 rounded-full text-sm font-semibold hover:bg-[#1569A0] transition-colors cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            )}

            {!loading && !errorCarga && productos.length > 0 && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
                  {productos.map((p) => {
                    const enOferta = esEnOferta(p);
                    const textoBadge = enOferta ? "🔥 Oferta" : p.badge;
                    const sinStock = p.stock <= 0;
                    const ultimas = !sinStock && p.stock <= UMBRAL_ULTIMAS_UNIDADES;
                    const agregado = agregadoId === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => setProductoSeleccionado(p)}
                        className="group bg-white border border-black/8 rounded-xl overflow-hidden hover:border-[#1B87C8] hover:-translate-y-1 hover:shadow-lg transition-all cursor-pointer relative flex flex-col"
                      >
                        {textoBadge && (
                          <span
                            className={`absolute top-3 left-3 text-xs font-bold px-3 py-1 rounded-full z-10 ${
                              enOferta ? "bg-green-600 text-white" : "bg-yellow-400 text-black"
                            }`}
                          >
                            {textoBadge}
                          </span>
                        )}
                        <div className="h-44 bg-[#F0F7FD] flex items-center justify-center overflow-hidden relative">
                          {p.imagen_url ? (
                            <img
                              src={p.imagen_url}
                              alt={p.nombre}
                              loading="lazy"
                              decoding="async"
                              className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                                sinStock ? "opacity-60" : ""
                              }`}
                            />
                          ) : (
                            <span className={`text-6xl ${sinStock ? "opacity-60" : ""}`}>{p.icono}</span>
                          )}
                          {sinStock && (
                            <span className="absolute bottom-2 left-2 text-[11px] font-bold bg-gray-800/85 text-white px-2 py-0.5 rounded-full">
                              Sin stock
                            </span>
                          )}
                          {ultimas && (
                            <span className="absolute bottom-2 left-2 text-[11px] font-bold bg-amber-500 text-white px-2 py-0.5 rounded-full">
                              ¡Últimas {p.stock}!
                            </span>
                          )}
                        </div>
                        <div className="p-4 flex flex-col flex-1">
                          <div className="text-xs font-semibold text-[#1B87C8] uppercase tracking-wide mb-1">{p.marca}</div>
                          <div className="font-semibold text-[#1A1A1A] mb-1 text-sm leading-snug line-clamp-2">{p.nombre}</div>
                          <div className="text-xs text-gray-400 mb-3">SKU: {p.sku}</div>
                          <div className="mb-3 mt-auto">
                            <PrecioProducto
                              precio={p.precio}
                              precioAnterior={p.precio_anterior}
                              className="text-xl font-bold"
                            />
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (sinStock) {
                                setProductoSeleccionado(p);
                                return;
                              }
                              agregarAlCarrito(p);
                            }}
                            className={`w-full text-sm font-semibold py-2 rounded-lg transition-colors cursor-pointer ${
                              sinStock
                                ? "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                : agregado
                                ? "bg-emerald-600 text-white"
                                : "bg-[#1B87C8] hover:bg-[#1569A0] text-white"
                            }`}
                          >
                            {sinStock ? "Ver detalle" : agregado ? "✓ Agregado" : "🛒 Agregar"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* PAGINACIÓN */}
                {totalPaginas > 1 && (
                  <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={filtros.pagina === 0}
                      onClick={() => irAPagina(Math.max(0, filtros.pagina - 1))}
                      className="px-4 py-2 rounded-full text-sm font-semibold border border-black/10 bg-white text-gray-700 hover:bg-[#F0F7FD] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      ← Anterior
                    </button>
                    <span className="text-sm text-gray-600 font-medium px-2">
                      Página <strong>{filtros.pagina + 1}</strong> de <strong>{totalPaginas}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={filtros.pagina + 1 >= totalPaginas}
                      onClick={() => irAPagina(Math.min(totalPaginas - 1, filtros.pagina + 1))}
                      className="px-4 py-2 rounded-full text-sm font-semibold border border-black/10 bg-white text-gray-700 hover:bg-[#F0F7FD] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      Siguiente →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Panel de filtros (celular) */}
      {panelMovilAbierto && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Filtros">
          <div className="absolute inset-0 bg-black/50" onClick={() => setPanelMovilAbierto(false)} />
          <div className="absolute right-0 top-0 h-full w-[85%] max-w-sm bg-white shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-black/8">
              <h2 className="font-bold text-lg">Filtros</h2>
              <button
                type="button"
                onClick={() => setPanelMovilAbierto(false)}
                className="w-9 h-9 rounded-full hover:bg-gray-100 text-xl cursor-pointer"
                aria-label="Cerrar filtros"
              >
                ×
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5">{panelFiltros}</div>
            <div className="p-4 border-t border-black/8">
              <button
                type="button"
                onClick={() => setPanelMovilAbierto(false)}
                className="w-full bg-[#1B87C8] hover:bg-[#1569A0] text-white font-semibold py-3 rounded-full cursor-pointer"
              >
                Ver {totalProductos.toLocaleString("es-AR")} productos
              </button>
            </div>
          </div>
        </div>
      )}

      <ProductDetailModal
        producto={productoSeleccionado}
        isOpen={!!productoSeleccionado}
        onClose={() => setProductoSeleccionado(null)}
      />
    </main>
  );
}

export default function Productos() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-gray-100 rounded-xl h-72 animate-pulse" />
            ))}
          </div>
        </div>
      }
    >
      <ProductosContenido />
    </Suspense>
  );
}

"use client";
import { Suspense, useCallback, useEffect, useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useCart } from "../context/CartContext";
import { useCategorias } from "../context/CategoriasContext";
import { supabase } from "../lib/supabase";
import { suscribirTablaRealtime } from "../lib/realtimeManager";
import ProductDetailModal from "../components/ProductDetailModal";
import { iconoCategoria } from "../lib/categorias";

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
}

const PAGE_SIZE = 24;
const PRODUCTO_CATALOGO_COLS =
  "id, nombre, marca, sku, precio, icono, imagen_url, badge, en_oferta, stock, categoria_id";

const ORDENAMIENTO = [
  { value: "default", label: "Más vendidos" },
  { value: "precio_asc", label: "Precio: Menor a Mayor" },
  { value: "precio_desc", label: "Precio: Mayor a Menor" },
  { value: "nombre_asc", label: "Nombre A–Z" },
];

function sanitizarBusquedaPostgrest(texto: string): string {
  return texto.replace(/[,%()]/g, " ").trim();
}

function ProductosContenido() {
  const { addItem } = useCart();
  const { categorias, loading: loadingCategorias, error: errorCategorias } = useCategorias();
  const searchParams = useSearchParams();

  const [productos, setProductos] = useState<Producto[]>([]);
  const [totalProductos, setTotalProductos] = useState(0);
  const [pagina, setPagina] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [categoriaActiva, setCategoriaActiva] = useState<number | "ofertas">(0);
  const [busqueda, setBusqueda] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [orden, setOrden] = useState("default");
  const [productoSeleccionado, setProductoSeleccionado] = useState<Producto | null>(null);

  const categoriasFiltro = useMemo(() => {
    return [{ id: 0, nombre: "Todos", emoji: "🔍" }, ...categorias];
  }, [categorias]);

  useEffect(() => {
    const searchParam = searchParams.get("search");
    const ofertasParam = searchParams.get("ofertas");
    const catParam = searchParams.get("categoria");

    const t = setTimeout(() => {
      if (searchParam !== null) {
        setBusqueda(searchParam);
        setBusquedaDebounced(searchParam);
      }
      if (ofertasParam === "1" || ofertasParam === "true") {
        setCategoriaActiva("ofertas");
      } else if (catParam !== null) {
        const catNum = Number(catParam);
        setCategoriaActiva(!isNaN(catNum) && catNum > 0 ? catNum : 0);
      }
      setPagina(0);
    }, 0);
    return () => clearTimeout(t);
  }, [searchParams]);

  // Debounce de búsqueda para evitar ráfagas de consultas al tipear
  useEffect(() => {
    const timer = setTimeout(() => {
      setBusquedaDebounced(busqueda);
      setPagina(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [busqueda]);

  const fetchProductos = useCallback(
    async (modoSilencioso = false) => {
      await Promise.resolve();
      if (modoSilencioso) setRefrescando(true);
      else setLoading(true);

      try {
        let query = supabase
          .from("productos")
          .select(PRODUCTO_CATALOGO_COLS, { count: "exact" })
          .eq("activo", true);

        if (categoriaActiva === "ofertas") {
          query = query.or("en_oferta.eq.true,badge.eq.Oferta");
        } else if (typeof categoriaActiva === "number" && categoriaActiva > 0) {
          query = query.eq("categoria_id", categoriaActiva);
        }

        const qLimpia = sanitizarBusquedaPostgrest(busquedaDebounced);
        if (qLimpia) {
          query = query.or(
            `nombre.ilike.%${qLimpia}%,marca.ilike.%${qLimpia}%,sku.ilike.%${qLimpia}%`
          );
        }

        if (orden === "precio_asc") query = query.order("precio", { ascending: true });
        else if (orden === "precio_desc") query = query.order("precio", { ascending: false });
        else if (orden === "nombre_asc") query = query.order("nombre", { ascending: true });
        else query = query.order("id", { ascending: true });

        const desde = pagina * PAGE_SIZE;
        const hasta = desde + PAGE_SIZE - 1;
        const { data, count, error } = await query.range(desde, hasta);

        if (error) {
          setErrorCarga(error.message || "Error al consultar el catálogo");
        } else {
          setProductos((data || []) as Producto[]);
          setTotalProductos(count || 0);
          setErrorCarga(null);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Error de conexión";
        setErrorCarga(msg);
      } finally {
        setLoading(false);
        setRefrescando(false);
      }
    },
    [categoriaActiva, busquedaDebounced, orden, pagina]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchProductos(false);
    }, 0);
    return () => clearTimeout(t);
  }, [fetchProductos]);

  useEffect(() => {
    return suscribirTablaRealtime("productos", () => {
      fetchProductos(true);
    });
  }, [fetchProductos]);

  const totalPaginas = Math.max(1, Math.ceil(totalProductos / PAGE_SIZE));
  const esEnOferta = (p: Producto) => Boolean(p.en_oferta) || p.badge === "Oferta";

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
            15.000+ productos · Precios con IVA incluido · Stock permanente
          </p>
        </div>
      </section>

      {/* BARRA DE BÚSQUEDA Y ORDEN */}
      <section className="bg-white border-b border-black/8 py-4 px-6 sticky top-16 z-40">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row gap-4 items-stretch md:items-center">
          <div className="flex-1 flex bg-[#F0F7FD] border border-[#D6EAF8] rounded-full overflow-hidden focus-within:border-[#1B87C8] transition-colors">
            <input
              type="text"
              placeholder="Buscar por nombre, marca o SKU..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="bg-transparent flex-1 px-5 py-2 text-sm outline-none"
            />
            <span className="bg-[#1B87C8] text-white px-5 flex items-center text-sm">
              🔍
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 w-full md:w-auto">
            <select
              value={orden}
              onChange={(e) => {
                setOrden(e.target.value);
                setPagina(0);
              }}
              className="border border-black/10 rounded-full px-4 py-2 text-sm outline-none focus:border-[#1B87C8] bg-white transition-colors flex-1 md:flex-initial"
            >
              {ORDENAMIENTO.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>

            <span className="text-sm text-[#555] flex-shrink-0 flex items-center gap-2">
              {refrescando && <span className="text-xs text-[#1B87C8] animate-pulse">Actualizando...</span>}
              <span><strong>{totalProductos}</strong> productos</span>
            </span>
          </div>
        </div>
      </section>

      {/* CATEGORÍAS */}
      <section className="bg-[#F0F7FD] border-b border-black/8 py-3 px-6 overflow-x-auto">
        <div className="max-w-6xl mx-auto flex gap-2 whitespace-nowrap">
          <button
            onClick={() => { setCategoriaActiva(0); setPagina(0); }}
            className={`font-medium text-sm px-4 py-2 rounded-full transition-all border cursor-pointer ${
              categoriaActiva === 0
                ? "bg-[#1B87C8] text-white border-[#1B87C8]"
                : "bg-white border-black/10 text-[#555] hover:bg-[#1B87C8] hover:text-white hover:border-[#1B87C8]"
            }`}
          >
            🔍 Todos
          </button>
          <button
            onClick={() => { setCategoriaActiva("ofertas"); setPagina(0); }}
            className={`font-semibold text-sm px-4 py-2 rounded-full transition-all border cursor-pointer ${
              categoriaActiva === "ofertas"
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600"
            }`}
          >
            🔥 Ofertas
          </button>
          {categoriasFiltro
            .filter((cat) => cat.id !== 0)
            .map((cat) => (
              <button
                key={cat.id}
                onClick={() => { setCategoriaActiva(cat.id); setPagina(0); }}
                className={`font-medium text-sm px-4 py-2 rounded-full transition-all border cursor-pointer ${
                  categoriaActiva === cat.id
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
          {errorCategorias && (
            <span className="text-xs text-red-600 py-2 px-3">Error al cargar categorías</span>
          )}
        </div>
      </section>

      {/* GRILLA DE PRODUCTOS */}
      <section className="py-12 px-6">
        <div className="max-w-6xl mx-auto">

          {loading && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="bg-gray-100 rounded-xl h-72 animate-pulse" />
              ))}
            </div>
          )}

          {!loading && errorCarga && (
            <div className="p-8 rounded-2xl bg-red-50 border border-red-200 text-center my-8">
              <p className="text-sm font-semibold text-red-700 mb-3">
                ❌ No se pudo cargar el catálogo: {errorCarga}
              </p>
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
            <div className="text-center py-24 text-gray-400">
              <div className="text-6xl mb-4">🔍</div>
              <p className="font-semibold text-lg">No encontramos productos</p>
              <p className="text-sm mt-2">Probá con otro término o categoría</p>
              <button
                onClick={() => { setBusqueda(""); setBusquedaDebounced(""); setCategoriaActiva(0); setPagina(0); }}
                className="mt-6 bg-[#1B87C8] text-white px-6 py-2 rounded-full text-sm font-semibold hover:bg-[#1569A0] transition-colors cursor-pointer"
              >
                Limpiar filtros
              </button>
            </div>
          )}

          {!loading && !errorCarga && productos.length > 0 && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                {productos.map((p) => {
                  const enOferta = esEnOferta(p);
                  const textoBadge = enOferta ? "🔥 Oferta" : p.badge;
                  return (
                  <div
                    key={p.id}
                    onClick={() => setProductoSeleccionado(p)}
                    className="bg-white border border-black/8 rounded-xl overflow-hidden hover:border-[#1B87C8] hover:-translate-y-1 hover:shadow-lg transition-all cursor-pointer relative"
                  >
                    {textoBadge && (
                      <span className={`absolute top-3 left-3 text-xs font-bold px-3 py-1 rounded-full z-10 ${
                        enOferta ? "bg-green-600 text-white" : "bg-yellow-400 text-black"
                      }`}>
                        {textoBadge}
                      </span>
                    )}
                    <div className="h-44 bg-[#F0F7FD] flex items-center justify-center overflow-hidden">
                      {p.imagen_url ? (
                        <img
                          src={p.imagen_url}
                          alt={p.nombre}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-6xl">{p.icono}</span>
                      )}
                    </div>
                    <div className="p-4">
                      <div className="text-xs font-semibold text-[#1B87C8] uppercase tracking-wide mb-1">{p.marca}</div>
                      <div className="font-semibold text-[#1A1A1A] mb-1 text-sm leading-snug">{p.nombre}</div>
                      <div className="text-xs text-gray-400 mb-3">SKU: {p.sku}</div>
                      <div className="text-xl font-bold mb-3">${p.precio.toLocaleString("es-AR")}</div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addItem({
                            id: p.sku,
                            name: p.nombre,
                            price: p.precio,
                            brand: p.marca,
                            icon: p.icono,
                          });
                        }}
                        className="w-full bg-[#1B87C8] hover:bg-[#1569A0] text-white text-sm font-semibold py-2 rounded-lg transition-colors cursor-pointer"
                      >
                        🛒 Agregar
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
                    disabled={pagina === 0}
                    onClick={() => {
                      setPagina((prev) => Math.max(0, prev - 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="px-4 py-2 rounded-full text-sm font-semibold border border-black/10 bg-white text-gray-700 hover:bg-[#F0F7FD] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    ← Anterior
                  </button>
                  <span className="text-sm text-gray-600 font-medium px-2">
                    Página <strong>{pagina + 1}</strong> de <strong>{totalPaginas}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={pagina + 1 >= totalPaginas}
                    onClick={() => {
                      setPagina((prev) => Math.min(totalPaginas - 1, prev + 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="px-4 py-2 rounded-full text-sm font-semibold border border-black/10 bg-white text-gray-700 hover:bg-[#F0F7FD] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    Siguiente →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Modal de detalle de producto */}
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

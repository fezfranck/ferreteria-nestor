"use client";
import { useCallback, useEffect, useState } from "react";
import { useCart } from "./context/CartContext";
import { supabase } from "./lib/supabase";
import { suscribirTablaRealtime } from "./lib/realtimeManager";
import Link from "next/link";
import ProductDetailModal from "./components/ProductDetailModal";

import { useConfig } from "./context/ConfigContext";
import { useCategorias } from "./context/CategoriasContext";
import { iconoCategoria } from "./lib/categorias";
import PrecioProducto from "./components/PrecioProducto";
import { colsProductoPublicas, esErrorFaltaPrecioAnterior } from "./lib/productos";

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
  categoria_id?: number;
  precio_anterior?: number | null;
}

function esEnOferta(p: Producto): boolean {
  return Boolean(p.en_oferta) || p.badge === "Oferta";
}

export default function Home() {
  const { addItem } = useCart();
  const { config } = useConfig();
  const { categorias, loading: loadingCategorias } = useCategorias();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [productosOferta, setProductosOferta] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [categoriaActiva, setCategoriaActiva] = useState<number | "all" | "ofertas">("all");
  const [productoSeleccionado, setProductoSeleccionado] = useState<Producto | null>(null);

  const descuento = config.descuento_porcentaje ?? 30;

  const fetchProductos = useCallback(async () => {
    try {
      const consultar = () => {
        let queryDestacados = supabase
          .from("productos")
          .select(colsProductoPublicas())
          .eq("activo", true)
          .order("id", { ascending: true })
          .limit(8);

        if (categoriaActiva === "ofertas") {
          queryDestacados = queryDestacados.or("en_oferta.eq.true,badge.eq.Oferta");
        } else if (typeof categoriaActiva === "number") {
          queryDestacados = queryDestacados.eq("categoria_id", categoriaActiva);
        }

        const queryOfertas = supabase
          .from("productos")
          .select(colsProductoPublicas())
          .eq("activo", true)
          .or("en_oferta.eq.true,badge.eq.Oferta")
          .order("id", { ascending: true })
          .limit(4);

        return Promise.all([queryDestacados, queryOfertas]);
      };

      let [resDest, resOfer] = await consultar();
      if (esErrorFaltaPrecioAnterior(resDest.error) || esErrorFaltaPrecioAnterior(resOfer.error)) {
        [resDest, resOfer] = await consultar();
      }

      if (resDest.error) {
        setErrorCarga(resDest.error.message || "Error al cargar productos");
      } else {
        setProductos((resDest.data || []) as unknown as Producto[]);
        setErrorCarga(null);
      }

      if (!resOfer.error) {
        setProductosOferta((resOfer.data || []) as unknown as Producto[]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error de conexión";
      setErrorCarga(msg);
    } finally {
      setLoading(false);
    }
  }, [categoriaActiva]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchProductos();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchProductos]);

  useEffect(() => {
    return suscribirTablaRealtime("productos", () => {
      fetchProductos();
    });
  }, [fetchProductos]);

  return (
    <main>
      {/* HERO CON IMAGEN REAL */}
      <section
        className="relative text-white"
        style={{
          background: `linear-gradient(rgba(0,0,0,0.62), rgba(0,0,0,0.62)), url('/Foto02.png') center/cover no-repeat`,
          minHeight: "560px",
        }}
      >
        <div className="max-w-6xl mx-auto px-6 py-28">
          <div
            className="inline-block text-xs font-semibold uppercase tracking-widest px-4 py-1 rounded-full mb-5 border"
            style={{ color: "#F5A623", borderColor: "rgba(245,166,35,0.4)", background: "rgba(245,166,35,0.1)" }}
          >
            ✦ Desde 1967 en el sector
          </div>
          <h1
            className="font-black uppercase leading-none mb-5 text-4xl sm:text-6xl md:text-7xl lg:text-8xl"
            style={{ fontFamily: "'Barlow Condensed', sans-serif", letterSpacing: "-1px" }}
          >
            TODO PARA<br />TU <span style={{ color: "#F5A623" }}>OBRA Y HOGAR</span>
          </h1>
          <p className="text-white/70 text-lg mb-8 max-w-lg">
            {config.texto_portada}
          </p>
          <div className="flex gap-4 flex-wrap">
            <Link
              href="/productos"
              className="font-semibold px-7 py-3 rounded bg-primary text-white hover:bg-primary-dark transition-all"
            >
              Ver catálogo →
            </Link>
            <Link
              href="/empresas"
              className="font-semibold px-7 py-3 rounded border border-white/40 hover:border-white text-white transition-all"
            >
              Cuenta empresas
            </Link>
          </div>

          <div className="flex gap-6 sm:gap-10 mt-12 flex-wrap">
            {[
              { num: "15K+", label: "Productos" },
              { num: "200+", label: "Marcas" },
              { num: "57+", label: "Años" },
            ].map((s) => (
              <div key={s.label}>
                <div
                  className="font-black text-4xl"
                  style={{ fontFamily: "'Barlow Condensed', sans-serif", color: "#F5A623" }}
                >
                  {s.num}
                </div>
                <div className="text-white/60 text-xs uppercase tracking-wide mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORÍAS */}
      <section className="border-b py-3 px-6 overflow-x-auto" style={{ background: "#F0F7FD", borderColor: "rgba(0,0,0,0.08)" }}>
        <div className="max-w-6xl mx-auto flex gap-2 whitespace-nowrap">
          <button
            onClick={() => setCategoriaActiva("all")}
            className={`font-semibold text-sm px-4 py-2 rounded-full border transition-all cursor-pointer ${
              categoriaActiva === "all"
                ? "bg-primary text-white border-primary"
                : "bg-white text-mid border-black/10 hover:bg-light"
            }`}
          >
            🔍 Todos
          </button>
          <button
            onClick={() => setCategoriaActiva("ofertas")}
            className={`font-semibold text-sm px-4 py-2 rounded-full border transition-all cursor-pointer ${
              categoriaActiva === "ofertas"
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
            }`}
          >
            🔥 Ofertas
          </button>
          {loadingCategorias && categorias.length === 0 ? (
            <span className="text-xs text-mid py-2 px-3">Cargando categorías...</span>
          ) : (
            categorias.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setCategoriaActiva(cat.id)}
                className={`font-semibold text-sm px-4 py-2 rounded-full border transition-all cursor-pointer ${
                  categoriaActiva === cat.id
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-mid border-black/10 hover:bg-light"
                }`}
              >
                {iconoCategoria(cat.emoji)} {cat.nombre}
              </button>
            ))
          )}
        </div>
      </section>

      {/* PRODUCTOS DESTACADOS */}
      <section className="py-16 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex justify-between items-end mb-8">
            <div>
              <h2 className="font-black uppercase text-4xl">
                Productos <span className="text-primary">Destacados</span>
              </h2>
            </div>
            <Link
              href={
                categoriaActiva === "all"
                  ? "/productos"
                  : categoriaActiva === "ofertas"
                  ? "/productos?ofertas=1"
                  : `/productos?categoria=${categoriaActiva}`
              }
              className="text-sm font-semibold text-primary"
            >
              Ver todos →
            </Link>
          </div>

          {loading && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="bg-gray-100 rounded-xl h-72 animate-pulse" />
              ))}
            </div>
          )}

          {!loading && errorCarga && (
            <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-center mb-6">
              <p className="text-sm font-semibold text-red-700 mb-3">
                ❌ No pudimos cargar los productos: {errorCarga}
              </p>
              <button
                type="button"
                onClick={() => { setLoading(true); fetchProductos(); }}
                className="px-5 py-2 rounded-full text-xs font-bold bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
              >
                Reintentar
              </button>
            </div>
          )}

          {!loading && !errorCarga && (() => {
            if (productos.length === 0) {
              return (
                <div className="text-center py-12 bg-light rounded-xl border border-black/5">
                  <p className="text-mid font-medium mb-3">
                    {categoriaActiva === "ofertas"
                      ? "No hay productos en oferta en este momento."
                      : "No hay productos destacados en esta categoría por el momento."}
                  </p>
                  <button
                    onClick={() => setCategoriaActiva("all")}
                    className="text-sm font-semibold px-5 py-2 rounded-full bg-primary text-white hover:bg-primary-dark transition-all cursor-pointer"
                  >
                    Ver todas las categorías
                  </button>
                </div>
              );
            }

            return (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                {productos.map((p) => {
                  const enOferta = esEnOferta(p);
                  const textoBadge = enOferta ? "Oferta" : p.badge;
                  return (
                  <div
                    key={p.id}
                    onClick={() => setProductoSeleccionado(p)}
                    className="bg-white rounded-xl overflow-hidden relative group cursor-pointer"
                    style={{ border: "1.5px solid rgba(0,0,0,0.08)", transition: "all 0.2s" }}
                    onMouseEnter={e => {
                      (e.currentTarget as HTMLElement).style.borderColor = "#1B87C8";
                      (e.currentTarget as HTMLElement).style.transform = "translateY(-4px)";
                      (e.currentTarget as HTMLElement).style.boxShadow = "0 8px 32px rgba(27,135,200,0.15)";
                    }}
                    onMouseLeave={e => {
                      (e.currentTarget as HTMLElement).style.borderColor = "rgba(0,0,0,0.08)";
                      (e.currentTarget as HTMLElement).style.transform = "translateY(0)";
                      (e.currentTarget as HTMLElement).style.boxShadow = "none";
                    }}
                  >
                    {textoBadge && (
                      <span
                        className="absolute top-3 left-3 text-xs font-bold px-3 py-1 rounded z-10"
                        style={
                          enOferta
                            ? { background: "#16A34A", color: "white" }
                            : { background: "#F5A623", color: "#1A1A1A" }
                        }
                      >
                        {enOferta ? "🔥 Oferta" : textoBadge}
                      </span>
                    )}
                    <div className="h-44 flex items-center justify-center bg-light overflow-hidden">
                      {p.imagen_url ? (
                        <img src={p.imagen_url} alt={p.nombre} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-6xl">{p.icono}</span>
                      )}
                    </div>
                    <div className="p-4">
                      <div className="text-xs font-semibold uppercase tracking-wide mb-1 text-primary">{p.marca}</div>
                      <div className="font-semibold text-sm leading-snug mb-1 text-[#1A1A1A]">{p.nombre}</div>
                      <div className="text-xs mb-3 text-gray-400">SKU: {p.sku}</div>
                      <div className="mb-3">
                        <PrecioProducto precio={p.precio} precioAnterior={p.precio_anterior} className="font-black text-xl" />
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addItem({ id: p.sku, name: p.nombre, price: p.precio, brand: p.marca, icon: p.icono });
                        }}
                        className="w-full text-white text-sm font-semibold py-2 rounded bg-primary hover:bg-primary-dark transition-all cursor-pointer"
                      >
                        🛒 Agregar al carrito
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </section>

      {/* SECCIÓN OFERTAS */}
      {!loading && productosOferta.length > 0 && (
        <section className="pb-16 px-6">
          <div className="max-w-6xl mx-auto">
            <div className="flex justify-between items-end mb-6">
              <div>
                <h2 className="font-black uppercase text-3xl sm:text-4xl">
                  🔥 Sección <span className="text-emerald-600">Ofertas</span>
                </h2>
                <p className="text-sm text-mid mt-1">
                  Oportunidades destacadas en herramientas, iluminación y materiales
                </p>
              </div>
              <Link href="/productos?ofertas=1" className="text-sm font-semibold text-emerald-700 hover:underline">
                Ver todas las ofertas →
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {productosOferta.map((p) => (
                  <div
                    key={`oferta-${p.id}`}
                    onClick={() => setProductoSeleccionado(p)}
                    className="bg-white rounded-xl overflow-hidden relative group cursor-pointer border-2 border-emerald-500/30 hover:border-emerald-600 transition-all hover:-translate-y-1 hover:shadow-lg"
                  >
                    <span className="absolute top-3 left-3 text-xs font-bold px-3 py-1 rounded z-10 bg-emerald-600 text-white">
                      🔥 Oferta
                    </span>
                    <div className="h-44 flex items-center justify-center bg-light overflow-hidden">
                      {p.imagen_url ? (
                        <img src={p.imagen_url} alt={p.nombre} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-6xl">{p.icono}</span>
                      )}
                    </div>
                    <div className="p-4">
                      <div className="text-xs font-semibold uppercase tracking-wide mb-1 text-primary">{p.marca}</div>
                      <div className="font-semibold text-sm leading-snug mb-1 text-[#1A1A1A]">{p.nombre}</div>
                      <div className="text-xs mb-3 text-gray-400">SKU: {p.sku}</div>
                      <div className="mb-3">
                        <PrecioProducto
                          precio={p.precio}
                          precioAnterior={p.precio_anterior}
                          className="font-black text-xl text-emerald-700"
                        />
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addItem({ id: p.sku, name: p.nombre, price: p.precio, brand: p.marca, icon: p.icono });
                        }}
                        className="w-full text-white text-sm font-semibold py-2 rounded bg-emerald-600 hover:bg-emerald-700 transition-all cursor-pointer"
                      >
                        🛒 Agregar al carrito
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </section>
      )}

      {/* Modal de detalle de producto */}
      <ProductDetailModal
        producto={productoSeleccionado}
        isOpen={!!productoSeleccionado}
        onClose={() => setProductoSeleccionado(null)}
      />

      {/* PROMO BANNER */}
      <section className="px-6 pb-16">
        <div className="max-w-6xl mx-auto">
          <div
            className="rounded-xl p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between overflow-hidden relative gap-6"
            style={{ background: "#1A1A1A" }}
          >
            <div
              className="absolute inset-0 opacity-10"
              style={{ background: "linear-gradient(135deg, #1B87C8 0%, transparent 60%)" }}
            ></div>
            <div className="relative z-10">
              <div className="text-xs font-bold uppercase tracking-widest mb-3 px-3 py-1 rounded inline-block bg-accent/15 text-accent">
                OFERTA ESPECIAL
              </div>
              <h2
                className="font-black uppercase text-white leading-none mb-3 text-3xl sm:text-5xl md:text-6xl"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                HASTA <span className="text-accent">{descuento}%</span><br />DE DESCUENTO
              </h2>
              <p className="text-white/60 text-sm mb-5">
                En herramientas eléctricas seleccionadas. Válido hasta agotar stock.
              </p>
              <Link
                href="/productos?ofertas=1"
                className="inline-block font-semibold px-6 py-3 rounded bg-primary hover:bg-primary-dark text-white transition-all"
              >
                Ver ofertas →
              </Link>
            </div>
            <div className="relative z-10 text-9xl hidden md:block">🪛</div>
          </div>
        </div>
      </section>

      {/* MARCAS */}
      <section className="py-16 px-6 bg-light">
        <div className="max-w-6xl mx-auto">
          <h2 className="font-black uppercase text-4xl mb-8">
            Marcas <span className="text-primary">Líderes</span>
          </h2>
          <div className="flex flex-wrap gap-3">
            {["STANLEY", "DEWALT", "BOSCH", "MAKITA", "3M", "PHILIPS", "NORTON", "WURTH", "SIEMENS", "PRYSMIAN"].map((marca) => (
              <div
                key={marca}
                className="font-black text-sm px-5 py-3 rounded border cursor-pointer transition-all"
                style={{
                  fontFamily: "'Barlow Condensed', sans-serif",
                  background: "white",
                  borderColor: "rgba(0,0,0,0.1)",
                  color: "#555",
                  letterSpacing: "1px",
                }}
              >
                {marca}
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
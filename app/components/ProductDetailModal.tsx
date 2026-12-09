"use client";
import { useEffect, useState } from "react";
import { useCart } from "../context/CartContext";
import { useCategorias } from "../context/CategoriasContext";
import { iconoCategoria } from "../lib/categorias";
import { useConfig } from "../context/ConfigContext";
import { enlaceConsultaProducto } from "../lib/whatsapp";
import PrecioProducto from "./PrecioProducto";

export interface ModalProducto {
  id: string | number;
  nombre: string;
  marca: string;
  sku: string;
  precio: number;
  icono: string;
  imagen_url: string | null;
  badge?: string | null;
  en_oferta?: boolean;
  stock: number;
  categoria_id?: number | null;
  precio_anterior?: number | null;
}

interface Props {
  producto: ModalProducto | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function ProductDetailModal({ producto, isOpen, onClose }: Props) {
  const { addItem } = useCart();
  const [cantidad, setCantidad] = useState(1);
  const [agregadoExitoso, setAgregadoExitoso] = useState(false);
  const { categorias } = useCategorias();
  const { config } = useConfig();

  useEffect(() => {
    if (isOpen) {
      setCantidad(1);
      setAgregadoExitoso(false);
      // Evitar scroll en el fondo mientras el modal está abierto
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen, producto]);

  // Cerrar con Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !producto) return null;

  const enStock = producto.stock > 0;
  const enlaceWhatsApp = enlaceConsultaProducto(config.whatsapp_contacto, producto, {
    sinStock: !enStock,
    urlProducto:
      typeof window !== "undefined"
        ? `${window.location.origin}/productos?search=${encodeURIComponent(producto.sku)}`
        : undefined,
  });
  const maxCantidad = enStock ? Math.max(1, producto.stock) : 1;
  const catEncontrada = categorias.find((c) => c.id === producto.categoria_id);
  const categoriaNombre = catEncontrada ? catEncontrada.nombre : "Ferretería y Electricidad";

  function handleAgregar() {
    if (!enStock || !producto) return;
    addItem(
      {
        id: producto.sku,
        name: producto.nombre,
        price: producto.precio,
        brand: producto.marca,
        icon: producto.icono,
      },
      cantidad
    );
    setAgregadoExitoso(true);
    setTimeout(() => {
      setAgregadoExitoso(false);
      onClose();
    }, 900);
  }

  function handleIncrementar() {
    if (cantidad < maxCantidad) {
      setCantidad((prev) => prev + 1);
    }
  }

  function handleDecrementar() {
    if (cantidad > 1) {
      setCantidad((prev) => prev - 1);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs transition-opacity animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-producto-titulo"
    >
      <div
        className="bg-white w-full sm:max-w-2xl max-h-[92vh] sm:max-h-[90vh] rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl relative border border-black/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ENCABEZADO MODAL */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/8 flex-shrink-0 bg-[#FAFCFE]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#1B87C8]">
              {catEncontrada ? `${iconoCategoria(catEncontrada.emoji)} ${categoriaNombre}` : categoriaNombre}
            </span>
            <span className="text-gray-300">•</span>
            <span className="text-xs text-gray-400 font-mono">SKU: {producto.sku}</span>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-gray-200/60 flex items-center justify-center text-gray-400 hover:text-gray-700 text-xl font-bold transition-colors"
            aria-label="Cerrar ventana"
          >
            ✕
          </button>
        </div>

        {/* CUERPO CON SCROLL */}
        <div className="p-6 overflow-y-auto flex-1 flex flex-col md:flex-row gap-6">
          {/* FOTO O ICONO GRANDE */}
          <div className="w-full md:w-1/2 flex flex-col">
            <div className="w-full h-64 sm:h-72 rounded-2xl bg-[#F0F7FD] border border-[#D6EAF8] flex items-center justify-center overflow-hidden relative group">
              {(producto.en_oferta || producto.badge) && (
                <span
                  className="absolute top-3 left-3 text-xs font-bold px-3 py-1 rounded-full z-10 shadow-xs"
                  style={
                    producto.en_oferta || producto.badge === "Oferta"
                      ? { background: "#16A34A", color: "white" }
                      : { background: "#F5A623", color: "#1A1A1A" }
                  }
                >
                  {producto.en_oferta || producto.badge === "Oferta" ? "🔥 Oferta" : producto.badge}
                </span>
              )}

              {producto.imagen_url ? (
                <img
                  src={producto.imagen_url}
                  alt={producto.nombre}
                  className="w-full h-full object-contain p-4 group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <span className="text-8xl select-none">{producto.icono || "📦"}</span>
              )}
            </div>

            {/* Disponibilidad */}
            <div className="mt-4 flex items-center justify-between px-4 py-2.5 rounded-xl bg-gray-50 border border-black/5">
              <span className="text-xs font-semibold text-gray-500">Disponibilidad</span>
              {enStock ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-100/70 px-3 py-1 rounded-full border border-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  En stock
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700 bg-red-100/70 px-3 py-1 rounded-full border border-red-200">
                  <span className="w-2 h-2 rounded-full bg-red-600" />
                  Sin stock
                </span>
              )}
            </div>
          </div>

          {/* DETALLES Y ACCIÓN */}
          <div className="w-full md:w-1/2 flex flex-col justify-between">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-[#1B87C8] mb-1">
                {producto.marca}
              </div>
              <h2
                id="modal-producto-titulo"
                className="font-black text-2xl sm:text-3xl text-gray-900 leading-tight mb-3"
                style={{ fontFamily: "'Barlow Condensed', sans-serif" }}
              >
                {producto.nombre}
              </h2>

              <div className="mb-4">
                <span className="text-xs text-gray-400 block mb-0.5">Precio unitario con IVA</span>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>
                  <PrecioProducto
                    precio={producto.precio}
                    precioAnterior={producto.precio_anterior}
                    tamano="grande"
                    className="text-3xl sm:text-4xl font-black text-gray-950"
                  />
                </div>
              </div>

              <div className="border-t border-dashed border-gray-200 pt-3 mb-4 text-xs text-gray-500 space-y-1">
                <p>✓ Producto original garantizado por Electricidad Néstor.</p>
                <p>✓ Factura A y B disponible en mostrador y pedidos.</p>
                <p>✓ Retiro inmediato en sucursal o envío a coordinar.</p>
              </div>
            </div>

            {/* CONTROLES DE COMPRA */}
            <div className="border-t border-black/8 pt-4 flex flex-col gap-3">
              {enStock ? (
                <>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-600">
                      Cantidad
                    </span>
                    <div className="flex items-center border border-black/15 rounded-xl bg-gray-50 overflow-hidden">
                      <button
                        type="button"
                        onClick={handleDecrementar}
                        disabled={cantidad <= 1}
                        className="w-10 h-10 flex items-center justify-center font-bold text-lg text-gray-600 hover:bg-gray-200/70 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        aria-label="Disminuir cantidad"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={maxCantidad}
                        value={cantidad}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          if (!isNaN(val)) {
                            setCantidad(Math.max(1, Math.min(val, maxCantidad)));
                          }
                        }}
                        className="w-12 text-center text-sm font-bold bg-transparent outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleIncrementar}
                        disabled={cantidad >= maxCantidad}
                        className="w-10 h-10 flex items-center justify-center font-bold text-lg text-gray-600 hover:bg-gray-200/70 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        aria-label="Aumentar cantidad"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleAgregar}
                    className={`w-full py-3.5 px-6 rounded-xl font-bold text-sm text-white transition-all shadow-md flex items-center justify-center gap-2 ${
                      agregadoExitoso
                        ? "bg-emerald-600"
                        : "bg-[#1B87C8] hover:bg-[#1569A0] active:scale-[0.99]"
                    }`}
                  >
                    <span>{agregadoExitoso ? "✓" : "🛒"}</span>
                    <span>
                      {agregadoExitoso
                        ? `¡Agregado al carrito (${cantidad})!`
                        : `Agregar ${cantidad > 1 ? `(${cantidad}) ` : ""}al carrito`}
                    </span>
                  </button>
                </>
              ) : (
                <div className="text-center py-3 px-4 rounded-xl bg-gray-100 text-gray-500 text-xs font-semibold">
                  Este artículo no cuenta con unidades disponibles en este momento.
                </div>
              )}

              {enlaceWhatsApp && (
                <a
                  href={enlaceWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full py-3 px-6 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                    enStock
                      ? "border-2 border-[#25D366] text-[#128C7E] hover:bg-[#25D366]/10"
                      : "bg-[#25D366] text-white hover:bg-[#1EBE5A] shadow-md"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true">
                    <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.43 9.43 0 0 1-4.8-1.31l-.35-.2-3.57.93.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.24-9.43 9.45-9.43 2.52 0 4.89.98 6.67 2.77a9.37 9.37 0 0 1 2.76 6.67c0 5.2-4.24 9.43-9.44 9.43zm8.03-17.46A11.27 11.27 0 0 0 12.04.72C5.8.72.72 5.8.72 12.04c0 2 .52 3.94 1.51 5.65L.62 23.28l5.72-1.5a11.3 11.3 0 0 0 5.4 1.38h.01c6.24 0 11.32-5.08 11.32-11.32 0-3.02-1.18-5.87-3.32-8z" />
                  </svg>
                  {enStock ? "Consultar por WhatsApp" : "Consultar disponibilidad por WhatsApp"}
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

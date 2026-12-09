import { formatoPrecio, porcentajeDescuento } from "../lib/productos";

interface Props {
  precio: number;
  precioAnterior?: number | null;
  /** Clases del precio actual (tamaño/color). */
  className?: string;
  tamano?: "normal" | "grande";
}

/** Precio actual con el precio anterior tachado y el % de descuento, si hay. */
export default function PrecioProducto({ precio, precioAnterior, className = "", tamano = "normal" }: Props) {
  const pct = porcentajeDescuento(precio, precioAnterior);
  const grande = tamano === "grande";

  return (
    <div className="flex flex-col">
      {pct !== null && (
        <div className="flex items-center gap-2 leading-none mb-1">
          <span className={`text-gray-400 line-through ${grande ? "text-base" : "text-xs"}`}>
            {formatoPrecio(precioAnterior!)}
          </span>
          <span
            className={`font-bold bg-emerald-100 text-emerald-700 rounded ${
              grande ? "text-sm px-2 py-0.5" : "text-[11px] px-1.5 py-0.5"
            }`}
          >
            -{pct}%
          </span>
        </div>
      )}
      <span className={className}>{formatoPrecio(precio)}</span>
    </div>
  );
}

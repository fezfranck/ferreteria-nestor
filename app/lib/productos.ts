/**
 * Utilidades compartidas para mostrar productos en la tienda.
 */

/** Columnas públicas del catálogo (sin precio_anterior). */
export const COLS_PRODUCTO_BASE =
  "id, nombre, marca, sku, precio, icono, imagen_url, badge, en_oferta, stock, categoria_id";

// Si la migración de precio_anterior todavía no se ejecutó en Supabase, la
// consulta falla por columna inexistente: se recuerda y se sigue sin ella para
// que la tienda nunca quede vacía.
let precioAnteriorDisponible = true;

export function colsProductoPublicas(): string {
  return precioAnteriorDisponible ? `${COLS_PRODUCTO_BASE}, precio_anterior` : COLS_PRODUCTO_BASE;
}

/**
 * Devuelve true (y desactiva la columna) si el error se debe a que
 * precio_anterior no existe todavía; en ese caso hay que repetir la consulta.
 */
export function esErrorFaltaPrecioAnterior(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err || !precioAnteriorDisponible) return false;
  const falta = err.code === "42703" || err.code === "PGRST204" || /precio_anterior/i.test(err.message ?? "");
  if (falta) precioAnteriorDisponible = false;
  return falta;
}

/** Porcentaje de descuento entero, o null si no corresponde mostrarlo. */
export function porcentajeDescuento(precio: number, precioAnterior?: number | null): number | null {
  if (!precioAnterior || !Number.isFinite(precioAnterior) || precioAnterior <= precio || precio <= 0) return null;
  const pct = Math.round((1 - precio / precioAnterior) * 100);
  return pct >= 1 ? pct : null;
}

export function formatoPrecio(n: number): string {
  return `$${n.toLocaleString("es-AR")}`;
}

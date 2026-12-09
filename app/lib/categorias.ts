import { supabase } from "./supabase";

export interface Categoria {
  id: number;
  nombre: string;
  slug?: string;
  emoji?: string | null;
  created_at?: string;
}

export const ICONO_CATEGORIA_GENERICO = "📦";

export function iconoCategoria(emoji?: string | null): string {
  const limpio = (emoji || "").trim();
  return limpio || ICONO_CATEGORIA_GENERICO;
}

export function normalizarTexto(txt: string): string {
  return txt
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function generarSlug(nombre: string): string {
  const base = normalizarTexto(nombre)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `categoria-${Date.now()}`;
}

/**
 * Obtiene todas las categorías directamente desde Supabase (única fuente de verdad).
 */
export async function obtenerCategorias(): Promise<Categoria[]> {
  const { data, error } = await supabase
    .from("categorias")
    .select("id, nombre, slug, emoji, created_at")
    .order("id", { ascending: true });

  if (error) {
    throw new Error(error.message || "Error al consultar categorías en la base de datos");
  }

  return (data || []) as Categoria[];
}

/**
 * Crea una nueva categoría en Supabase.
 */
export async function crearCategoria(
  nombre: string,
  emoji: string = ICONO_CATEGORIA_GENERICO
): Promise<{ success: boolean; categoria?: Categoria; error?: string }> {
  const nombreLimpio = nombre.trim();
  if (!nombreLimpio) {
    return { success: false, error: "El nombre de la categoría no puede estar vacío" };
  }

  const emojiLimpio = iconoCategoria(emoji);

  try {
    const actuales = await obtenerCategorias();
    const yaExiste = actuales.some(
      (c) => normalizarTexto(c.nombre) === normalizarTexto(nombreLimpio)
    );
    if (yaExiste) {
      return { success: false, error: "Ya existe una categoría con ese nombre" };
    }

    let slug = generarSlug(nombreLimpio);
    if (actuales.some((c) => c.slug === slug)) {
      slug = `${slug}-${Date.now()}`;
    }

    const { data, error } = await supabase
      .from("categorias")
      .insert({
        nombre: nombreLimpio,
        slug,
        emoji: emojiLimpio,
      })
      .select("id, nombre, slug, emoji, created_at")
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, categoria: data as Categoria };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error inesperado al crear categoría";
    return { success: false, error: msg };
  }
}

/**
 * Edita nombre, slug y emoji de una categoría existente en Supabase.
 */
export async function editarCategoria(
  id: number,
  nombre: string,
  emoji: string = ICONO_CATEGORIA_GENERICO
): Promise<{ success: boolean; categoria?: Categoria; error?: string }> {
  const nombreLimpio = nombre.trim();
  if (!nombreLimpio) {
    return { success: false, error: "El nombre de la categoría no puede estar vacío" };
  }

  const emojiLimpio = iconoCategoria(emoji);

  try {
    const actuales = await obtenerCategorias();
    const yaExiste = actuales.some(
      (c) => c.id !== id && normalizarTexto(c.nombre) === normalizarTexto(nombreLimpio)
    );
    if (yaExiste) {
      return { success: false, error: "Ya existe otra categoría con ese nombre" };
    }

    let slug = generarSlug(nombreLimpio);
    if (actuales.some((c) => c.id !== id && c.slug === slug)) {
      slug = `${slug}-${id}`;
    }

    const { data, error } = await supabase
      .from("categorias")
      .update({
        nombre: nombreLimpio,
        slug,
        emoji: emojiLimpio,
      })
      .eq("id", id)
      .select("id, nombre, slug, emoji, created_at")
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, categoria: data as Categoria };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error inesperado al actualizar categoría";
    return { success: false, error: msg };
  }
}

/**
 * Elimina una categoría si no tiene productos asociados.
 */
export async function eliminarCategoria(
  id: number
): Promise<{ success: boolean; error?: string }> {
  try {
    const { count, error: errCount } = await supabase
      .from("productos")
      .select("id", { count: "exact", head: true })
      .eq("categoria_id", id);

    if (errCount) {
      return { success: false, error: `Error al verificar productos asociados: ${errCount.message}` };
    }

    if (count && count > 0) {
      return {
        success: false,
        error: `No se puede eliminar la categoría porque tiene ${count} producto(s) asignado(s).`,
      };
    }

    const { data, error } = await supabase.from("categorias").delete().eq("id", id).select("id");
    if (error) {
      return { success: false, error: error.message };
    }
    if (!data || data.length === 0) {
      return { success: false, error: "No se eliminó la categoría: no existe o no tenés permisos." };
    }

    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error inesperado al eliminar categoría";
    return { success: false, error: msg };
  }
}

/**
 * Genera diccionarios para validación y resolución rápida de categorías
 */
export function obtenerDiccionariosCategorias(categorias: Categoria[]) {
  const mapaPorId: Record<number, Categoria> = {};
  const mapaNombrePorId: Record<number, string> = {};
  const mapaPorNombre: Record<string, number> = {};

  categorias.forEach((c) => {
    mapaPorId[c.id] = c;
    mapaNombrePorId[c.id] = c.nombre;
    const sinAcento = normalizarTexto(c.nombre);
    const conAcento = c.nombre.toLowerCase().trim();
    mapaPorNombre[sinAcento] = c.id;
    mapaPorNombre[conAcento] = c.id;
    if (c.slug) {
      mapaPorNombre[normalizarTexto(c.slug)] = c.id;
    }
  });

  return { mapaPorId, mapaNombrePorId, mapaPorNombre };
}

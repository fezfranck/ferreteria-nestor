/**
 * Compresión de imágenes en el navegador antes de subirlas a Supabase Storage.
 *
 * Una foto de celular pesa 3–8 MB; redimensionada a 1200 px y convertida a WebP
 * queda en ~100–300 KB, por lo que la subida es mucho más rápida y la tienda
 * también carga más rápido.
 */

export interface ImagenComprimida {
  blob: Blob;
  extension: string;
  contentType: string;
}

interface Opciones {
  /** Lado mayor máximo en píxeles. */
  ladoMaximo?: number;
  /** Calidad 0–1 para WebP/JPEG. */
  calidad?: number;
}

function cargarImagen(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen"));
    };
    img.src = url;
  });
}

function canvasABlob(canvas: HTMLCanvasElement, tipo: string, calidad: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, tipo, calidad));
}

function extensionDe(nombreOTipo: string): string {
  const t = nombreOTipo.toLowerCase();
  if (t.includes("png")) return "png";
  if (t.includes("webp")) return "webp";
  if (t.includes("gif")) return "gif";
  if (t.includes("svg")) return "svg";
  return "jpg";
}

/**
 * Redimensiona y comprime una imagen. Si no se puede procesar (formato no
 * soportado, GIF animado, SVG) o el resultado no es más liviano, devuelve el
 * archivo original sin cambios.
 */
export async function comprimirImagen(
  archivo: Blob,
  nombre = "",
  { ladoMaximo = 1200, calidad = 0.82 }: Opciones = {}
): Promise<ImagenComprimida> {
  const tipoOriginal = archivo.type || "";
  const original: ImagenComprimida = {
    blob: archivo,
    extension: extensionDe(tipoOriginal || nombre),
    contentType: tipoOriginal || "image/jpeg",
  };

  // GIF (puede ser animado) y SVG (vectorial) se suben tal cual.
  if (/gif|svg/i.test(tipoOriginal) || /\.(gif|svg)$/i.test(nombre)) return original;
  if (typeof document === "undefined") return original;

  try {
    const img = await cargarImagen(archivo);
    const escala = Math.min(1, ladoMaximo / Math.max(img.naturalWidth, img.naturalHeight));
    const ancho = Math.max(1, Math.round(img.naturalWidth * escala));
    const alto = Math.max(1, Math.round(img.naturalHeight * escala));

    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, ancho, alto);

    // WebP conserva transparencia (PNG) y pesa menos. Si el navegador no lo
    // soporta, toBlob devuelve PNG; en ese caso se usa JPEG.
    let blob = await canvasABlob(canvas, "image/webp", calidad);
    let contentType = "image/webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await canvasABlob(canvas, "image/jpeg", calidad);
      contentType = "image/jpeg";
    }
    if (!blob) return original;

    // Si la imagen ya era chica y liviana, no empeorarla.
    if (blob.size >= archivo.size && escala === 1) return original;

    return { blob, contentType, extension: contentType === "image/webp" ? "webp" : "jpg" };
  } catch {
    return original;
  }
}

/** Formatea bytes como "1,2 MB" / "180 KB". */
export function formatearTamano(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

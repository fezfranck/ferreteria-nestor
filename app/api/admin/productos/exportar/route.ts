import { NextResponse } from "next/server";
import { getSupabaseAdmin, verificarAdminOSuperadmin } from "../../../../lib/supabaseAdmin";

const CSV_SEPARATOR = ";";
const PAGE_SIZE = 1000;

function escaparCeldaCSV(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  const texto = String(valor);
  const requiereComillas =
    texto.includes(CSV_SEPARATOR) ||
    texto.includes('"') ||
    texto.includes("\n") ||
    texto.includes("\r");
  if (!requiereComillas) return texto;
  return `"${texto.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const auth = await verificarAdminOSuperadmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error || "No autorizado" },
      { status: auth.status }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();

    // 1. Obtener todas las categorías para resolver el nombre
    const { data: categoriasData, error: catError } = await supabaseAdmin
      .from("categorias")
      .select("id, nombre");

    if (catError) {
      return NextResponse.json({ error: catError.message }, { status: 500 });
    }

    const categoriasMap = new Map<number, string>();
    (categoriasData || []).forEach((c) => {
      categoriasMap.set(Number(c.id), c.nombre);
    });

    // 2. Obtener TODOS los productos paginando en bloques de 1000
    const todosLosProductos: Record<string, unknown>[] = [];
    let desde = 0;

    while (true) {
      const { data, error } = await supabaseAdmin
        .from("productos")
        .select(
          "id, sku, nombre, marca, precio, precio_anterior, stock, categoria_id, en_oferta, badge, activo, icono, descripcion, imagen_url, creado_en"
        )
        .order("id", { ascending: true })
        .range(desde, desde + PAGE_SIZE - 1);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      if (!data || data.length === 0) break;
      todosLosProductos.push(...data);

      if (data.length < PAGE_SIZE) break;
      desde += PAGE_SIZE;
    }

    // 3. Construir CSV compatible con Excel en español (BOM UTF-8 + ;) y con plantilla de carga masiva
    const encabezados = [
      "sku",
      "nombre",
      "marca",
      "precio",
      "precio_anterior",
      "stock",
      "categoria_id",
      "categoria",
      "en_oferta",
      "badge",
      "activo",
      "icono",
      "descripcion",
      "imagen_url",
      "id",
      "creado_en",
    ];

    const lineas: string[] = [encabezados.join(CSV_SEPARATOR)];

    for (const p of todosLosProductos) {
      const catId = p.categoria_id !== null && p.categoria_id !== undefined ? Number(p.categoria_id) : "";
      const catNombre = typeof catId === "number" ? categoriasMap.get(catId) || "" : "";
      const enOferta = Boolean(p.en_oferta) || String(p.badge || "").toLowerCase() === "oferta";

      const fila = [
        p.sku ?? "",
        p.nombre ?? "",
        p.marca ?? "",
        p.precio ?? 0,
        p.precio_anterior ?? "",
        p.stock ?? 0,
        catId,
        catNombre,
        enOferta ? "SI" : "NO",
        p.badge ?? "",
        p.activo === false ? "NO" : "SI",
        p.icono ?? "📦",
        p.descripcion ?? "",
        p.imagen_url ?? "",
        p.id ?? "",
        p.creado_en ?? "",
      ].map(escaparCeldaCSV);

      lineas.push(fila.join(CSV_SEPARATOR));
    }

    const csvContenido = "\uFEFF" + lineas.join("\r\n");
    const fechaArchivo = new Date().toISOString().slice(0, 10);

    return new Response(csvContenido, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="productos_ferreteria_nestor_${fechaArchivo}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error inesperado al exportar CSV";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

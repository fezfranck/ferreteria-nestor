import { NextResponse } from "next/server";
import { getSupabaseAdmin, verificarAdminOSuperadmin } from "../../../../lib/supabaseAdmin";

const BATCH_SIZE = 200;

export async function POST(request: Request) {
  const auth = await verificarAdminOSuperadmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error || "No autorizado" },
      { status: auth.status }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const idsRaw = body?.ids;
    const enOferta = body?.en_oferta;

    if (!Array.isArray(idsRaw) || idsRaw.length === 0 || typeof enOferta !== "boolean") {
      return NextResponse.json(
        { error: "Parámetros inválidos. Se requiere una lista de IDs y el estado en_oferta." },
        { status: 400 }
      );
    }

    const ids = Array.from(
      new Set(
        idsRaw
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0)
      )
    );

    if (ids.length === 0) {
      return NextResponse.json(
        { error: "No se recibieron IDs de productos válidos." },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdmin();
    let totalActualizados = 0;

    // Actualizamos únicamente en_oferta para conservar intacta la categoría original
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const lote = ids.slice(i, i + BATCH_SIZE);
      const { data, error } = await supabaseAdmin
        .from("productos")
        .update({ en_oferta: enOferta })
        .in("id", lote)
        .select("id");

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      totalActualizados += data?.length || 0;
    }

    return NextResponse.json({
      success: true,
      actualizados: totalActualizados,
      en_oferta: enOferta,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error inesperado al actualizar ofertas";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verificarAdminOSuperadmin } from "../../../lib/supabaseAdmin";
import { normalizarRedesSociales, validarUrlRedSocial } from "../../../lib/redesSociales";
import { esUrlSegura } from "../../../lib/urlValidation";

export async function PATCH(request: Request) {
  const auth = await verificarAdminOSuperadmin(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error || "No autorizado" },
      { status: auth.status }
    );
  }

  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Cuerpo de solicitud inválido" }, { status: 400 });
    }

    const payload: Record<string, unknown> = {};

    if (typeof body.descuento_porcentaje === "number" && !isNaN(body.descuento_porcentaje)) {
      const desc = Math.max(0, Math.min(100, body.descuento_porcentaje));
      payload.descuento_porcentaje = desc;
    }

    // Tanto superadmin como admin pueden editar redes_sociales (solo enlaces validados)
    if (body.redes_sociales !== undefined) {
      const normalizadas = normalizarRedesSociales(body.redes_sociales);
      for (const r of normalizadas) {
        const resVal = validarUrlRedSocial(r.url);
        if (!resVal.valida) {
          return NextResponse.json(
            { error: `Enlace inválido para ${r.red}: ${resVal.error}` },
            { status: 400 }
          );
        }
      }
      payload.redes_sociales = normalizadas.filter((r) => r.url.trim().length > 0);
    }

    // Campos institucionales y avanzados: exclusivamente superadmin
    if (auth.rol === "superadmin") {
      if (body.costo_envio !== undefined) payload.costo_envio = Number(body.costo_envio) || 0;
      if (typeof body.envio_domicilio_habilitado === "boolean") {
        payload.envio_domicilio_habilitado = body.envio_domicilio_habilitado;
      }
      for (const campo of ["texto_catalogo", "texto_portada"] as const) {
        if (body[campo] === null || typeof body[campo] === "string") {
          const texto = typeof body[campo] === "string" ? body[campo].trim().slice(0, 300) : "";
          payload[campo] = texto || null;
        }
      }
      if (body.marcas_filtro === null || Array.isArray(body.marcas_filtro)) {
        const marcas = Array.isArray(body.marcas_filtro)
          ? Array.from(
              new Set(
                body.marcas_filtro
                  .filter((m: unknown): m is string => typeof m === "string")
                  .map((m: string) => m.trim().slice(0, 100))
                  .filter(Boolean)
              )
            ).slice(0, 500)
          : [];
        payload.marcas_filtro = marcas.length > 0 ? marcas : null;
      }
      if (Array.isArray(body.formas_pago)) payload.formas_pago = body.formas_pago;
      if (typeof body.telefono === "string") payload.telefono = body.telefono.trim();
      if (typeof body.whatsapp_contacto === "string") payload.whatsapp_contacto = body.whatsapp_contacto.trim();
      if (typeof body.email_contacto === "string") payload.email_contacto = body.email_contacto.trim();
      if (typeof body.direccion === "string") payload.direccion = body.direccion.trim();
      if (body.horarios && typeof body.horarios === "object") payload.horarios = body.horarios;
      if (Array.isArray(body.accesos_rapidos)) {
        for (const acc of body.accesos_rapidos) {
          if (!acc || typeof acc.url !== "string" || !esUrlSegura(acc.url)) {
            return NextResponse.json(
              { error: `URL insegura en acceso rápido '${acc?.etiqueta || ""}'.` },
              { status: 400 }
            );
          }
        }
        payload.accesos_rapidos = body.accesos_rapidos;
      }
    } else {
      const camposSoloSuperadmin = [
        "costo_envio",
        "envio_domicilio_habilitado",
        "texto_catalogo",
        "texto_portada",
        "marcas_filtro",
        "formas_pago",
        "telefono",
        "whatsapp_contacto",
        "email_contacto",
        "direccion",
        "horarios",
        "accesos_rapidos",
      ];
      for (const campo of camposSoloSuperadmin) {
        if (body[campo] !== undefined) {
          return NextResponse.json(
            { error: `Operación denegada: solo superadmin puede modificar '${campo}'.` },
            { status: 403 }
          );
        }
      }
    }

    if (Object.keys(payload).length === 0) {
      return NextResponse.json({ error: "No hay campos válidos para actualizar." }, { status: 400 });
    }

    // Usar cliente con el JWT del usuario autenticado para respetar auth.uid(), RLS y triggers
    const sbUser = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      }
    );

    const { data, error } = await sbUser
      .from("configuracion")
      .update(payload)
      .eq("id", 1)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

    return NextResponse.json({ success: true, configuracion: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error inesperado al guardar configuración";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

import { createClient, User } from "@supabase/supabase-js";

export function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

export type RolUsuario = "superadmin" | "admin" | "vendedor" | "comprador";

export interface AuthCheckResult {
  ok: boolean;
  status: 200 | 401 | 403;
  user?: User;
  rol?: RolUsuario;
  error?: string;
}

/**
 * Verifica el JWT Bearer de la petición y valida que el usuario exista en
 * `usuarios` con uno de los roles permitidos.
 */
export async function verificarRoles(
  request: Request,
  rolesPermitidos: RolUsuario[]
): Promise<AuthCheckResult> {
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { ok: false, status: 401, error: "Token de autenticación requerido" };
  }

  const supabaseAdmin = getSupabaseAdmin();
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false, status: 401, error: "Sesión inválida o expirada" };
  }

  const { data: perfil, error: perfilErr } = await supabaseAdmin
    .from("usuarios")
    .select("rol, activo")
    .eq("id", data.user.id)
    .single();

  if (perfilErr || !perfil || perfil.activo === false) {
    return { ok: false, status: 403, error: "Usuario sin perfil habilitado" };
  }

  const rol = perfil.rol as RolUsuario;
  if (!rolesPermitidos.includes(rol)) {
    return { ok: false, status: 403, error: "No tenés permisos para realizar esta acción" };
  }

  return { ok: true, status: 200, user: data.user, rol };
}

// Verifica que quien hace la petición esté logueado y sea superadmin.
// Devuelve el usuario si es válido, o null si no tiene permiso.
export async function verificarSuperadmin(request: Request) {
  const res = await verificarRoles(request, ["superadmin"]);
  return res.ok ? res.user ?? null : null;
}

export async function verificarAdminOSuperadmin(request: Request) {
  return verificarRoles(request, ["superadmin", "admin"]);
}

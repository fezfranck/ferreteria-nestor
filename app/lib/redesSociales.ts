export type RedSocialId =
  | "instagram"
  | "facebook"
  | "whatsapp"
  | "tiktok"
  | "youtube"
  | "x";

export interface RedSocialMeta {
  id: RedSocialId;
  nombre: string;
  placeholder: string;
  colorHover: string;
}

export interface RedSocialItem {
  id: RedSocialId;
  red: string;
  url: string;
  activo: boolean;
}

export const REDES_SOCIALES_CATALOGO: RedSocialMeta[] = [
  {
    id: "instagram",
    nombre: "Instagram",
    placeholder: "https://instagram.com/tu_cuenta",
    colorHover: "#E1306C",
  },
  {
    id: "facebook",
    nombre: "Facebook",
    placeholder: "https://facebook.com/tu_pagina",
    colorHover: "#1877F2",
  },
  {
    id: "whatsapp",
    nombre: "WhatsApp",
    placeholder: "https://wa.me/5493425128458",
    colorHover: "#25D366",
  },
  {
    id: "tiktok",
    nombre: "TikTok",
    placeholder: "https://tiktok.com/@tu_cuenta",
    colorHover: "#000000",
  },
  {
    id: "youtube",
    nombre: "YouTube",
    placeholder: "https://youtube.com/@tu_canal",
    colorHover: "#FF0000",
  },
  {
    id: "x",
    nombre: "X",
    placeholder: "https://x.com/tu_cuenta",
    colorHover: "#0F1419",
  },
];

const ALIAS_MAP: Record<string, RedSocialId> = {
  ig: "instagram",
  instagram: "instagram",
  fb: "facebook",
  facebook: "facebook",
  wa: "whatsapp",
  whatsapp: "whatsapp",
  tt: "tiktok",
  tiktok: "tiktok",
  yt: "youtube",
  youtube: "youtube",
  x: "x",
  twitter: "x",
};

export function resolverRedSocialId(id?: string, nombre?: string): RedSocialId | null {
  const k1 = (id || "").toLowerCase().trim();
  if (ALIAS_MAP[k1]) return ALIAS_MAP[k1];
  const k2 = (nombre || "").toLowerCase().trim();
  if (ALIAS_MAP[k2]) return ALIAS_MAP[k2];
  return null;
}

export function validarUrlRedSocial(urlRaw: string): { valida: boolean; error?: string } {
  const url = (urlRaw || "").trim();
  if (!url) return { valida: true };

  if (/^(javascript|data|vbscript|file):/i.test(url)) {
    return { valida: false, error: "Esquema de URL no permitido." };
  }

  if (!url.startsWith("https://")) {
    return { valida: false, error: "El enlace debe comenzar con https://" };
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !parsed.hostname.includes(".")) {
      return { valida: false, error: "Ingresá una URL válida (ej: https://instagram.com/...)" };
    }
    return { valida: true };
  } catch {
    return { valida: false, error: "El formato de la URL no es válido." };
  }
}

export function normalizarRedesSociales(raw: unknown): RedSocialItem[] {
  const lista = Array.isArray(raw) ? raw : [];
  const urlsPorId = new Map<RedSocialId, string>();

  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const resolved = resolverRedSocialId(
      typeof rec.id === "string" ? rec.id : undefined,
      typeof rec.red === "string" ? rec.red : undefined
    );
    if (!resolved) continue;
    const url = typeof rec.url === "string" ? rec.url.trim() : "";
    const activo = rec.activo === undefined ? true : Boolean(rec.activo);
    if (activo && url && !urlsPorId.has(resolved)) {
      urlsPorId.set(resolved, url);
    }
  }

  return REDES_SOCIALES_CATALOGO.map((meta) => {
    const url = urlsPorId.get(meta.id) || "";
    return {
      id: meta.id,
      red: meta.nombre,
      url,
      activo: Boolean(url),
    };
  });
}

export function obtenerRedesActivas(raw: unknown): RedSocialItem[] {
  return normalizarRedesSociales(raw).filter((item) => {
    if (!item.url) return false;
    return validarUrlRedSocial(item.url).valida;
  });
}

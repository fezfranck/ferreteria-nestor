/**
 * Íconos (emojis) disponibles para categorías y productos, agrupados por rubro.
 */
export interface GrupoIconos {
  nombre: string;
  iconos: string[];
}

export const GRUPOS_ICONOS: GrupoIconos[] = [
  {
    nombre: "Electricidad",
    iconos: ["⚡", "🔌", "💡", "🔋", "🪫", "🕯️", "🔦", "🏮", "📡", "🎛️", "🎚️", "⏲️", "🌡️", "🧲", "🔆", "🔅"],
  },
  {
    nombre: "Herramientas",
    iconos: ["🔨", "🪛", "🔧", "🪚", "🛠️", "⚒️", "🪓", "⛏️", "🗜️", "🔩", "⚙️", "🪝", "⛓️", "🧰", "📏", "📐"],
  },
  {
    nombre: "Construcción",
    iconos: ["🧱", "🪨", "🪵", "🏗️", "🚧", "🪜", "🏠", "🏭", "🚪", "🪟", "🔐", "🔒", "🔑", "🗝️", "🛗", "🧯"],
  },
  {
    nombre: "Plomería y gas",
    iconos: ["🚿", "🚰", "🛁", "🚽", "🪠", "💧", "🔥", "♨️", "🧼", "🫧", "🧽", "🪣"],
  },
  {
    nombre: "Pintura y limpieza",
    iconos: ["🎨", "🖌️", "🖍️", "✏️", "🧹", "🧴", "🧪", "🫙", "🧻", "🗑️"],
  },
  {
    nombre: "Seguridad",
    iconos: ["🦺", "⛑️", "🥽", "🧤", "😷", "🚨", "📹", "🛡️", "⚠️", "🚫"],
  },
  {
    nombre: "Jardín y exterior",
    iconos: ["🌱", "🌿", "🪴", "🌳", "🌻", "🚜", "🏡", "⛺", "🌧️", "☀️"],
  },
  {
    nombre: "Hogar y climatización",
    iconos: ["❄️", "🌬️", "🪭", "📺", "🖥️", "📱", "☎️", "🔔", "🛋️", "🛏️", "🪑", "🍳"],
  },
  {
    nombre: "Varios",
    iconos: ["📦", "📋", "🏷️", "💰", "🛒", "🎁", "⭐", "🔥", "🆕", "✅", "🚚", "📌"],
  },
];

/** Todos los íconos, sin repetidos, en el orden de los grupos. */
export const TODOS_LOS_ICONOS: string[] = Array.from(
  new Set(GRUPOS_ICONOS.flatMap((g) => g.iconos))
);

/**
 * Normaliza un ícono escrito a mano: recorta espacios y se queda con el primer
 * grafema (un emoji puede ocupar varios caracteres).
 */
export function normalizarIcono(texto: string): string {
  const limpio = texto.trim();
  if (!limpio) return "";
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter("es", { granularity: "grapheme" });
    const primero = seg.segment(limpio)[Symbol.iterator]().next().value;
    return primero?.segment ?? limpio;
  }
  return Array.from(limpio)[0] ?? limpio;
}

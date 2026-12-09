import type { CSSProperties, FC } from "react"

/** A circle as a path, so every glyph is one `d`. */
const c = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

/**
 * One line-icon set, drawn on a 24px grid with round 1.8px strokes, so tiles
 * look the same on every phone and match the type (emoji differ per platform).
 */
const PATHS = {
  food: "M6 3v6a2 2 0 0 0 4 0V3M8 11v10M17 21V3c-2 0-3.5 2.5-3.5 6s1.5 4 3.5 4",
  groceries: `M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.3h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2${c(9, 20, 1.2)}${c(17, 20, 1.2)}`,
  car: `M4 13l2-5.5A2 2 0 0 1 7.9 6h8.2a2 2 0 0 1 1.9 1.5L20 13M3 13h18v4H3zM6 17v2M18 17v2${c(7.5, 15, 0.3)}${c(16.5, 15, 0.3)}`,
  fuel: "M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 3v6a1.5 1.5 0 0 0 3 0V9l-3-3",
  bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
  bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
  play: "M3 5h18v14H3zM10 9l5 3-5 3z",
  plane: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  dumbbell: "M6 7v10M3 10v4M18 7v10M21 10v4M6 12h12",
  bank: "M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  people: `${c(9, 8, 3)}M3 20a6 6 0 0 1 12 0M16 5.2a3 3 0 0 1 0 5.6M18 14.5a6 6 0 0 1 3 5.5`,
  income: "M12 3v12M7 10l5 5 5-5M4 17v3h16v-3",
  transfer: "M4 8h15l-3-3M20 16H5l3 3",
  home: "M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5",
  cap: "M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5",
  paw: `M12 13c-3 0-5 3-5 5.5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2c0-2.5-2-5.5-5-5.5z${c(6.5, 10, 1.5)}${c(9.5, 6, 1.5)}${c(14.5, 6, 1.5)}${c(17.5, 10, 1.5)}`,
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.7 1.8 1.8.7-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z",
  wrench: "M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z",
  gift: "M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9C10 5 6 6 7.5 8.5M12 9c2-4 6-3 4.5-.5",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14",
  laptop: "M4 5h16v11H4zM2 19h20",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  target: `${c(12, 12, 9)}${c(12, 12, 5)}${c(12, 12, 1.2)}`,
  flag: "M5 21V4M5 4h12l-2.5 4L17 12H5",
  warning: "M12 3l10 18H2zM12 10v4.5M12 17.5v.01",
  clock: `${c(12, 12, 9)}M12 7v5l3 2`,
  chart: "M5 20V11M11 20V5M17 20v-7M3 20h18",
  store: "M3 9l2-5h14l2 5M4 9v11h16V9M3 9h18M9 20v-6h6v6",
  sprout: "M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 14c0-4 3-6 7-6 0 4-3 6-7 6z",
  camera: `M3 8h3.5l2-3h7l2 3H21v12H3z${c(12, 13.5, 3.5)}`,
  clipboard: "M9 3h6v3H9zM8 4.5H5V21h14V4.5h-3M8.5 11h7M8.5 15h5",
  plus: "M12 5v14M5 12h14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  pie: `${c(12, 12, 9)}M12 3v9l6.4 6.4`,
  repeat: "M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4",
  wallet: "M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3zM3 7V5h14v2M16.5 13.5h.01",
} as const

export type GlyphName = keyof typeof PATHS

export function isGlyphName(name: string): name is GlyphName {
  return Object.prototype.hasOwnProperty.call(PATHS, name)
}

export const Glyph: FC<{ name: GlyphName; size?: number }> = ({ name, size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    data-glyph={name}
  >
    <path d={PATHS[name]} />
  </svg>
)

/** Tile colours: a soft tint behind, the same hue in ink for the line. */
export type Tone =
  | "amber"
  | "green"
  | "blue"
  | "pink"
  | "yellow"
  | "purple"
  | "sky"
  | "teal"
  | "indigo"
  | "grey"
  | "transfer"
  | "danger"

const TONES = new Set<string>(["amber", "green", "blue", "pink", "yellow", "purple", "sky", "teal", "indigo", "grey", "transfer", "danger"])

export function isTone(tone: string): tone is Tone {
  return TONES.has(tone)
}

export function toneStyle(tone: Tone): { background: string; color: string } {
  if (tone === "transfer") return { background: "var(--color-transfer-soft)", color: "var(--color-transfer)" }
  if (tone === "danger") return { background: "var(--color-danger-soft)", color: "var(--color-danger)" }
  return { background: `var(--tint-${tone})`, color: `var(--ink-${tone})` }
}

/** The 36px rounded square at the start of every row. */
export const IconTile: FC<{ icon: GlyphName; tone: Tone; size?: number }> = ({ icon, tone, size = 36 }) => (
  <span
    aria-hidden="true"
    className="icon-tile flex items-center justify-center rounded-xl shrink-0"
    style={{ width: size, height: size, "--tile": `${size}px`, ...toneStyle(tone) } as CSSProperties}
  >
    <Glyph name={icon} size={Math.round(size * 0.53)} />
  </span>
)

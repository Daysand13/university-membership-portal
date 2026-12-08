/**
 * How the app looks, for each way somebody has asked to see it.
 *
 * Pure data and arithmetic, with no React Native import, so the tests can
 * hold every palette to its contrast floor. The hooks that hand a theme to
 * a screen live in src/a11y/preferences.tsx.
 *
 * The website offers dark mode, high contrast and three text sizes, and so
 * does the app — the same choices, in the same words. Each combination is a
 * palette here, chosen against a contrast calculation rather than by eye,
 * and tests/theme.test.ts holds every one of them to its floor: 4.5:1 for
 * text in the ordinary palettes, 7:1 in the high-contrast ones, and 3:1 for
 * the edge of anything you can type into.
 *
 * This association exists for students with special needs. Several members
 * read at the largest size, some have low vision, and a phone is used in
 * Ghanaian daylight through a scratched screen protector — so a palette
 * that merely looks calm is not good enough.
 *
 * Colours are named for what they do, not for what they are. "heading"
 * rather than "primary": in dark mode the heading is a pale blue and the
 * button behind white text is a deep one, and one name for both would be
 * wrong in one mode or the other.
 */

export interface Palette {
  /** The screen behind the cards. */
  background: string;
  /** Cards, sheets, text boxes. */
  surface: string;
  /** Pressed card. */
  surfacePressed: string;
  /** A card's edge. Decoration; the shadow and spacing also separate cards. */
  line: string;
  /** The edge of a control — a text box, a tick box. Held to 3:1. */
  lineStrong: string;

  ink: string;
  muted: string;
  placeholder: string;
  heading: string;
  /** Links, the label of an outline button, a chosen option. */
  accentText: string;

  button: string;
  buttonPressed: string;
  onButton: string;

  headerFrom: string;
  /** The light end of the header gradient. Still carries a white title. */
  headerTo: string;
  onHeader: string;

  tabBar: string;
  tabActive: string;
  tabInactive: string;

  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;

  /** The association's gold: a highlight behind a few words, never a page. */
  gold: string;
  onGold: string;

  /**
   * The colours of the feature tiles, one pair per family of services, so
   * a grid of them reads at a glance. The icon on its tint is held to 3:1
   * (an icon is not text, and always has its words beside it).
   */
  tileBlue: string;
  tileBlueBg: string;
  tileGreen: string;
  tileGreenBg: string;
  tilePurple: string;
  tilePurpleBg: string;
  tileOrange: string;
  tileOrangeBg: string;
  tileTeal: string;
  tileTealBg: string;
  tileRose: string;
  tileRoseBg: string;

  /** Behind an icon, never behind words. */
  decoration: string;
  /** Behind a dialog. */
  overlay: string;
  white: string;
}

const light: Palette = {
  background: "#F4F5FB",
  surface: "#FFFFFF",
  surfacePressed: "#E9EBF7",
  line: "#E0E3F0",
  lineStrong: "#6E759E",
  ink: "#12142E",
  muted: "#4D5372",
  placeholder: "#676E91",
  heading: "#1C1E54",
  accentText: "#2E3192",
  button: "#24266B",
  buttonPressed: "#14153D",
  onButton: "#FFFFFF",
  headerFrom: "#14153D",
  headerTo: "#2E3192",
  onHeader: "#FFFFFF",
  tabBar: "#FFFFFF",
  tabActive: "#24266B",
  tabInactive: "#5A6083",
  success: "#0F7A50",
  successBg: "#E3F4EC",
  warning: "#8A5A00",
  warningBg: "#FBF0DC",
  danger: "#A81F16",
  dangerBg: "#FBE9E7",
  gold: "#F2C14E",
  onGold: "#14153D",
  tileBlue: "#1D4ED8",
  tileBlueBg: "#E6EDFF",
  tileGreen: "#15803D",
  tileGreenBg: "#E2F5E8",
  tilePurple: "#6D28D9",
  tilePurpleBg: "#F0E8FE",
  tileOrange: "#C2410C",
  tileOrangeBg: "#FFEDDF",
  tileTeal: "#0F766E",
  tileTealBg: "#DCF4F1",
  tileRose: "#BE123C",
  tileRoseBg: "#FFE6EC",
  decoration: "#C9971F",
  overlay: "rgba(20, 21, 61, 0.6)",
  white: "#FFFFFF",
};

const dark: Palette = {
  background: "#0D0E1D",
  surface: "#17192F",
  surfacePressed: "#23264A",
  line: "#2D3058",
  lineStrong: "#7D84B8",
  ink: "#EEF0FA",
  muted: "#B6BBDB",
  placeholder: "#959BC4",
  heading: "#C9CEF8",
  accentText: "#B3B9F6",
  button: "#3B3FA8",
  buttonPressed: "#2E3192",
  onButton: "#FFFFFF",
  headerFrom: "#14153D",
  headerTo: "#2E3192",
  onHeader: "#FFFFFF",
  tabBar: "#111227",
  tabActive: "#F2C14E",
  tabInactive: "#B0B6DA",
  success: "#6FD3A2",
  successBg: "#12352A",
  warning: "#F2C077",
  warningBg: "#3A2C10",
  danger: "#FF9A90",
  dangerBg: "#3D1714",
  gold: "#F2C14E",
  onGold: "#14153D",
  tileBlue: "#93B4FF",
  tileBlueBg: "#1B2548",
  tileGreen: "#7EDB9F",
  tileGreenBg: "#15301F",
  tilePurple: "#C6AAFF",
  tilePurpleBg: "#2A1E48",
  tileOrange: "#FFB07A",
  tileOrangeBg: "#3A2416",
  tileTeal: "#6EDCD0",
  tileTealBg: "#12302D",
  tileRose: "#FF9DB5",
  tileRoseBg: "#3D1622",
  decoration: "#6B5414",
  overlay: "rgba(0, 0, 0, 0.7)",
  white: "#FFFFFF",
};

/** Stronger text and edges. What the website's High contrast switch does. */
const lightContrast: Palette = {
  ...light,
  background: "#FFFFFF",
  surfacePressed: "#E2E4F3",
  line: "#3B3F66",
  lineStrong: "#14153D",
  ink: "#000000",
  muted: "#1D1F3A",
  placeholder: "#3B3F66",
  heading: "#14153D",
  accentText: "#14153D",
  button: "#14153D",
  buttonPressed: "#0A0B24",
  headerFrom: "#0A0B24",
  headerTo: "#14153D",
  tabBar: "#FFFFFF",
  tabActive: "#0A0B24",
  tabInactive: "#2B2E52",
  success: "#0A5A3A",
  warning: "#5C3C00",
  danger: "#7E140D",
  onGold: "#000000",
  tileBlue: "#1E3A8A",
  tileGreen: "#14532D",
  tilePurple: "#4C1D95",
  tileOrange: "#7C2D12",
  tileTeal: "#134E4A",
  tileRose: "#881337",
};

const darkContrast: Palette = {
  ...dark,
  background: "#000000",
  surface: "#0A0A14",
  surfacePressed: "#1A1B33",
  line: "#A6ABD6",
  lineStrong: "#E8EAF8",
  ink: "#FFFFFF",
  muted: "#E3E5F5",
  placeholder: "#BEC2E3",
  heading: "#D9DCFF",
  accentText: "#D9DCFF",
  button: "#2E3192",
  buttonPressed: "#24266B",
  headerFrom: "#0A0B24",
  headerTo: "#24266B",
  tabBar: "#000000",
  tabActive: "#FFD36B",
  tabInactive: "#E8EAF8",
  success: "#8FE3B9",
  successBg: "#0F2A20",
  warning: "#FFD58A",
  warningBg: "#2E2208",
  danger: "#FFB3AB",
  dangerBg: "#2E100D",
  tileBlue: "#B9CDFF",
  tileGreen: "#A6EBC0",
  tilePurple: "#DCCBFF",
  tileOrange: "#FFCBA6",
  tileTeal: "#A3EDE5",
  tileRose: "#FFC2D1",
};

export const PALETTES = { light, dark, lightContrast, darkContrast } as const;

export type TextSize = "standard" | "large" | "larger";

/** The website's three sizes, as a multiplier. Three, not a slider: a slider is hard with a tremor. */
export const TEXT_SCALE: Record<TextSize, number> = { standard: 1, large: 1.15, larger: 1.3 };

export interface DisplayPreferences {
  textSize: TextSize;
  highContrast: boolean;
  dark: boolean;
}

export const DEFAULT_PREFERENCES: DisplayPreferences = { textSize: "standard", highContrast: false, dark: false };

const BASE_TYPE = {
  title: 24,
  heading: 19,
  subheading: 16,
  body: 15,
  small: 13,
  tiny: 11,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** Generous corners: most of what "soft" turns out to mean. */
export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/**
 * The smallest a control may be. 48dp is Android's own guidance, and not a
 * nicety here: a member with a tremor cannot hit a 32dp button reliably.
 */
export const TOUCH_TARGET = 48;

export interface Theme {
  colours: Palette;
  type: Record<keyof typeof BASE_TYPE, number>;
  /** 1 normally, 2 in high contrast — a hairline is the first thing low vision loses. */
  border: number;
  dark: boolean;
  highContrast: boolean;
  textSize: TextSize;
  shadow: {
    card: object;
    raised: object;
  };
}

export function buildTheme(preferences: DisplayPreferences): Theme {
  const colours = preferences.dark
    ? preferences.highContrast
      ? darkContrast
      : dark
    : preferences.highContrast
      ? lightContrast
      : light;
  const scale = TEXT_SCALE[preferences.textSize];
  const type = Object.fromEntries(
    Object.entries(BASE_TYPE).map(([name, size]) => [name, Math.round(size * scale)]),
  ) as Theme["type"];

  // Android renders shadows through elevation, which darkens edges; shallow
  // ones keep it soft. In dark mode a shadow is invisible anyway, and the
  // border does the work.
  const card = preferences.dark
    ? { elevation: 0, shadowOpacity: 0 }
    : { shadowColor: "#14153D", shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 };
  const raised = preferences.dark
    ? { elevation: 0, shadowOpacity: 0 }
    : { shadowColor: "#14153D", shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 };

  return {
    colours,
    type,
    border: preferences.highContrast ? 2 : 1,
    dark: preferences.dark,
    highContrast: preferences.highContrast,
    textSize: preferences.textSize,
    shadow: { card, raised },
  };
}

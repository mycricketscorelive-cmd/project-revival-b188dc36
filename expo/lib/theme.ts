import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
const baize = {
  background: "#0a2219",
  foreground: "#f4edd8",
  card: "#12301f",
  cardForeground: "#f4edd8",
  primary: "#e2b23f",
  primaryForeground: "#1a1304",
  secondary: "#17392b",
  secondaryForeground: "#f4edd8",
  muted: "#17392b",
  mutedForeground: "#a8bfae",
  destructive: "#ff7a6b",
  destructiveForeground: "#2a0703",
  border: "#25483a",
  input: "#17392b",
  // The table itself: felt, its wooden rail, and the red numerals on odd cards.
  felt: "#11553a",
  feltLight: "#1f8259",
  feltDeep: "#0b2c1f",
  rail: "#6b4a1f",
  railLight: "#a8763a",
  shadow: "#000000",
  railDeep: "#3d2a11",
  cardRed: "#b3261e",
  cardBack: "#7a1f1a",
  chip: "#1fa971",
  chipDeep: "#0c5a3c",
  goldLight: "#ffe9a3",
  goldMid: "#c98f24",
  goldDeep: "#8a5a12",
  spot: "#fff4cf",
} as const;

// The idea: stamped ivory number tiles and a brass pot on green baize, in a lounge at night. Motion verb: drop and settle.
export const palette = { light: baize, dark: baize } as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};

// Big Shoulders Display: condensed, stamped numerals for tiles, the pot and titles.
export const font = { display: "BigShouldersDisplay_800ExtraBold", displayBold: "BigShouldersDisplay_700Bold" } as const;

// Seat colours a player picks from; one lightness and chroma, so none shouts.
export const avatarHues = ["#c98a4b", "#b9735f", "#a66f9c", "#6f86c2", "#4f9aa3", "#6f9a5e"] as const;

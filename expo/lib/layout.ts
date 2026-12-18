import { Platform, useWindowDimensions, type ViewStyle } from "react-native";

import { space } from "./theme";

/** The widest a column of text and controls reads well, in points. */
export const READABLE_WIDTH = 640;

export type DeviceClass = "phone" | "tablet" | "desktop";

export interface DeviceLayout {
  width: number;
  height: number;
  isLandscape: boolean;
  isCompact: boolean;
  isTablet: boolean;
  deviceClass: DeviceClass;
  horizontalPadding: number;
  cardStyle: ViewStyle;
}

/**
 * Keeps a screen's content in one readable, centred column on tablets, foldables and landscape phones. Spread it
 * into a scroll view's `contentContainerStyle` (or a screen's content view); grounds, scenes and full-bleed art stay
 * outside it and run edge to edge.
 */
export const readable: ViewStyle = { width: "100%", maxWidth: READABLE_WIDTH, alignSelf: "center" };

/**
 * Returns device-aware layout metrics for Android/iOS phones, tablets, iPads, and desktop web browsers.
 */
export function useDeviceLayout(): DeviceLayout {
  const { width, height } = useWindowDimensions();
  const shortestSide = Math.min(width, height);
  const isLandscape = width > height;
  const isCompact = width < 380;
  const isPad = Platform.OS === "ios" && Boolean((Platform as { isPad?: boolean }).isPad);

  let deviceClass: DeviceClass = "phone";
  if (Platform.OS === "web" && width >= 1024) {
    deviceClass = "desktop";
  } else if (isPad || shortestSide >= 600) {
    deviceClass = "tablet";
  }

  const isTablet = deviceClass !== "phone";
  const horizontalPadding = isTablet ? 32 : isCompact ? 16 : space.margin;
  const cardMaxWidth = deviceClass === "desktop" ? 460 : isTablet ? 520 : READABLE_WIDTH;

  return {
    width,
    height,
    isLandscape,
    isCompact,
    isTablet,
    deviceClass,
    horizontalPadding,
    cardStyle: { width: "100%", maxWidth: cardMaxWidth, alignSelf: "center" },
  };
}

/**
 * How many columns of at least `minWidth` fit the window, for grids that should grow on wide screens
 * (`numColumns={columns}`, `key={columns}` on a FlatList). `width` is each column's width inside the page margins.
 */
export function useColumns(minWidth: number, gap: number = space.item, margin: number = space.margin) {
  const { width } = useWindowDimensions();
  const inner = width - margin * 2;
  const columns = Math.max(1, Math.floor((inner + gap) / (minWidth + gap)));
  return { columns, width: (inner - gap * (columns - 1)) / columns };
}

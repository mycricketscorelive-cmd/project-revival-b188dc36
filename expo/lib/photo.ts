// Choosing a picture from the phone and shrinking it to a small square before it is sent.
import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

/** False on a build made before the picker was added: the app says so instead of failing. */
export const photoPickerAvailable =
  Platform.OS === "web" ||
  (requireOptionalNativeModule("ExponentImagePicker") != null && requireOptionalNativeModule("ExpoImageManipulator") != null);

/** Opens the photo library and returns the chosen picture as a square JPEG in base64, or null when cancelled. */
export async function pickPhoto(side: number): Promise<string | null> {
  if (!photoPickerAvailable) return null;
  const Picker = await import("expo-image-picker");
  const Manipulator = await import("expo-image-manipulator");
  const picked = await Picker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  // Not every platform offers the square crop, so the middle square is taken here.
  const edge = Math.min(asset.width, asset.height);
  const crop = { originX: Math.floor((asset.width - edge) / 2), originY: Math.floor((asset.height - edge) / 2), width: edge, height: edge };
  const out = await Manipulator.manipulateAsync(asset.uri, [...(edge > 0 ? [{ crop }] : []), { resize: { width: side, height: side } }], {
    compress: 0.8,
    format: Manipulator.SaveFormat.JPEG,
    base64: true,
  });
  return out.base64 ?? null;
}

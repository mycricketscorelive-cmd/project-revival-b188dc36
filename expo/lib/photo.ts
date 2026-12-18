// Choosing or capturing a picture on iOS/Android (JPEG, PNG, HEIC/HEIF converted natively by ImageManipulator) and shrinking it to a square JPEG.
import { requireOptionalNativeModule } from "expo";

/** False on a native build made before the picker/manipulator was added. */
export const photoPickerAvailable =
  requireOptionalNativeModule("ExponentImagePicker") != null && requireOptionalNativeModule("ExpoImageManipulator") != null;

async function assetToSquareJpeg(
  asset: { uri: string; width: number; height: number },
  side: number,
): Promise<string | null> {
  const Manipulator = await import("expo-image-manipulator");
  const edge = Math.min(asset.width, asset.height);
  const crop = {
    originX: Math.floor((asset.width - edge) / 2),
    originY: Math.floor((asset.height - edge) / 2),
    width: edge,
    height: edge,
  };
  const out = await Manipulator.manipulateAsync(
    asset.uri,
    [...(edge > 0 ? [{ crop }] : []), { resize: { width: side, height: side } }],
    {
      compress: 0.82,
      format: Manipulator.SaveFormat.JPEG,
      base64: true,
    },
  );
  return out.base64 ?? null;
}

/** Opens the photo library and returns square JPEG base64, or null when cancelled. */
export async function pickPhoto(side: number): Promise<string | null> {
  if (!photoPickerAvailable) return null;
  const Picker = await import("expo-image-picker");
  const picked = await Picker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  return assetToSquareJpeg(asset, side);
}

/** Opens the native device camera on iOS/Android and returns square JPEG base64, or null when cancelled. */
export async function takeNativeCameraPhoto(side: number): Promise<string | null> {
  if (!photoPickerAvailable) return null;
  const Picker = await import("expo-image-picker");
  const permission = await Picker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error("Camera permission is needed to take a live photo.");
  }
  const taken = await Picker.launchCameraAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  const asset = taken.canceled ? undefined : taken.assets[0];
  if (!asset) return null;
  return assetToSquareJpeg(asset, side);
}

/**
 * Native stub for web-only CameraModal; native iOS/Android uses `takeNativeCameraPhoto` in `@/lib/photo`.
 */
export function CameraModal(_props: {
  open: boolean;
  side: number;
  onCancel: () => void;
  onCapture: (base64: string) => void;
}) {
  return null;
}

// Web picture picker supporting JPEG, JPG, PNG, WebP, and HEIC/HEIF (iPhone/Samsung), cropped to a square JPEG.
export const photoPickerAvailable = true;

function isHeicLike(mimeType: string | undefined, fileName: string | undefined, uri: string): boolean {
  const mime = (mimeType ?? "").toLowerCase();
  const name = (fileName ?? uri).toLowerCase();
  return mime.includes("heic") || mime.includes("heif") || /\.heic(\?|$)/i.test(name) || /\.heif(\?|$)/i.test(name);
}

async function webBlobToSquareJpeg(blob: Blob, side: number, forceHeic: boolean): Promise<string> {
  let workingBlob = blob;
  const typeLower = (blob.type ?? "").toLowerCase();
  if (forceHeic || typeLower.includes("heic") || typeLower.includes("heif")) {
    const mod = await import("heic2any");
    const heic2any = (mod.default ?? mod) as (opts: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]>;
    const converted = await heic2any({ blob, toType: "image/jpeg", quality: 0.88 });
    workingBlob = Array.isArray(converted) ? converted[0]! : converted;
  }

  const objectUrl = URL.createObjectURL(workingBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image"));
      el.src = objectUrl;
    });
    const edge = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = Math.floor((img.naturalWidth - edge) / 2);
    const sy = Math.floor((img.naturalHeight - edge) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, sx, sy, edge, edge, 0, 0, side, side);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    return dataUrl.replace(/^data:[^,]*,/, "");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Opens the browser file picker (JPEG, JPG, PNG, WebP, HEIC/HEIF) and returns square JPEG base64, or null. */
export async function pickPhoto(side: number): Promise<string | null> {
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*,.heic,.heif,.jpg,.jpeg,.png,.webp";
    let settled = false;
    const done = (value: File | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    input.onchange = () => done(input.files?.[0] ?? null);
    input.addEventListener("cancel", () => done(null));
    input.click();
  });
  if (!file) return null;
  const heic = isHeicLike(file.type, file.name, file.name);
  return webBlobToSquareJpeg(file, side, heic);
}

/** Web uses `CameraModal` instead of native launcher. */
export async function takeNativeCameraPhoto(_side: number): Promise<string | null> {
  return null;
}

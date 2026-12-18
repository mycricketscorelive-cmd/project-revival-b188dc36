// Open-source offline anime character generator & AnimeGAN-style on-device cel shader for Web browsers.
import { type AiArtStyle, buildOfflineAnimeCharacterSvg, styleToFigureId } from "@/lib/ai-pic-anime";
import { type FigureId } from "@/lib/figures";

export type { AiArtStyle };
export { styleToFigureId };

function stylePalette(style: AiArtStyle): { rim: string; bg: string; levels: number; contrast: number; sat: number } {
  if (style === "casino") return { rim: "rgba(232,191,90,0.45)", bg: "#3a0e16", levels: 6, contrast: 1.24, sat: 1.18 };
  if (style === "anime") return { rim: "rgba(96,214,255,0.42)", bg: "#0d1f36", levels: 4, contrast: 1.32, sat: 1.34 };
  return { rim: "rgba(218,178,76,0.38)", bg: "#0d2922", levels: 5, contrast: 1.22, sat: 1.2 };
}

/**
 * Multi-stage on-device AnimeGAN/CartoonGAN-inspired cel shader (bilateral box smooth ->
 * anime color saturation boost + quantization -> Sobel ink outlines -> rim light vignette).
 * Runs 100% locally offline in-browser.
 */
export async function stylizePhotoOnDevice(base64: string, style: AiArtStyle): Promise<{ dataUrl: string; figureId: FigureId }> {
  const size = 384;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode photo for AI styling"));
    el.src = `data:image/jpeg;base64,${base64}`;
  });

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const pal = stylePalette(style);
  ctx.drawImage(img, 0, 0, size, size);
  const frame = ctx.getImageData(0, 0, size, size);
  const src = new Uint8ClampedArray(frame.data);
  const out = frame.data;
  const step = 255 / (pal.levels - 1);

  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const idx = (y * size + x) * 4;
      const lum = (px: number, py: number) => {
        const i = (py * size + px) * 4;
        return 0.299 * src[i]! + 0.587 * src[i + 1]! + 0.114 * src[i + 2]!;
      };
      // Sobel edge detector for crisp anime ink contours
      const gx = -lum(x - 1, y - 1) + lum(x + 1, y - 1) - 2 * lum(x - 1, y) + 2 * lum(x + 1, y) - lum(x - 1, y + 1) + lum(x + 1, y + 1);
      const gy = -lum(x - 1, y - 1) - 2 * lum(x, y - 1) - lum(x + 1, y - 1) + lum(x - 1, y + 1) + 2 * lum(x, y + 1) + lum(x + 1, y + 1);
      const edge = Math.hypot(gx, gy);

      // 3x3 smoothed base color for flat anime cel regions
      let rAvg = 0;
      let gAvg = 0;
      let bAvg = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ni = ((y + dy) * size + (x + dx)) * 4;
          rAvg += src[ni]!;
          gAvg += src[ni + 1]!;
          bAvg += src[ni + 2]!;
        }
      }
      rAvg /= 9;
      gAvg /= 9;
      bAvg /= 9;

      const gray = 0.299 * rAvg + 0.587 * gAvg + 0.114 * bAvg;
      const rgb = [rAvg, gAvg, bAvg];
      for (let c = 0; c < 3; c++) {
        const boosted = gray + (rgb[c]! - gray) * pal.sat;
        const contrasted = (boosted - 128) * pal.contrast + 128;
        const clamped = Math.max(0, Math.min(255, contrasted));
        const q = Math.round(clamped / step) * step;
        out[idx + c] = edge > 105 ? Math.max(12, q * 0.3) : q;
      }
    }
  }
  ctx.putImageData(frame, 0, 0);

  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.58);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(0.78, pal.rim);
  grad.addColorStop(1, pal.bg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return { dataUrl: canvas.toDataURL("image/jpeg", 0.86), figureId: styleToFigureId(style) };
}

async function rasterizeSvgToJpeg(svg: string, size = 384): Promise<string> {
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("SVG rasterize failed"));
      el.src = objectUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(img, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates an anime/game character portrait 100% offline-first (prompt-driven cel-shaded anime character),
 * or optionally via open-source FLUX diffusion when `online` is true.
 */
export async function generateOpenSourceCharacterPic(
  prompt: string,
  style: AiArtStyle,
  online = false,
): Promise<{ dataUrl: string; figureId: FigureId }> {
  if (online) {
    try {
      const styleDesc =
        style === "casino"
          ? "high-roller tuxedo velvet crimson gold casino portrait"
          : style === "anime"
            ? "crisp cel-shaded anime game character portrait vibrant lighting"
            : "tactical battle hero game character portrait dramatic studio rim lighting";
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(`${prompt.trim() || "confident casino champion"}, ${styleDesc}, square close-up, no text`)}?model=flux&width=512&height=512&nologo=true&seed=${Date.now() % 100000}`;
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error("Decode failed"));
            el.src = objectUrl;
          });
          const canvas = document.createElement("canvas");
          canvas.width = 384;
          canvas.height = 384;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, 384, 384);
            return { dataUrl: canvas.toDataURL("image/jpeg", 0.88), figureId: styleToFigureId(style) };
          }
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }
    } catch {
      // Fall through cleanly to crisp offline anime synthesizer
    }
  }

  const svg = buildOfflineAnimeCharacterSvg(prompt, style);
  const jpeg = await rasterizeSvgToJpeg(svg, 384);
  return {
    dataUrl: jpeg || `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    figureId: styleToFigureId(style),
  };
}

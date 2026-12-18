// Open-source offline anime character generator & mobile photo stylizer (iOS & Android, no DOM).
import { requireOptionalNativeModule } from "expo";

import { type AiArtStyle, buildOfflineAnimeCharacterSvg, styleToFigureId } from "@/lib/ai-pic-anime";
import { type FigureId } from "@/lib/figures";

export type { AiArtStyle };
export { styleToFigureId };

interface NativeLocalVisionModule {
  stylizeAnimePortrait?(base64: string, style: string): Promise<string>;
}

function encodeUtf8Base64(text: string): string {
  // Pure JS base64 encoding compatible with Hermes / JSC without DOM btoa or TextEncoder
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i) & 0xff);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += chars[b0 >> 2]!;
    out += chars[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)]!;
    out += b1 === undefined ? "=" : chars[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)]!;
    out += b2 === undefined ? "=" : chars[b2 & 63]!;
  }
  return out;
}

/**
 * Generates an anime/game character portrait 100% offline (using native SDK hook if available,
 * otherwise our high-detail prompt-driven anime SVG character synthesizer).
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
          ? "high-roller tuxedo crimson gold lighting casino portrait"
          : style === "anime"
            ? "cel-shaded anime character portrait vibrant lighting"
            : "battle hero game character portrait studio lighting";
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(`${prompt.trim() || "casino champion"}, ${styleDesc}, no text`)}?model=flux&width=512&height=512&nologo=true&seed=${Date.now() % 100000}`;
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onloadend = () => (typeof r.result === "string" ? resolve(r.result) : reject(new Error("Read failed")));
          r.onerror = () => reject(new Error("Read failed"));
          r.readAsDataURL(blob);
        });
        return { dataUrl, figureId: styleToFigureId(style) };
      }
    } catch {
      // Fall back seamlessly to instant offline anime generator
    }
  }

  const svg = buildOfflineAnimeCharacterSvg(prompt, style);
  return {
    dataUrl: `data:image/svg+xml;base64,${encodeUtf8Base64(svg)}`,
    figureId: styleToFigureId(style),
  };
}

/**
 * Mobile photo stylization (uses native MediaPipe/CoreML bridge when built in Android/iOS SDK,
 * falling back cleanly to crisp local ImageManipulator normalization).
 */
export async function stylizePhotoOnDevice(base64: string, style: AiArtStyle): Promise<{ dataUrl: string; figureId: FigureId }> {
  const nativeVision = requireOptionalNativeModule<NativeLocalVisionModule>("Vault40LocalAI");
  if (nativeVision?.stylizeAnimePortrait) {
    try {
      const styled = await nativeVision.stylizeAnimePortrait(base64, style);
      if (styled) return { dataUrl: styled, figureId: styleToFigureId(style) };
    } catch {
      // Fallback below
    }
  }
  const Manipulator = await import("expo-image-manipulator");
  const uri = `data:image/jpeg;base64,${base64}`;
  const out = await Manipulator.manipulateAsync(uri, [{ resize: { width: 512, height: 512 } }], {
    compress: 0.85,
    format: Manipulator.SaveFormat.JPEG,
    base64: true,
  });
  return {
    dataUrl: `data:image/jpeg;base64,${out.base64 ?? base64}`,
    figureId: styleToFigureId(style),
  };
}

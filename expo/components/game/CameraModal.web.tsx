import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, Text as RNText, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { symbolProps } from "@/lib/symbols";
import { font, useThemeColors } from "@/lib/theme";

/**
 * Live camera capture modal for web browsers (using getUserMedia + square center crop).
 */
export function CameraModal({
  open,
  side,
  onCancel,
  onCapture,
}: {
  open: boolean;
  side: number;
  onCancel: () => void;
  onCapture: (base64: string) => void;
}) {
  const c = useThemeColors();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setReady(false);

    if (!navigator?.mediaDevices?.getUserMedia) {
      setError("Live camera is not available in this browser.");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setError("Could not access your camera. Allow camera permission and try again.");
      });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, facing]);

  const snap = () => {
    const video = videoRef.current;
    if (!video) return;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    const edge = Math.min(vw, vh);
    const sx = Math.floor((vw - edge) / 2);
    const sy = Math.floor((vh - edge) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (facing === "user") {
      ctx.translate(side, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, edge, edge, 0, 0, side, side);
    const base64 = canvas.toDataURL("image/jpeg", 0.84).replace(/^data:[^,]*,/, "");
    onCapture(base64);
  };

  if (!open) return null;

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/80 px-margin">
        <View style={{ borderColor: c.goldDeep }} className="w-full max-w-[420px] gap-item rounded-card border bg-card p-inset">
          <View className="flex-row items-center justify-between">
            <RNText style={{ fontFamily: font.display, fontSize: 24 }} className="text-primary">
              LIVE CAMERA
            </RNText>
            <Pressable accessibilityRole="button" accessibilityLabel="Close camera" onPress={onCancel} className="min-h-[40px] min-w-[40px] items-center justify-center">
              <SymbolView {...symbolProps("xmark")} size={20} tintColor={c.foreground} />
            </Pressable>
          </View>

          <View className="aspect-square w-full items-center justify-center overflow-hidden rounded-card bg-background">
            {error ? (
              <Text className="px-inset text-center text-[15px] text-destructive">{error}</Text>
            ) : (
              <video
                ref={videoRef}
                playsInline
                muted
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: facing === "user" ? "scaleX(-1)" : undefined,
                }}
              />
            )}
          </View>

          <View className="flex-row gap-stack">
            <Pressable
              accessibilityRole="button"
              onPress={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
              className="min-h-[48px] flex-row items-center justify-center gap-inline rounded-control bg-secondary px-item active:opacity-80"
            >
              <SymbolView {...symbolProps("arrow.triangle.2.circlepath")} size={18} tintColor={c.foreground} />
              <Text className="text-[15px] font-semibold">Flip</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!ready || !!error}
              onPress={snap}
              className={`min-h-[48px] flex-1 flex-row items-center justify-center gap-stack rounded-control bg-primary active:opacity-80 ${!ready || error ? "opacity-40" : ""}`}
            >
              <SymbolView {...symbolProps("camera")} size={20} tintColor={c.primaryForeground} />
              <RNText style={{ fontFamily: font.display, fontSize: 20, letterSpacing: 1 }} className="text-primary-foreground">
                CAPTURE PHOTO
              </RNText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

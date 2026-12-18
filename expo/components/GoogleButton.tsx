import { Pressable, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";

// Google's own mark and dark-theme button colours, which its branding rules fix; they are not the app's palette.
const GOOGLE_G = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>`;
const GOOGLE_DARK = { background: "#131314", border: "#8E918F", text: "#E3E3E3" } as const;

export function GoogleButton({
  onPress,
  disabled,
  translucent,
}: {
  onPress: () => void;
  disabled?: boolean;
  translucent?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: translucent ? "rgba(10, 20, 16, 0.25)" : GOOGLE_DARK.background,
        borderColor: translucent ? "rgba(244, 237, 216, 0.35)" : GOOGLE_DARK.border,
        borderWidth: 1,
        gap: 10,
        opacity: disabled ? 0.5 : 1,
      }}
      className="min-h-[52px] flex-row items-center justify-center rounded-control px-[12px] active:opacity-80"
    >
      {/* Wrap SvgXml so accessible={false} stays on View rather than leaking onto the web <svg> DOM node. */}
      <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none">
        <SvgXml xml={GOOGLE_G} width={18} height={18} />
      </View>
      <Text style={{ color: GOOGLE_DARK.text, fontSize: 14, lineHeight: 20, fontWeight: "500" }}>
        Continue with Google
      </Text>
    </Pressable>
  );
}

import { Share } from "react-native";

/** Copies text on native phones via share sheet fallback. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await Share.share({ message: text });
    return true;
  } catch {
    return false;
  }
}

// Table sounds, synthesized: no audio files to ship. Plays nothing where the audio module is missing.
import { Platform, TurboModuleRegistry } from "react-native";
import type * as AudioModule from "react-native-audio-api";

export const Audio: typeof AudioModule | null = Platform.OS === "web" || TurboModuleRegistry?.get("AudioAPIModule") ? require("react-native-audio-api") : null;

let enabled = true;
let ctx: AudioModule.AudioContext | null = null;

/** The player's Sound setting. */
export function setSoundEnabled(value: boolean) {
  enabled = value;
}

type Wave = "sine" | "triangle" | "square";
/** One note: frequency in Hz, when it starts and how long it rings (seconds), and how loud. */
type Note = [freq: number, at: number, length: number, volume?: number, wave?: Wave];

function play(notes: Note[]) {
  if (!enabled || !Audio) return;
  try {
    ctx ??= new Audio.AudioContext();
    const audio = ctx;
    // A browser keeps audio asleep until the first tap.
    if (audio.state === "suspended") audio.resume().catch(() => {});
    const now = audio.currentTime;
    for (const [freq, at, length, volume = 0.12, wave = "sine"] of notes) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + at);
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.linearRampToValueAtTime(volume, now + at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now + at);
      osc.stop(now + at + length + 0.02);
    }
  } catch {
    // Sound is never worth breaking a hand for.
  }
}

export const sound = {
  tap: () => play([[620, 0, 0.05, 0.07, "triangle"]]),
  deal: (cards = 2) => play(Array.from({ length: cards }, (_, i): Note => [210 + (i % 2) * 40, i * 0.09, 0.05, 0.1, "square"])),
  flip: () => play([[420, 0, 0.04, 0.09, "triangle"], [760, 0.04, 0.07, 0.09, "triangle"]]),
  chip: () => play([[1900, 0, 0.06, 0.08], [2500, 0.03, 0.08, 0.06], [2100, 0.09, 0.07, 0.06]]),
  yourTurn: () => play([[880, 0, 0.09, 0.1], [1175, 0.11, 0.14, 0.1]]),
  hurry: () => play([[990, 0, 0.06, 0.08, "square"]]),
  win: () => play([[523, 0, 0.14], [659, 0.1, 0.14], [784, 0.2, 0.14], [1047, 0.3, 0.32, 0.14]]),
  jackpot: () =>
    play([[523, 0, 0.12], [659, 0.08, 0.12], [784, 0.16, 0.12], [1047, 0.24, 0.12], [1319, 0.32, 0.12], [1568, 0.4, 0.5, 0.15], [2093, 0.4, 0.5, 0.07]]),
  miss: () => play([[330, 0, 0.16, 0.1, "triangle"], [233, 0.14, 0.3, 0.1, "triangle"]]),
  spinTick: () => play([[1400, 0, 0.025, 0.06, "square"]]),
  levelUp: () => play([[659, 0, 0.12], [880, 0.1, 0.12], [1319, 0.2, 0.4, 0.14]]),
};

// Tells the server this app is open, so friends see the player online, and keeps the two numbers the lobby shows.
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { checkIn } from "./api.gen";
import { PING_MS } from "./game/social";
import { isBackendAvailable } from "./lovable-api";

export interface SocialCounts {
  /** Friend requests waiting for the player's answer. */
  requests: number;
  /** Friends whose app is open now. */
  online: number;
}

const NONE: SocialCounts = { requests: 0, online: 0 };
let counts = NONE;
const listeners = new Set<() => void>();

function set(next: SocialCounts) {
  if (next.requests === counts.requests && next.online === counts.online) return;
  counts = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useSocialCounts(): SocialCounts {
  return useSyncExternalStore(
    subscribe,
    () => counts,
    () => counts,
  );
}

/** Checks in now; the friends screen calls it after a request is answered so the lobby's numbers follow. */
export async function checkInNow(): Promise<void> {
  if (!isBackendAvailable()) return;
  try {
    set(await checkIn());
  } catch {
    // A missed check-in is made up by the next one.
  }
}

/**
 * Checks in while the app is open and in front. Nothing is sent from the background: a phone that is put away
 * goes quiet, and the server turns the player away and then offline on its own.
 */
export function usePresence(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) {
      set(NONE);
      return;
    }
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer) return;
      checkInNow();
      timer = setInterval(checkInNow, PING_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    if (AppState.currentState === "active") start();
    const sub = AppState.addEventListener("change", (state) => (state === "active" ? start() : stop()));
    return () => {
      stop();
      sub.remove();
    };
  }, [signedIn]);
}

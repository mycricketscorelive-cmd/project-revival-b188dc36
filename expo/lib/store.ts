import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import type { Difficulty, Match } from "./game/match";
import type { Mode, Ruleset } from "./game/rules";
import { setHapticsEnabled } from "./haptics";
import * as R from "./rewards";

export interface PastMatch {
  at: number;
  table: string;
  net: number;
  ending: string;
}

export interface State {
  loaded: boolean;
  /** Green Coins: the practice currency. */
  green: number;
  rewards: R.Rewards;
  profile: { name: string; avatar: number };
  haptics: boolean;
  match: Match | null;
  history: PastMatch[];
  ruleset: Ruleset;
  difficulty: Difficulty;
  seats: number;
}

export const BOT_NAMES = ["Meera", "Arjun", "Kabir", "Lakshmi", "Ravi", "Ananya", "Farhan", "Divya", "Suresh"];
export const START_GREEN = 1000;
export const BOT_STACK = 600;

/** Practice Vault from the game bible: ante 25, no table fee, bonus unit 25, pot cap 1,000. */
export const practiceMode = (ruleset: Ruleset): Mode => ({
  id: "practice",
  name: ruleset === "all" ? "Practice · All conditions" : "Practice · Classic",
  ruleset,
  ante: 25,
  fee: 0,
  bonus: 25,
  potCap: 1000,
});

const KEY = "vault40.state.v1";
let state: State = {
  loaded: false,
  green: START_GREEN,
  rewards: R.newRewards(Date.now()),
  profile: { name: "", avatar: 0 },
  haptics: true,
  match: null,
  history: [],
  ruleset: "all",
  difficulty: "medium",
  seats: 4,
};
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const getState = () => state;

export function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  setHapticsEnabled(state.haptics);
  notify();
  if (!state.loaded) return;
  const { loaded: _loaded, ...saved } = state;
  AsyncStorage.setItem(KEY, JSON.stringify(saved)).catch(() => {});
}

export async function loadStore() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) state = { ...state, ...JSON.parse(raw) };
  } catch {
    // Unreadable storage: start from the defaults.
  }
  state = { ...state, loaded: true };
  setHapticsEnabled(state.haptics);
  notify();
}

/** Saves the table; the player's stack is their Green Coin balance. A finished match is logged once. */
export function saveMatch(m: Match) {
  const you = m.seats[0];
  if (m.phase === "over" && !m.recorded) {
    const past: PastMatch = { at: Date.now(), table: m.mode.name, net: you.stack - you.start, ending: m.ending ?? "" };
    update({
      match: { ...m, recorded: true },
      green: you.stack,
      history: [past, ...state.history].slice(0, 20),
      rewards: R.countMatch(state.rewards, Date.now()),
    });
    return;
  }
  update({ match: m, green: you.stack });
}

/** Coins added to (or taken from) the balance outside a bet; an open match's seat moves with it. */
function greenPatch(delta: number): Partial<State> {
  const match = state.match
    ? { ...state.match, seats: state.match.seats.map((s, i) => (i === 0 ? { ...s, stack: s.stack + delta, start: s.start + delta } : s)) }
    : null;
  return { green: state.green + delta, match };
}

export function addGreen(delta: number): boolean {
  if (state.green + delta < 0) return false;
  update(greenPatch(delta));
  return true;
}

const claims = { hourly: R.claimHourly, chest: R.claimChest, daily: R.claimDaily, weekly: R.claimWeekly, spin: R.spin };
export type RewardKind = keyof typeof claims;

/** Claims a reward if it is ready; returns the coins it gave. */
export function claimReward(kind: RewardKind): number | null {
  const res = claims[kind](state.rewards, Date.now(), Math.random);
  if (!res) return null;
  update({ rewards: res.rewards, ...greenPatch(res.coins) });
  return res.coins;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStore(): State {
  return useSyncExternalStore(subscribe, getState, getState);
}

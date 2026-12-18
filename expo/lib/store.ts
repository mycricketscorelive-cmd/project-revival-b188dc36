import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { createMatch, type Difficulty, type Match } from "./game/match";
import type { Mode, Ruleset } from "./game/rules";
import type { EmoteId } from "./emotes";
import { setHapticsEnabled } from "./haptics";
import { afterHand, afterMatch, newStats, type Stats } from "./progress";
import * as R from "./rewards";
import { setSoundEnabled } from "./sound";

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
  profile: { name: string; avatar: number; look?: Record<string, string | undefined> | null; photoUrl?: string | null; figureUrl?: string | null; playerId?: string | null };
  /** The kind of table the player last chose; the lobby's Play button goes straight there. */
  lastMode: "ai" | "online" | "custom" | null;
  haptics: boolean;
  sound: boolean;
  /** Shows the chance of landing a bet on the player's turn. */
  hints: boolean;
  /** Computer opponents act without a pause to think. */
  fastBots: boolean;
  /** Character emote, lucky number (1-40) held card, coin/prop, lobby squad teammates, preferences, and joined clan. */
  emote: EmoteId;
  luckyNumber: number;
  prop: string;
  squadIds: string[];
  country: string;
  language: string;
  matchLanguage: string;
  clan: { id: string; tag: string; name: string; role: string } | null;
  stats: Stats;
  /** City tables already counted towards the player's level. */
  counted: string[];
  customAnte: number;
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

/** A table of the player's own making: the ante sets the bonus unit and the pot cap, as at the city tables. */
export const customMode = (ruleset: Ruleset, ante: number): Mode => ({
  id: "custom",
  name: ruleset === "all" ? "Custom · All conditions" : "Custom · Classic",
  ruleset,
  ante,
  fee: 0,
  bonus: ante,
  potCap: ante * 40,
});

const KEY = "vault40.state.v1";
const fresh = (): State => ({
  loaded: false,
  green: START_GREEN,
  rewards: R.newRewards(Date.now()),
  profile: { name: "", avatar: 0 },
  lastMode: null,
  haptics: true,
  sound: true,
  hints: true,
  fastBots: false,
  emote: "victory",
  luckyNumber: 7,
  prop: "card:7",
  squadIds: [],
  country: "IN",
  language: "en",
  matchLanguage: "en",
  clan: null,
  stats: newStats(),
  counted: [],
  customAnte: 25,
  match: null,
  history: [],
  ruleset: "all",
  difficulty: "medium",
  seats: 4,
});
let state: State = fresh();
/** The signed-in player this state belongs to; each account keeps its own copy on the phone. */
let owner: string | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const applySettings = () => {
  setHapticsEnabled(state.haptics);
  setSoundEnabled(state.sound);
};

export const getState = () => state;

export function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  applySettings();
  notify();
  if (!state.loaded || !owner) return;
  const { loaded: _loaded, ...saved } = state;
  AsyncStorage.setItem(`${KEY}.${owner}`, JSON.stringify(saved)).catch(() => {});
}

/**
 * Switches the phone's saved state to the signed-in player, or to a blank one when nobody is signed in,
 * so a name, seat colour or setting never carries over from one account to the next.
 */
export async function setOwner(id: string | null) {
  if (id === owner && (state.loaded || id === null)) return;
  owner = id;
  state = fresh();
  applySettings();
  notify();
  if (!id) return;
  let raw: string | null = null;
  try {
    // State saved before accounts existed belongs to nobody.
    await AsyncStorage.removeItem(KEY);
    raw = await AsyncStorage.getItem(`${KEY}.${id}`);
  } catch {
    // Unreadable storage: start from the defaults.
  }
  if (owner !== id) return;
  try {
    if (raw) state = { ...state, ...JSON.parse(raw), stats: { ...newStats(), ...JSON.parse(raw).stats } };
  } catch {
    // A damaged copy: start from the defaults.
  }
  state = { ...state, loaded: true };
  applySettings();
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
      stats: afterMatch(state.stats, you.stack - you.start),
    });
    return;
  }
  update({ match: m, green: you.stack });
}

/** Seats the player at a new table against computer opponents; false when their coins do not cover the ante. */
export function startAiMatch(mode: Mode, difficulty: Difficulty, seats: number): boolean {
  if (!state.loaded || state.green < mode.ante + mode.fee) return false;
  const players = [
    { name: state.profile.name || "You", isBot: false, stack: state.green },
    ...BOT_NAMES.slice(0, seats - 1).map((name) => ({ name, isBot: true, stack: mode.ante * 24 })),
  ];
  saveMatch(createMatch(mode, difficulty, players, Math.random));
  return true;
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
  const bestStreak = Math.max(state.stats.bestStreak, res.rewards.streakDay);
  update({ rewards: res.rewards, stats: { ...state.stats, bestStreak }, ...greenPatch(res.coins) });
  return res.coins;
}

/** Rolls the wheel now and pays when `pay` runs, so the coins arrive when the wheel has stopped. */
export function rollSpin(): { coins: number; pay: () => void } | null {
  const res = R.spin(state.rewards, Date.now(), Math.random);
  if (!res) return null;
  let paid = false;
  return {
    coins: res.coins,
    pay: () => {
      if (paid) return;
      paid = true;
      // Read again: the balance may have moved while the wheel turned.
      const again = R.spin(state.rewards, Date.now(), () => 0);
      if (again) update({ rewards: again.rewards, ...greenPatch(res.coins) });
    },
  };
}

/** The player's own bet has been settled, at a practice or a city table. */
export function countHand(o: { type: string; won: boolean; specials: readonly unknown[] }) {
  const stats = afterHand(state.stats, o);
  if (stats !== state.stats) update({ stats });
}

/** A city match has finished; each table counts once. */
export function countCityMatch(tableId: string, net: number) {
  if (state.counted.includes(tableId)) return;
  update({
    stats: afterMatch(state.stats, net),
    rewards: R.countMatch(state.rewards, Date.now()),
    counted: [tableId, ...state.counted].slice(0, 30),
  });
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

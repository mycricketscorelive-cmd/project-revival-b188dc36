// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface ActAtTableInput {
  id: string;
  action:
    | {
        type: "skip";
      }
    | {
        type: "bet";
        stake: number;
      }
    | {
        type: "risk";
        stake: number;
      }
    | {
        type: "squeeze";
        stepPct: number;
      };
}
export interface ActAtTableOutput {
  id: string;
  city: string;
  status: string;
  now: number;
  waiting: {
    players: string[];
    startsAt: number | null;
    since: number;
  } | null;
  game: {
    phase: string;
    round: number;
    pot: number;
    sidePot: number;
    tossWinner: number;
    order: number[];
    turn: number;
    you: number;
    seats: {
      name: string;
      stack: number;
      start: number;
      toss: number;
      gone: boolean;
      hand: [number, number] | null;
      last: {
        type: string;
        stake: number;
        drawn?: number;
        won: boolean;
        tier?: string;
        specials: string[];
        returned: number;
        net: number;
        potDelta: number;
        sideDelta: number;
      } | null;
    }[];
    result: {
      seat: number;
      outcome: {
        type: string;
        stake: number;
        drawn?: number;
        won: boolean;
        tier?: string;
        specials: string[];
        returned: number;
        net: number;
        potDelta: number;
        sideDelta: number;
      };
    } | null;
    showdown: {
      finalPot: number;
      phase2: boolean;
      seats: {
        picked: boolean;
        a: number | null;
        b: number | null;
        c: number | null;
        choice: (number | string) | null;
        d: number | null;
        least: number | null;
        won: boolean | null;
        payout: number | null;
      }[];
    } | null;
    ending: string | null;
    deadlineAt: number | null;
  } | null;
  notice: string | null;
}
export function actAtTable(input: ActAtTableInput): Promise<ActAtTableOutput> {
  return api.post<ActAtTableOutput>(`/api/public/table-act`, input);
}

export interface AskRulesInput {
  question: string;
  /**
   * @maxItems 8
   */
  history?: {
    role: "user" | "assistant";
    text: string;
  }[];
}
export interface AskRulesOutput {
  answer: string;
}
export function askRules(input: AskRulesInput): Promise<AskRulesOutput> {
  return api.post<AskRulesOutput>(`/api/public/rules-ask`, input);
}

export interface DeleteAccountOutput {
  deleted: boolean;
}
export function deleteAccount(): Promise<DeleteAccountOutput> {
  return api.delete<DeleteAccountOutput>(`/api/public/me`);
}

export interface GetMeOutput {
  name: string;
  avatar: number;
  coins: number;
  tableId: string | null;
}
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`);
}

export interface GetTableInput {
  id: string;
}
export interface GetTableOutput {
  id: string;
  city: string;
  status: string;
  now: number;
  waiting: {
    players: string[];
    startsAt: number | null;
    since: number;
  } | null;
  game: {
    phase: string;
    round: number;
    pot: number;
    sidePot: number;
    tossWinner: number;
    order: number[];
    turn: number;
    you: number;
    seats: {
      name: string;
      stack: number;
      start: number;
      toss: number;
      gone: boolean;
      hand: [number, number] | null;
      last: {
        type: string;
        stake: number;
        drawn?: number;
        won: boolean;
        tier?: string;
        specials: string[];
        returned: number;
        net: number;
        potDelta: number;
        sideDelta: number;
      } | null;
    }[];
    result: {
      seat: number;
      outcome: {
        type: string;
        stake: number;
        drawn?: number;
        won: boolean;
        tier?: string;
        specials: string[];
        returned: number;
        net: number;
        potDelta: number;
        sideDelta: number;
      };
    } | null;
    showdown: {
      finalPot: number;
      phase2: boolean;
      seats: {
        picked: boolean;
        a: number | null;
        b: number | null;
        c: number | null;
        choice: (number | string) | null;
        d: number | null;
        least: number | null;
        won: boolean | null;
        payout: number | null;
      }[];
    } | null;
    ending: string | null;
    deadlineAt: number | null;
  } | null;
  notice: string | null;
}
/** The caller's view of their table; also keeps their seat while they wait. */
export function getTable(input: GetTableInput): Promise<GetTableOutput> {
  return api.get<GetTableOutput>(`/api/public/table` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface JoinCityInput {
  city: string;
}
export interface JoinCityOutput {
  tableId: string;
}
/** Seats the caller at a waiting table in a city, or returns the table they already sit at. */
export function joinCity(input: JoinCityInput): Promise<JoinCityOutput> {
  return api.post<JoinCityOutput>(`/api/public/table-join`, input);
}

export interface LeaveTableInput {
  id: string;
}
export interface LeaveTableOutput {
  id: string;
  city: string;
  status: string;
  now: number;
  waiting: {
    players: string[];
    startsAt: number | null;
    since: number;
  } | null;
  game: {
    phase: string;
    round: number;
    pot: number;
    sidePot: number;
    tossWinner: number;
    order: number[];
    turn: number;
    you: number;
    seats: {
      name: string;
      stack: number;
      start: number;
      toss: number;
      gone: boolean;
      hand: [number, number] | null;
      last: {
        type: string;
        stake: number;
        drawn?: number;
        won: boolean;
        tier?: string;
        specials: string[];
        returned: number;
        net: number;
        potDelta: number;
        sideDelta: number;
      } | null;
    }[];
    result: {
      seat: number;
      outcome: {
        type: string;
        stake: number;
        drawn?: number;
        won: boolean;
        tier?: string;
        specials: string[];
        returned: number;
        net: number;
        potDelta: number;
        sideDelta: number;
      };
    } | null;
    showdown: {
      finalPot: number;
      phase2: boolean;
      seats: {
        picked: boolean;
        a: number | null;
        b: number | null;
        c: number | null;
        choice: (number | string) | null;
        d: number | null;
        least: number | null;
        won: boolean | null;
        payout: number | null;
      }[];
    } | null;
    ending: string | null;
    deadlineAt: number | null;
  } | null;
  notice: string | null;
}
export function leaveTable(input: LeaveTableInput): Promise<LeaveTableOutput> {
  return api.post<LeaveTableOutput>(`/api/public/table-leave`, input);
}

export interface ListCitiesOutput {
  cities: {
    id: string;
    name: string;
    kind: string;
    ante: number;
    fee: number;
    potCap: number;
    players: number;
  }[];
}
export function listCities(): Promise<ListCitiesOutput> {
  return api.get<ListCitiesOutput>(`/api/public/cities`);
}

export interface PickAtTableInput {
  id: string;
  bucket: number;
}
export interface PickAtTableOutput {
  id: string;
  city: string;
  status: string;
  now: number;
  waiting: {
    players: string[];
    startsAt: number | null;
    since: number;
  } | null;
  game: {
    phase: string;
    round: number;
    pot: number;
    sidePot: number;
    tossWinner: number;
    order: number[];
    turn: number;
    you: number;
    seats: {
      name: string;
      stack: number;
      start: number;
      toss: number;
      gone: boolean;
      hand: [number, number] | null;
      last: {
        type: string;
        stake: number;
        drawn?: number;
        won: boolean;
        tier?: string;
        specials: string[];
        returned: number;
        net: number;
        potDelta: number;
        sideDelta: number;
      } | null;
    }[];
    result: {
      seat: number;
      outcome: {
        type: string;
        stake: number;
        drawn?: number;
        won: boolean;
        tier?: string;
        specials: string[];
        returned: number;
        net: number;
        potDelta: number;
        sideDelta: number;
      };
    } | null;
    showdown: {
      finalPot: number;
      phase2: boolean;
      seats: {
        picked: boolean;
        a: number | null;
        b: number | null;
        c: number | null;
        choice: (number | string) | null;
        d: number | null;
        least: number | null;
        won: boolean | null;
        payout: number | null;
      }[];
    } | null;
    ending: string | null;
    deadlineAt: number | null;
  } | null;
  notice: string | null;
}
/** Locks the caller's showdown path: a bucket index from 0, or -1 for the pass. */
export function pickAtTable(input: PickAtTableInput): Promise<PickAtTableOutput> {
  return api.post<PickAtTableOutput>(`/api/public/table-pick`, input);
}

export interface UpdateMeInput {
  name?: string;
  avatar?: number;
}
export interface UpdateMeOutput {
  name: string;
  avatar: number;
}
export function updateMe(input: UpdateMeInput = {}): Promise<UpdateMeOutput> {
  return api.patch<UpdateMeOutput>(`/api/public/me`, input);
}

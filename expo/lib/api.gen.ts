// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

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
    faces?: {
      look: {
        [k: string]: string | undefined;
      } | null;
      photo: string | null;
    }[];
  } | null;
  friends?: {
    code: string;
    host: boolean;
    seats: number;
    ruleset: string;
    ante: number;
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
      look?: {
        [k: string]: string | undefined;
      } | null;
      photo?: string | null;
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

export interface AnswerFriendRequestInput {
  playerId: string;
  accept: boolean;
}
export interface AnswerFriendRequestOutput {
  relation: "none" | "sent" | "received" | "friends" | "__unknown__";
}
/** Accepts or declines a friend request that was sent to the caller. */
export function answerFriendRequest(input: AnswerFriendRequestInput): Promise<AnswerFriendRequestOutput> {
  return api.post<AnswerFriendRequestOutput>(`/api/public/social-answer`, input).then((data) => _knownEnums(data, {"props":{"relation":{"enum":["none","sent","received","friends"]}}}) as AnswerFriendRequestOutput);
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

export interface CheckInOutput {
  requests: number;
  online: number;
}
/** Tells the server the caller's app is open, and returns what the lobby shows about their friends. */
export function checkIn(): Promise<CheckInOutput> {
  return api.post<CheckInOutput>(`/api/public/presence`);
}

export interface CreateFriendsTableInput {
  ruleset: string;
  ante: number;
  seats: number;
}
export interface CreateFriendsTableOutput {
  tableId: string;
  code: string;
}
/** Opens a table for the caller's friends and returns the code they join with. Nothing is charged until it is dealt. */
export function createFriendsTable(input: CreateFriendsTableInput): Promise<CreateFriendsTableOutput> {
  return api.post<CreateFriendsTableOutput>(`/api/public/friends`, input);
}

export interface DeleteAccountOutput {
  deleted: boolean;
}
export function deleteAccount(): Promise<DeleteAccountOutput> {
  return api.delete<DeleteAccountOutput>(`/api/public/me`);
}

export interface GetMeOutput {
  name: string;
  playerId?: string;
  avatar: number;
  coins: number;
  tableId: string | null;
  look?: {
    [k: string]: string | undefined;
  } | null;
  photoUrl?: string | null;
  figureUrl?: string | null;
  artLeft?: number;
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
    faces?: {
      look: {
        [k: string]: string | undefined;
      } | null;
      photo: string | null;
    }[];
  } | null;
  friends?: {
    code: string;
    host: boolean;
    seats: number;
    ruleset: string;
    ante: number;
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
      look?: {
        [k: string]: string | undefined;
      } | null;
      photo?: string | null;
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

export interface JoinFriendsTableInput {
  code: string;
}
export interface JoinFriendsTableOutput {
  tableId: string;
}
/** Seats the caller at the friends table with this invite code. */
export function joinFriendsTable(input: JoinFriendsTableInput): Promise<JoinFriendsTableOutput> {
  return api.post<JoinFriendsTableOutput>(`/api/public/friends-join`, input);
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
    faces?: {
      look: {
        [k: string]: string | undefined;
      } | null;
      photo: string | null;
    }[];
  } | null;
  friends?: {
    code: string;
    host: boolean;
    seats: number;
    ruleset: string;
    ante: number;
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
      look?: {
        [k: string]: string | undefined;
      } | null;
      photo?: string | null;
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

export interface ListFriendsOutput {
  friends: {
    playerId: string;
    name: string;
    hue: number;
    look: {
      [k: string]: string | undefined;
    } | null;
    photo: string | null;
    status: "online" | "waiting" | "playing" | "away" | "offline" | "__unknown__";
    relation: "none" | "sent" | "received" | "friends" | "__unknown__";
  }[];
  received: {
    playerId: string;
    name: string;
    hue: number;
    look: {
      [k: string]: string | undefined;
    } | null;
    photo: string | null;
    status: "online" | "waiting" | "playing" | "away" | "offline" | "__unknown__";
    relation: "none" | "sent" | "received" | "friends" | "__unknown__";
  }[];
  sent: {
    playerId: string;
    name: string;
    hue: number;
    look: {
      [k: string]: string | undefined;
    } | null;
    photo: string | null;
    status: "online" | "waiting" | "playing" | "away" | "offline" | "__unknown__";
    relation: "none" | "sent" | "received" | "friends" | "__unknown__";
  }[];
}
/** The caller's friends with their online status, the requests waiting for the caller and the ones they sent. */
export function listFriends(): Promise<ListFriendsOutput> {
  return api.get<ListFriendsOutput>(`/api/public/social`).then((data) => _knownEnums(data, {"props":{"friends":{"items":{"props":{"status":{"enum":["online","waiting","playing","away","offline"]},"relation":{"enum":["none","sent","received","friends"]}}}},"received":{"items":{"props":{"status":{"enum":["online","waiting","playing","away","offline"]},"relation":{"enum":["none","sent","received","friends"]}}}},"sent":{"items":{"props":{"status":{"enum":["online","waiting","playing","away","offline"]},"relation":{"enum":["none","sent","received","friends"]}}}}}}) as ListFriendsOutput);
}

export interface MakeAvatarArtInput {
  image: string;
  style: string;
}
export interface MakeAvatarArtOutput {
  photoUrl: string;
  left: number;
  figureUrl?: string | null;
}
/** Repaints the caller's own photo as a game portrait and a full-length lobby character. A few a day. */
export function makeAvatarArt(input: MakeAvatarArtInput): Promise<MakeAvatarArtOutput> {
  return api.post<MakeAvatarArtOutput>(`/api/public/avatar-art`, input);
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
    faces?: {
      look: {
        [k: string]: string | undefined;
      } | null;
      photo: string | null;
    }[];
  } | null;
  friends?: {
    code: string;
    host: boolean;
    seats: number;
    ruleset: string;
    ante: number;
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
      look?: {
        [k: string]: string | undefined;
      } | null;
      photo?: string | null;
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

export interface RemoveAvatarPhotoOutput {
  removed: boolean;
}
export function removeAvatarPhoto(): Promise<RemoveAvatarPhotoOutput> {
  return api.delete<RemoveAvatarPhotoOutput>(`/api/public/avatar-photo`);
}

export interface RemoveFriendInput {
  playerId: string;
}
export interface RemoveFriendOutput {
  relation: "none" | "sent" | "received" | "friends" | "__unknown__";
}
/** Ends a friendship, or takes back a request the caller sent. */
export function removeFriend(input: RemoveFriendInput): Promise<RemoveFriendOutput> {
  return api.post<RemoveFriendOutput>(`/api/public/social-remove`, input).then((data) => _knownEnums(data, {"props":{"relation":{"enum":["none","sent","received","friends"]}}}) as RemoveFriendOutput);
}

export interface SearchPlayersInput {
  q: string;
}
export interface SearchPlayersOutput {
  players: {
    playerId: string;
    name: string;
    hue: number;
    look: {
      [k: string]: string | undefined;
    } | null;
    photo: string | null;
    status: "online" | "waiting" | "playing" | "away" | "offline" | "__unknown__";
    relation: "none" | "sent" | "received" | "friends" | "__unknown__";
  }[];
}
/** Finds players by Player ID, or by the start of their display name. */
export function searchPlayers(input: SearchPlayersInput): Promise<SearchPlayersOutput> {
  return api.get<SearchPlayersOutput>(`/api/public/social-search` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"players":{"items":{"props":{"status":{"enum":["online","waiting","playing","away","offline"]},"relation":{"enum":["none","sent","received","friends"]}}}}}}) as SearchPlayersOutput);
}

export interface SendFriendRequestInput {
  playerId: string;
}
export interface SendFriendRequestOutput {
  relation: "none" | "sent" | "received" | "friends" | "__unknown__";
}
/** Asks a player to be friends. Asking someone who already asked the caller makes them friends. */
export function sendFriendRequest(input: SendFriendRequestInput): Promise<SendFriendRequestOutput> {
  return api.post<SendFriendRequestOutput>(`/api/public/social-request`, input).then((data) => _knownEnums(data, {"props":{"relation":{"enum":["none","sent","received","friends"]}}}) as SendFriendRequestOutput);
}

export interface SetAvatarPhotoInput {
  image: string;
}
export interface SetAvatarPhotoOutput {
  photoUrl: string;
}
/** Makes a picture from the caller's phone their profile picture. */
export function setAvatarPhoto(input: SetAvatarPhotoInput): Promise<SetAvatarPhotoOutput> {
  return api.post<SetAvatarPhotoOutput>(`/api/public/avatar-photo`, input);
}

export interface StartFriendsTableInput {
  id: string;
}
export interface StartFriendsTableOutput {
  id: string;
  city: string;
  status: string;
  now: number;
  waiting: {
    players: string[];
    startsAt: number | null;
    since: number;
    faces?: {
      look: {
        [k: string]: string | undefined;
      } | null;
      photo: string | null;
    }[];
  } | null;
  friends?: {
    code: string;
    host: boolean;
    seats: number;
    ruleset: string;
    ante: number;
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
      look?: {
        [k: string]: string | undefined;
      } | null;
      photo?: string | null;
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
/** The host of a friends table deals everyone seated into the match. */
export function startFriendsTable(input: StartFriendsTableInput): Promise<StartFriendsTableOutput> {
  return api.post<StartFriendsTableOutput>(`/api/public/table-start`, input);
}

export interface UpdateMeInput {
  name?: string;
  avatar?: number;
  look?: {
    [k: string]: string | undefined;
  };
}
export interface UpdateMeOutput {
  name: string;
  avatar: number;
}
export function updateMe(input: UpdateMeInput = {}): Promise<UpdateMeOutput> {
  return api.patch<UpdateMeOutput>(`/api/public/me`, input);
}

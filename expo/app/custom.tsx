import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { SegmentedControl, Stepper } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, createFriendsTable, getMe, joinFriendsTable } from "@/lib/api.gen";
import { cleanCode, CODE_LENGTH, FRIEND_ANTES, FRIEND_SEATS, friendsConfig } from "@/lib/game/cities";
import type { Ruleset } from "@/lib/game/rules";
import { impact, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { isBackendAvailable } from "@/lib/lovable-api";
import { sound } from "@/lib/sound";
import { update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { font, space, useThemeColors } from "@/lib/theme";

/** A table for friends: one player opens it and picks the rules, the others sit down with its code. */
export default function Friends() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const s = useStore();
  const { session, loading } = useSession();
  const backend = isBackendAvailable();
  const [coins, setCoins] = useState<number | null>(null);
  const [seated, setSeated] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"open" | "join" | null>(null);
  const signedIn = !!session;

  const cfg = friendsConfig({ ruleset: s.ruleset, ante: s.customAnte, seats: s.seats });

  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const load = useCallback(() => {
    if (!signedIn || !backend) return;
    getMe()
      .then((me) => (setCoins(me.coins), setSeated(me.tableId), setState("ready")))
      .catch(() => setState("failed"));
  }, [signedIn, backend]);
  useFocusEffect(load);

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const go = (tableId: string) => {
    impact();
    sound.tap();
    router.push({ pathname: "/online", params: { id: tableId } });
  };
  const fail = (e: unknown, fallback: string) => {
    toast.show({ message: e instanceof ApiError && (e.status === 409 || e.status === 404) ? e.message : fallback });
    // The refusal may be about a seat taken on another phone: read the account again.
    load();
  };

  const open = async () => {
    if (busy) return;
    setBusy("open");
    try {
      go((await createFriendsTable(cfg)).tableId);
    } catch (e) {
      fail(e, "The table could not be opened. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const join = async () => {
    if (busy || code.length < CODE_LENGTH) return;
    setBusy("join");
    try {
      go((await joinFriendsTable({ code })).tableId);
    } catch (e) {
      fail(e, "That table could not be reached. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const short = coins !== null && coins < cfg.ante;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "Custom Room", headerBackTitle: "Select Mode" }} />
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <View className="mt-inset flex-row items-center justify-between">
          <Text className="text-[17px] text-muted-foreground">Your online coins</Text>
          {coins !== null ? <Coins amount={coins} size={22} kind="real" /> : <Text className="text-[15px] text-muted-foreground">{backend ? "–" : "Not reachable"}</Text>}
        </View>

        {!backend || state === "failed" ? (
          <View className="mt-group gap-item">
            <Text className="text-[17px]">Friends tables could not be reached.</Text>
            <Pressable accessibilityRole="button" onPress={() => (setState("loading"), load())} className="min-h-[52px] items-center justify-center rounded-control bg-secondary active:opacity-80">
              <Text className="text-[17px] font-semibold">Try again</Text>
            </Pressable>
          </View>
        ) : state === "loading" ? (
          <View className="mt-group gap-inset">
            <View className="h-[190px] rounded-card bg-muted" />
            <View className="h-[320px] rounded-card bg-muted" />
          </View>
        ) : seated ? (
          <View className="mt-group gap-item rounded-card bg-card p-inset">
            <Text className="text-[17px]">You are already seated at a table.</Text>
            <Pressable accessibilityRole="button" onPress={() => go(seated)} className="min-h-[52px] items-center justify-center rounded-control bg-primary active:opacity-80">
              <RNText style={{ fontFamily: font.display, fontSize: 21, letterSpacing: 1 }} className="text-primary-foreground">
                BACK TO YOUR TABLE
              </RNText>
            </Pressable>
          </View>
        ) : (
          <>
            <View className="mt-group gap-item rounded-card bg-card p-inset">
              <RNText style={{ fontFamily: font.display, fontSize: 26, lineHeight: 30 }} className="text-foreground">
                JOIN A FRIEND
              </RNText>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(cleanCode(t))}
                onSubmitEditing={join}
                placeholder="CODE"
                placeholderTextColor={c.mutedForeground}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="go"
                maxLength={CODE_LENGTH}
                accessibilityLabel="Invite code"
                style={{ fontFamily: font.display, fontSize: 32, letterSpacing: 8, textAlign: "center" }}
                className="min-h-[60px] rounded-control bg-secondary px-inset text-foreground"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: code.length < CODE_LENGTH || busy !== null }}
                disabled={code.length < CODE_LENGTH || busy !== null}
                onPress={join}
                className={`min-h-[52px] items-center justify-center rounded-control bg-primary active:opacity-80 ${code.length < CODE_LENGTH || busy ? "opacity-40" : ""}`}
              >
                <RNText style={{ fontFamily: font.display, fontSize: 21, letterSpacing: 1 }} className="text-primary-foreground">
                  {busy === "join" ? "JOINING" : "JOIN TABLE"}
                </RNText>
              </Pressable>
            </View>

            <View className="mt-inset gap-item rounded-card bg-card p-inset">
              <RNText style={{ fontFamily: font.display, fontSize: 26, lineHeight: 30 }} className="text-foreground">
                OPEN YOUR OWN TABLE
              </RNText>
              <Text className="text-[13px] text-muted-foreground">Rules</Text>
              <SegmentedControl<Ruleset>
                options={[
                  { label: "All conditions", value: "all" },
                  { label: "Classic", value: "classic" },
                ]}
                value={cfg.ruleset}
                onChange={(ruleset) => (tick(), update({ ruleset }))}
              />
              <Text className="text-[13px] text-muted-foreground">
                {cfg.ruleset === "all" ? "Specials, risk bets, squeezes and a showdown." : "Plain bets, and the last of the pot is shared."}
              </Text>
              <Text className="mt-stack text-[13px] text-muted-foreground">Ante each player puts in</Text>
              <SegmentedControl<string>
                options={FRIEND_ANTES.map((a) => ({ label: String(a), value: String(a) }))}
                value={String(cfg.ante)}
                onChange={(a) => (tick(), update({ customAnte: Number(a) }))}
              />
              <Text className="text-[13px] text-muted-foreground">Pot cap {(cfg.ante * 40).toLocaleString()}</Text>
              <Stepper
                label="Seats"
                detail={`You and up to ${cfg.seats - 1} ${cfg.seats === 2 ? "friend" : "friends"}`}
                value={cfg.seats}
                min={FRIEND_SEATS.min}
                max={FRIEND_SEATS.max}
                onChange={(seats) => update({ seats })}
              />
              {short ? <Text className="text-[15px] text-destructive">You need {cfg.ante} online coins to open this table.</Text> : undefined}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: short || busy !== null }}
                disabled={short || busy !== null}
                onPress={open}
                className={`min-h-[52px] items-center justify-center rounded-control border border-foreground/60 bg-primary active:opacity-80 ${short || busy ? "opacity-40" : ""}`}
              >
                <RNText style={{ fontFamily: font.display, fontSize: 21, letterSpacing: 1 }} className="text-primary-foreground">
                  {busy === "open" ? "OPENING" : "OPEN TABLE AND GET A CODE"}
                </RNText>
              </Pressable>
            </View>
            <Text className="mt-inset text-[13px] text-muted-foreground">
              Friends tables play for online coins. Nothing is taken until the host deals the cards, so a table nobody joins costs nothing.
            </Text>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

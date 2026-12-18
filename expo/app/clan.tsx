import { Redirect, Stack, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { DropdownSelect } from "@/components/ui/DropdownSelect";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  type ClanItem,
  type ClanMemberItem,
  createClan,
  fetchMyClan,
  joinClan,
  leaveClan,
  listClans,
} from "@/lib/community";
import { impact, success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { COUNTRIES, countryLabel, languageLabel, LANGUAGES } from "@/lib/preferences";
import { sound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** PUBG-style Clan hub: join an existing clan, view your Clan hall & roster, or create your own clan. */
export default function ClanScreen() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();
  const s = useStore();
  const { session, loading } = useSession();

  const [tab, setTab] = useState<"browse" | "my" | "create">("browse");
  const [clans, setClans] = useState<ClanItem[]>([]);
  const [myClan, setMyClan] = useState<{ clan: ClanItem; role: string; members: ClanMemberItem[] } | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  // Create Clan form state
  const [tag, setTag] = useState("");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [country, setCountry] = useState(s.country || "IN");
  const [language, setLanguage] = useState(s.language || "en");

  const loadAll = useCallback(async () => {
    if (!session) return;
    try {
      const [mine, all] = await Promise.all([fetchMyClan(), listClans(search)]);
      setMyClan(mine);
      setClans(all);
      if (mine && tab === "browse" && search === "") {
        // Keep current tab user chose, don't force switch repeatedly.
      }
    } catch {
      // Errors surface silently as empty lists when offline.
    }
  }, [search, session, tab]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll]),
  );

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const displayName = s.profile.name || "Player";

  const onJoin = async (clan: ClanItem) => {
    if (busy) return;
    setBusy(true);
    impact();
    try {
      await joinClan(clan.id, displayName);
      success();
      sound.win();
      toast.show({ message: `Joined clan [${clan.tag}] ${clan.name}!` });
      await loadAll();
      setTab("my");
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : "Could not join clan." });
    } finally {
      setBusy(false);
    }
  };

  const onLeave = async () => {
    if (busy) return;
    setBusy(true);
    impact();
    try {
      await leaveClan();
      toast.show({ message: "You left the clan." });
      setMyClan(null);
      await loadAll();
      setTab("browse");
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : "Could not leave clan." });
    } finally {
      setBusy(false);
    }
  };

  const onCreate = async () => {
    if (busy) return;
    setBusy(true);
    impact();
    try {
      const created = await createClan({ tag, name, description: desc, country, language }, displayName);
      success();
      sound.jackpot();
      toast.show({ message: `Clan [${created.tag}] ${created.name} created!` });
      setTag("");
      setName("");
      setDesc("");
      await loadAll();
      setTab("my");
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : "Could not create clan." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "Clans", headerBackTitle: "Lobby" }} />

      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          { paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingTop: space.stack, paddingBottom: insets.bottom + space.group, gap: space.item },
        ]}
      >
        {/* Active Clan Banner */}
        {myClan ? (
          <View style={{ borderColor: c.goldDeep }} className="flex-row items-center justify-between rounded-card border bg-card/95 p-item">
            <View className="flex-1">
              <RNText style={{ fontFamily: font.displayBold, fontSize: 22 }} className="text-primary">
                [{myClan.clan.tag}] {myClan.clan.name}
              </RNText>
              <Text className="text-[13px] text-muted-foreground">
                {countryLabel(myClan.clan.country)} · {languageLabel(myClan.clan.language)} · {myClan.members.length} members
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTab("my")}
              className="rounded-control bg-primary px-item py-stack active:opacity-80"
            >
              <Text className="text-[13px] font-semibold text-primary-foreground">Clan Hall</Text>
            </Pressable>
          </View>
        ) : undefined}

        {/* Tabs: Browse / My Clan / Create Clan */}
        <View className="flex-row gap-inline rounded-control bg-secondary/90 p-[3px]">
          {(
            [
              ["browse", "Join Clan"],
              ["my", myClan ? `My Clan [${myClan.clan.tag}]` : "My Clan"],
              ["create", "Create Clan"],
            ] as const
          ).map(([id, label]) => {
            const active = tab === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => (tick(), setTab(id))}
                className={cn("min-h-[42px] flex-1 items-center justify-center rounded-control", active ? "bg-primary" : "bg-transparent")}
              >
                <RNText style={{ fontFamily: font.displayBold, fontSize: 14 }} className={active ? "text-primary-foreground" : "text-foreground"}>
                  {label}
                </RNText>
              </Pressable>
            );
          })}
        </View>

        {tab === "browse" ? (
          <View className="gap-stack">
            <View className="min-h-[46px] flex-row items-center gap-stack rounded-control border border-border/70 bg-secondary/95 px-item">
              <SymbolView {...symbolProps("magnifyingglass")} size={18} tintColor={c.mutedForeground} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search clans by name or tag"
                placeholderTextColor={c.mutedForeground}
                autoCapitalize="none"
                className="min-h-[44px] flex-1 text-[15px] text-foreground"
              />
            </View>
            {clans.map((clan) => {
              const joined = myClan?.clan.id === clan.id;
              return (
                <View key={clan.id} style={{ borderColor: joined ? c.primary : c.border }} className="gap-inline rounded-card border bg-card/95 p-item">
                  <View className="flex-row items-center justify-between gap-stack">
                    <View className="flex-1">
                      <RNText style={{ fontFamily: font.displayBold, fontSize: 20 }} className="text-foreground">
                        [{clan.tag}] {clan.name}
                      </RNText>
                      <Text className="text-[12px] text-primary">
                        {countryLabel(clan.country)} · {languageLabel(clan.language)} · {clan.memberCount} member{clan.memberCount === 1 ? "" : "s"}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy || joined}
                      onPress={() => onJoin(clan)}
                      className={cn(
                        "min-h-[40px] items-center justify-center rounded-control px-item active:opacity-80",
                        joined ? "bg-chip/30" : "bg-primary",
                      )}
                    >
                      <Text className={cn("text-[14px] font-semibold", joined ? "text-primary" : "text-primary-foreground")}>
                        {joined ? "Joined ✓" : "Join"}
                      </Text>
                    </Pressable>
                  </View>
                  {clan.description ? <Text className="text-[13px] text-muted-foreground">{clan.description}</Text> : undefined}
                </View>
              );
            })}
          </View>
        ) : undefined}

        {tab === "my" ? (
          myClan ? (
            <View className="gap-item rounded-card border border-border/70 bg-card/95 p-inset">
              <View className="flex-row items-center justify-between">
                <View>
                  <RNText style={{ fontFamily: font.display, fontSize: 28 }} className="text-primary">
                    [{myClan.clan.tag}] {myClan.clan.name}
                  </RNText>
                  <Text className="text-[13px] text-muted-foreground">
                    {countryLabel(myClan.clan.country)} · {languageLabel(myClan.clan.language)} · Your role: {myClan.role.toUpperCase()}
                  </Text>
                </View>
              </View>
              {myClan.clan.description ? <Text className="text-[14px] text-foreground">{myClan.clan.description}</Text> : undefined}
              <Text className="mt-inline text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                Members ({myClan.members.length})
              </Text>
              {myClan.members.map((m) => (
                <View key={m.userId} className="flex-row items-center justify-between border-t-hairline border-border py-stack">
                  <Text className="text-[15px] font-semibold">{m.displayName}</Text>
                  <Text className="text-[12px] uppercase text-primary">{m.role}</Text>
                </View>
              ))}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={onLeave}
                className="mt-stack min-h-[46px] items-center justify-center rounded-control bg-destructive/20 active:opacity-75"
              >
                <Text className="text-[15px] font-semibold text-destructive">Leave Clan</Text>
              </Pressable>
            </View>
          ) : (
            <View className="items-center gap-stack rounded-card border border-border/70 bg-card/95 p-inset">
              <Text className="text-center text-[15px] text-muted-foreground">You are not in a Clan yet. Join one or start your own!</Text>
              <Pressable onPress={() => setTab("browse")} className="min-h-[44px] items-center justify-center rounded-control bg-primary px-inset">
                <Text className="text-[15px] font-semibold text-primary-foreground">Browse Clans</Text>
              </Pressable>
            </View>
          )
        ) : undefined}

        {tab === "create" ? (
          <View className="gap-item rounded-card border border-border/70 bg-card/95 p-inset">
            <Text className="text-[15px] font-semibold">Create a New Clan</Text>
            <View className="flex-row gap-stack">
              <TextInput
                value={tag}
                onChangeText={(t) => setTag(t.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6))}
                placeholder="Tag (e.g. V40)"
                placeholderTextColor={c.mutedForeground}
                maxLength={6}
                className="min-h-[46px] w-[120px] rounded-control bg-secondary px-item text-[15px] text-foreground"
              />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Clan Name (3-24 chars)"
                placeholderTextColor={c.mutedForeground}
                maxLength={24}
                className="min-h-[46px] flex-1 rounded-control bg-secondary px-item text-[15px] text-foreground"
              />
            </View>
            <TextInput
              value={desc}
              onChangeText={setDesc}
              placeholder="Short motto or recruitment note"
              placeholderTextColor={c.mutedForeground}
              maxLength={160}
              className="min-h-[46px] rounded-control bg-secondary px-item text-[15px] text-foreground"
            />
            <View className="flex-row gap-stack">
              <View className="flex-1">
                <DropdownSelect
                  label="Country / Region"
                  value={country}
                  options={COUNTRIES.map((r) => ({ value: r.code, label: r.label, sublabel: r.code }))}
                  onChange={setCountry}
                />
              </View>
              <View className="flex-1">
                <DropdownSelect
                  label="Clan Language"
                  value={language}
                  options={LANGUAGES.map((l) => ({ value: l.code, label: l.label, sublabel: l.native }))}
                  onChange={setLanguage}
                />
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={onCreate}
              className={cn("min-h-[50px] items-center justify-center rounded-control bg-primary active:opacity-80", busy && "opacity-50")}
            >
              <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary-foreground">
                CREATE CLAN
              </RNText>
            </Pressable>
          </View>
        ) : undefined}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Coins } from "@/components/game/Coins";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getMe, joinCity, listCities, type GetMeOutput } from "@/lib/api.gen";
import { CITIES, seatCost } from "@/lib/game/cities";
import { impact } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { isBackendAvailable } from "@/lib/lovable-api";
import { useSession } from "@/lib/supabase-auth";
import { font, space } from "@/lib/theme";

/** City tables: real players only. */
export default function Cities() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { session, loading } = useSession();
  const [me, setMe] = useState<GetMeOutput | null>(null);
  const [seated, setSeated] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);
  const signedIn = !!session;
  const backend = isBackendAvailable();

  const load = useCallback(async () => {
    if (!signedIn || !backend) return;
    try {
      const [mine, list] = await Promise.all([getMe(), listCities()]);
      setMe(mine);
      setSeated(Object.fromEntries(list.cities.map((city) => [city.id, city.players])));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [signedIn, backend]);

  // Coins and seats change at the tables, so read them again whenever this screen comes back.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const sit = async (cityId: string) => {
    if (joining) return;
    setJoining(cityId);
    try {
      const { tableId } = await joinCity({ city: cityId });
      impact();
      router.push({ pathname: "/online", params: { id: tableId } });
    } catch (e) {
      toast.show({
        message: e instanceof ApiError && e.status === 409 ? "You do not have enough online coins for a seat there." : "Could not reach the tables. Try again.",
      });
    } finally {
      setJoining(null);
    }
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "City tables", headerBackTitle: "Lobby" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <View className="mt-inset flex-row items-center justify-between">
          <Text className="text-[17px] text-muted-foreground">Your online coins</Text>
          {me ? <Coins amount={me.coins} size={22} /> : <View className="h-[22px] w-[72px] rounded-control bg-muted" />}
        </View>
        <Text className="mt-stack text-[15px] text-muted-foreground">
          {!backend
            ? "City tables are not available here."
            : failed
              ? "The city tables could not be reached."
              : me?.tableId
                ? "You have a seat waiting for you."
                : "Real players only. A match starts when two are seated."}
        </Text>
        {backend && failed ? (
          <Pressable accessibilityRole="button" onPress={load} className="min-h-[44px] justify-center active:opacity-60">
            <Text className="text-[15px] font-semibold text-primary">Try again</Text>
          </Pressable>
        ) : undefined}
        {me?.tableId ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/online", params: { id: me.tableId ?? "" } })}
            className="mt-item min-h-[56px] items-center justify-center rounded-control bg-primary active:opacity-80"
          >
            <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary-foreground">
              BACK TO YOUR TABLE
            </RNText>
          </Pressable>
        ) : undefined}

        <View className="mt-group gap-item">
          {CITIES.map((city) => {
            const short = !!me && me.coins < seatCost(city);
            const count = seated[city.id] ?? 0;
            return (
              <Pressable
                key={city.id}
                accessibilityRole="button"
                accessibilityLabel={`${city.name}, ${city.kind}, ante ${city.ante}`}
                accessibilityState={{ disabled: !backend || short, busy: joining === city.id }}
                disabled={!backend || short || joining !== null}
                onPress={() => sit(city.id)}
                className={`flex-row items-center gap-item rounded-card bg-card p-inset active:opacity-80 ${!backend || short ? "opacity-50" : ""}`}
              >
                <View className="flex-1">
                  <RNText style={{ fontFamily: font.display, fontSize: 28, lineHeight: 34 }} className="text-foreground">
                    {city.name.toUpperCase()}
                  </RNText>
                  <Text className="text-[15px] text-muted-foreground">
                    {city.kind}, pot cap {city.potCap.toLocaleString()}
                  </Text>
                  <Text className={`mt-stack text-[13px] ${count > 0 ? "text-primary" : "text-muted-foreground"}`}>
                    {joining === city.id
                      ? "Taking a seat"
                      : short
                        ? `Needs ${seatCost(city)} coins`
                        : count === 0
                          ? "Nobody seated yet"
                          : count === 1
                            ? "1 player seated"
                            : `${count} players seated`}
                  </Text>
                </View>
                <Text className="text-[17px] font-semibold">Ante {city.ante}</Text>
              </Pressable>
            );
          })}
          <View className="rounded-card bg-card p-inset opacity-50">
            <RNText style={{ fontFamily: font.display, fontSize: 28, lineHeight: 34 }} className="text-foreground">
              CHENNAI
            </RNText>
            <Text className="text-[15px] text-muted-foreground">Friends, by invite. Host sets the ante, 2 to 10 seats</Text>
            <Text className="mt-stack text-[13px] text-muted-foreground">Not open yet</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

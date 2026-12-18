import { Stack, useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const SECTIONS: { title: string; note?: string; rows: [string, string][] }[] = [
  {
    title: "Your bet",
    note: "You hold two tiles. Bet 4 coins or more, up to the pot, that the drawn number lands strictly between them. Wins are paid from the pot.",
    rows: [
      ["Both tiles even or both odd, draw matches them and is prime", "Stake + 100%"],
      ["Both even or both odd, draw matches them", "Stake + 75%"],
      ["Both even or both odd, draw is the other kind", "Stake + 50%"],
      ["One even and one odd, draw is prime", "Stake + 75%"],
      ["One even and one odd, any other draw", "Stake + 50%"],
      ["Draw lands outside", "25% back, rest to the pot"],
    ],
  },
  {
    title: "Specials",
    note: "All conditions tables only. Any winning bet that hits one takes the whole pot once, plus a house bonus for each special. The match ends there.",
    rows: [
      ["Perfect Centre: the exact middle", "Pot + 1× ante"],
      ["Both tiles prime and a prime draw", "Pot + 2× ante"],
      ["Lucky 7: the draw is 7", "Pot + 2× ante"],
      ["Comeback King: a win after 5 losses in a row", "Pot + 2× ante"],
      ["Crazy 2 or Crazy 39", "Pot + 10× ante"],
    ],
  },
  {
    title: "Tight hands",
    note: "All conditions tables only, paid by the house.",
    rows: [
      ["Squeeze, one number fits: stake 10% to 100% of the pot", "2× to 11×, nothing back"],
      ["Risk, 2 numbers fit", "7×, half back on a miss"],
      ["Risk, 3 numbers fit", "5×, half back"],
      ["Risk, 4 numbers fit", "4×, half back"],
      ["Risk, 5 numbers fit", "3×, half back"],
    ],
  },
  {
    title: "Showdown",
    note: "After round 5, or as soon as the pot drops under 10. You peek at one of two close tiles, then either name where your lowest pair total will fall or pass and swap in your reserve tile.",
    rows: [
      ["Lowest total 3 to 5", "Your share × 4"],
      ["Lowest total 6 to 10", "Your share × 2"],
      ["Lowest total 11 to 15", "Your share × 1.5"],
      ["Lowest total 16 to 19", "Your share"],
      ["Pass: only plays if nobody above wins. Draw between your other two tiles", "Equal share"],
    ],
  },
];

export default function Rules() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View className="flex-1 bg-background">
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "Payouts" }} />
      <ScrollView
        className="flex-1 bg-background/90"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/ask")}
          className="mt-inset min-h-[60px] justify-center rounded-card border border-border bg-card/95 px-inset py-item active:opacity-80"
        >
          <Text className="text-[17px] font-semibold text-primary">Ask about the rules</Text>
          <Text className="text-[15px] text-muted-foreground">Get any rule explained with an example</Text>
        </Pressable>
        {SECTIONS.map((section) => (
          <View key={section.title} className="mt-group rounded-card border border-border/70 bg-card/95 p-inset">
            <Text className="text-[22px] font-bold">{section.title}</Text>
            {section.note ? <Text className="mt-stack text-[15px] text-muted-foreground">{section.note}</Text> : undefined}
            <View className="mt-item">
              {section.rows.map(([what, pays], i) => (
                <View key={what} className={`min-h-[52px] flex-row items-center gap-item py-stack ${i > 0 ? "border-t-hairline border-border" : ""}`}>
                  <Text className="flex-1 text-[15px]">{what}</Text>
                  <Text className="w-[128px] text-right text-[15px] font-semibold text-primary">{pays}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
        <Text className="mt-group text-[13px] text-muted-foreground">
          Coins are for play only. They cannot be bought back, cashed out or exchanged for anything.
        </Text>
      </ScrollView>
    </View>
  );
}

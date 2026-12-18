import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/utils";

const NUMBERS = Array.from({ length: 40 }, (_, i) => i + 1);

type RailProps = { low?: number; high?: number; drawn?: number };

/** The 1–40 rail: the gap between the two tiles is lit, and the drawn number lands on it. */
export function Rail({ low, high, drawn }: RailProps) {
  const known = low !== undefined && high !== undefined;
  return (
    <View
      accessible
      accessibilityLabel={
        known ? `Numbers ${low + 1} to ${high - 1} fit between your tiles${drawn ? `. ${drawn} was drawn` : ""}` : "Number rail"
      }
    >
      <View className="h-[36px] flex-row items-end">
        {NUMBERS.map((n) => {
          const edge = known && (n === low || n === high);
          const inside = known && n > low && n < high;
          const hit = n === drawn;
          return (
            <View key={n} className="flex-1 items-center justify-end">
              {hit ? <View className={cn("mb-inline h-[8px] w-[8px] rounded-full", inside ? "bg-primary" : "bg-destructive")} /> : undefined}
              <View
                style={{ height: edge ? 22 : inside ? 14 : 7, width: edge ? 4 : 3, borderRadius: 2 }}
                className={edge ? "bg-foreground" : inside ? "bg-primary" : "bg-foreground/25"}
              />
            </View>
          );
        })}
      </View>
      <View className="mt-inline flex-row justify-between">
        <Text className="text-[13px] text-muted-foreground">1</Text>
        <Text className="text-[13px] text-muted-foreground">40</Text>
      </View>
    </View>
  );
}

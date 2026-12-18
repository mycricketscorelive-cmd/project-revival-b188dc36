import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text as RNText, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { font, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

export interface DropdownOption {
  value: string;
  label: string;
  sublabel?: string;
}

/**
 * Cross-platform dropdown selector (Web, iOS, Android) matching the casino emerald & gold palette.
 */
export function DropdownSelect({
  label,
  value,
  options,
  onChange,
  accessibilityLabel,
}: {
  label: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  accessibilityLabel?: string;
}) {
  const c = useThemeColors();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value) ?? options[0];

  return (
    <View className="gap-[4px]">
      <Text className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? `${label}: ${selected?.label ?? value}`}
        onPress={() => {
          tick();
          setOpen(true);
        }}
        style={{ borderColor: c.goldDeep }}
        className="min-h-[46px] flex-row items-center justify-between rounded-control border bg-secondary/95 px-item active:opacity-80"
      >
        <View className="flex-1 flex-row items-center gap-stack">
          <Text numberOfLines={1} className="text-[15px] font-semibold text-foreground">
            {selected?.label ?? value}
          </Text>
          {selected?.sublabel ? (
            <Text numberOfLines={1} className="text-[13px] text-muted-foreground">
              {selected.sublabel}
            </Text>
          ) : undefined}
        </View>
        <SymbolView {...symbolProps("chevron.down")} size={16} tintColor={c.primary} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          className="flex-1 items-center justify-center bg-black/75 px-margin"
        >
          <Pressable
            onPress={() => {}}
            style={{ borderColor: c.goldDeep, maxHeight: "72%" }}
            className="w-full max-w-[380px] overflow-hidden rounded-card border bg-card p-item"
          >
            <View className="mb-stack flex-row items-center justify-between border-b-hairline border-border pb-stack">
              <RNText style={{ fontFamily: font.displayBold, fontSize: 18, letterSpacing: 0.8 }} className="text-primary">
                {label.toUpperCase()}
              </RNText>
              <Pressable accessibilityRole="button" accessibilityLabel="Close dropdown" onPress={() => setOpen(false)} className="p-inline">
                <SymbolView {...symbolProps("xmark")} size={18} tintColor={c.foreground} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {options.map((opt) => {
                const active = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      tick();
                      setOpen(false);
                      onChange(opt.value);
                    }}
                    style={{ borderColor: active ? c.primary : "transparent" }}
                    className={cn(
                      "min-h-[44px] flex-row items-center justify-between rounded-control border px-item py-stack active:opacity-80",
                      active ? "bg-primary/20" : "bg-secondary/75",
                    )}
                  >
                    <View className="flex-1">
                      <Text className={cn("text-[15px] font-semibold", active ? "text-primary" : "text-foreground")}>
                        {opt.label}
                      </Text>
                      {opt.sublabel ? <Text className="text-[12px] text-muted-foreground">{opt.sublabel}</Text> : undefined}
                    </View>
                    {active ? <SymbolView {...symbolProps("checkmark")} size={16} tintColor={c.primary} /> : undefined}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

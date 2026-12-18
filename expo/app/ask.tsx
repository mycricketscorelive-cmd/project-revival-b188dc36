import { Stack, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { DropdownSelect } from "@/components/ui/DropdownSelect";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { askVaultAi } from "@/lib/game-ai";
import { readable } from "@/lib/layout";
import { LANGUAGES } from "@/lib/preferences";
import { update, useStore } from "@/lib/store";
import { space } from "@/lib/theme";

interface Turn {
  id: number;
  role: "user" | "assistant";
  text: string;
}

const STARTERS = [
  "How much do I win with tiles 8 and 20?",
  "What happens when I lose a bet?",
  "How does the Showdown work?",
  "What is a Squeeze?",
  "Which draws take the whole pot?",
];

const MAX_QUESTION = 500;
// The helper reads the last few turns, so a follow-up such as "and if I lose?" makes sense.
const HISTORY_TURNS = 8;

export default function Ask() {
  const insets = useSafeAreaInsets();
  const s = useStore();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [offlineOnly, setOfflineOnly] = useState(true);
  // The question that failed, kept so Retry can send it again.
  const [failed, setFailed] = useState<{ question: string; message: string } | null>(null);
  const list = useRef<FlatList<Turn>>(null);
  const nextId = useRef(1);

  const send = async (question: string, earlier: Turn[]) => {
    setFailed(null);
    setWaiting(true);
    try {
      const answer = await askVaultAi(
        question,
        earlier.slice(-HISTORY_TURNS).map(({ role, text }) => ({ role, text })),
        s.language,
        offlineOnly ? "offline" : "auto",
      );
      setTurns((now) => [...now, { id: nextId.current++, role: "assistant", text: answer }]);
    } catch {
      setFailed({
        question,
        message: "The Vault 40 AI helper could not respond right now. Try again.",
      });
    } finally {
      setWaiting(false);
    }
  };

  const ask = (text: string) => {
    const question = text.trim().slice(0, MAX_QUESTION);
    if (!question || waiting) return;
    // A question that failed stays on screen once: asking something new replaces the retry.
    const earlier = turns;
    setTurns([...earlier, { id: nextId.current++, role: "user", text: question }]);
    setDraft("");
    send(question, earlier);
  };

  const retry = () => {
    if (!failed || waiting) return;
    // The failed question is already the last turn on screen; send it with the turns before it.
    send(failed.question, turns.slice(0, -1));
  };

  const header = (
    <View className="gap-stack pt-inset">
      <Text className="text-[15px] text-muted-foreground">
        Ask anything about Vault 40 in any language. This AI discusses Vault 40 rules, odds, tables, clans, and strategy only.
      </Text>
      <DropdownSelect
        label="AI Response Language"
        value={s.language}
        options={LANGUAGES.map((l) => ({ value: l.code, label: l.label, sublabel: l.native }))}
        onChange={(code) => update({ language: code })}
      />
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: offlineOnly }}
        onPress={() => setOfflineOnly((prev) => !prev)}
        className="flex-row items-center justify-between rounded-control border border-border/70 bg-card/95 px-item py-stack active:opacity-80"
      >
        <Text className="text-[13px] font-semibold text-foreground">
          AI Mode: {offlineOnly ? "On-Device Offline AI (Zero Network)" : "Auto (Offline + Online LLM)"}
        </Text>
        <Text className="text-[12px] font-semibold text-primary">{offlineOnly ? "OFFLINE" : "AUTO"}</Text>
      </Pressable>
    </View>
  );

  const canAsk = true;

  const footer = (
    <View>
      {waiting ? (
        <View accessibilityLabel="Working out the answer" className="mt-item max-w-[85%] gap-stack self-start rounded-control bg-card p-inset">
          <View className="h-[14px] w-[220px] rounded-control bg-muted" />
          <View className="h-[14px] w-[180px] rounded-control bg-muted" />
          <View className="h-[14px] w-[120px] rounded-control bg-muted" />
        </View>
      ) : undefined}
      {failed ? (
        <View className="mt-item gap-stack">
          <Text className="text-[15px] text-destructive">{failed.message}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            className="min-h-[44px] items-center justify-center self-start rounded-control bg-secondary px-inset active:opacity-80"
          >
            <Text className="text-[15px] font-semibold">Retry</Text>
          </Pressable>
        </View>
      ) : undefined}
      {canAsk && turns.length === 0 ? (
        <View className="mt-group">
          <Text className="text-[13px] text-muted-foreground">Try one of these</Text>
          <View className="mt-stack">
            {STARTERS.map((starter, i) => (
              <Pressable
                key={starter}
                accessibilityRole="button"
                onPress={() => ask(starter)}
                className={`min-h-[52px] justify-center active:opacity-60 ${i > 0 ? "border-t-hairline border-border" : ""}`}
              >
                <Text className="text-[17px] text-primary">{starter}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : undefined}
    </View>
  );

  const sendable = draft.trim().length > 0 && !waiting;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      className="bg-background"
    >
      <LobbyBackdrop dim />
      <Stack.Screen options={{ headerShown: true, title: "Ask about the rules" }} />
      <FlatList
        ref={list}
        className="flex-1 bg-background/95"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={turns}
        keyExtractor={(turn) => String(turn.id)}
        onContentSizeChange={() => (turns.length > 0 ? list.current?.scrollToEnd({ animated: true }) : undefined)}
        contentContainerStyle={[readable, { paddingHorizontal: space.margin, paddingBottom: space.group }]}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        renderItem={({ item }) =>
          item.role === "user" ? (
            <View className="mt-item max-w-[85%] self-end rounded-control bg-secondary/95 px-inset py-item">
              <Text className="text-[17px]">{item.text}</Text>
            </View>
          ) : (
            <View className="mt-item max-w-[92%] self-start rounded-control border border-border/70 bg-card/95 p-inset">
              <Text selectable className="text-[17px] leading-[24px]">
                {item.text}
              </Text>
            </View>
          )
        }
      />
      {canAsk ? (
        <View
          className="flex-row items-end gap-stack border-t border-border/70 bg-background/95"
          style={{ paddingHorizontal: space.margin, paddingTop: space.stack, paddingBottom: insets.bottom + space.stack }}
        >
          <Input
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask about a rule"
            accessibilityLabel="Your question"
            maxLength={MAX_QUESTION}
            multiline
            returnKeyType="send"
            submitBehavior="submit"
            onSubmitEditing={() => ask(draft)}
            className="max-h-[120px] min-h-[48px] flex-1 text-[17px]"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send question"
            accessibilityState={{ disabled: !sendable }}
            disabled={!sendable}
            onPress={() => ask(draft)}
            className={`min-h-[48px] min-w-[72px] items-center justify-center rounded-control bg-primary px-inset active:opacity-80 ${sendable ? "" : "opacity-50"}`}
          >
            <Text className="text-[17px] font-semibold text-primary-foreground">Ask</Text>
          </Pressable>
        </View>
      ) : undefined}
    </KeyboardAvoidingView>
  );
}

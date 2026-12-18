import { Stack, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { ApiError, askRules } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { isBackendAvailable } from "@/lib/lovable-api";
import { useSession } from "@/lib/supabase-auth";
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
  const router = useRouter();
  const { session, loading } = useSession();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  // The question that failed, kept so Retry can send it again.
  const [failed, setFailed] = useState<{ question: string; message: string } | null>(null);
  const list = useRef<FlatList<Turn>>(null);
  const nextId = useRef(1);

  const backend = isBackendAvailable();
  const signedIn = !!session;

  const send = async (question: string, earlier: Turn[]) => {
    setFailed(null);
    setWaiting(true);
    try {
      const { answer } = await askRules({
        question,
        history: earlier.slice(-HISTORY_TURNS).map(({ role, text }) => ({ role, text })),
      });
      setTurns((now) => [...now, { id: nextId.current++, role: "assistant", text: answer }]);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setFailed({
        question,
        message:
          status === 429
            ? "The rules helper is busy. Try again in a moment."
            : status === 401
              ? "Your sign-in has ended. Sign in again to ask."
              : status === 503
                ? "The rules helper is not available right now."
                : "The answer could not be loaded. Check your connection and try again.",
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
    <View className="pt-inset">
      <Text className="text-[15px] text-muted-foreground">
        Ask anything about how Vault 40 is played or paid. Answers come from an AI helper that knows the rules, with a worked example.
      </Text>
    </View>
  );

  const gate = !backend ? (
    <Text className="mt-group text-[15px] text-muted-foreground">The rules helper cannot be reached from here right now.</Text>
  ) : !signedIn && !loading ? (
    <View className="mt-group gap-item">
      <Text className="text-[17px] font-semibold">Sign in to ask</Text>
      <Text className="text-[15px] text-muted-foreground">
        The helper is for signed-in players. The Payouts screen stays open to everyone.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/sign-in")}
        className="min-h-[52px] items-center justify-center rounded-control bg-primary active:opacity-80"
      >
        <Text className="text-[17px] font-semibold text-primary-foreground">Sign in</Text>
      </Pressable>
    </View>
  ) : undefined;

  const canAsk = backend && signedIn;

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
      {gate}
    </View>
  );

  const sendable = draft.trim().length > 0 && !waiting;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <Stack.Screen options={{ headerShown: true, title: "Ask about the rules" }} />
      <FlatList
        ref={list}
        className="flex-1 bg-background"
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
            <View className="mt-item max-w-[85%] self-end rounded-control bg-secondary px-inset py-item">
              <Text className="text-[17px]">{item.text}</Text>
            </View>
          ) : (
            <View className="mt-item max-w-[92%] self-start rounded-control bg-card p-inset">
              <Text selectable className="text-[17px] leading-[24px]">
                {item.text}
              </Text>
            </View>
          )
        }
      />
      {canAsk ? (
        <View
          className="flex-row items-end gap-stack bg-background"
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

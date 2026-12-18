import { SymbolView } from "expo-symbols";
import { type ComponentRef, useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text as RNText, TextInput, View } from "react-native";

import { Avatar } from "@/components/game/Avatar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  type ChatChannelType,
  type ChatMessageItem,
  fetchChatMessages,
  sendChatMessage,
  subscribeToChatChannel,
} from "@/lib/community";
import { impact, tick } from "@/lib/haptics";
import { countryLabel, languageLabel } from "@/lib/preferences";
import { sound } from "@/lib/sound";
import { useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const QUICK_CHATS = ["Let's play!", "Ready up!", "Join my table!", "GG!"];

/**
 * PUBG-style multi-channel chat panel supporting Global, Country, Language, Clan, and Team channels.
 */
export function PubgChatDrawer({
  onClose,
  onJoinClanPress,
}: {
  onClose: () => void;
  onJoinClanPress?: () => void;
}) {
  const c = useThemeColors();
  const toast = useToast();
  const s = useStore();
  const { session } = useSession();
  const [channel, setChannel] = useState<ChatChannelType>("global");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const channelKey =
    channel === "global"
      ? "global"
      : channel === "country"
        ? s.country || "IN"
        : channel === "language"
          ? s.language || "en"
          : channel === "clan"
            ? s.clan?.id ?? ""
            : "lobby";

  const load = useCallback(async () => {
    if (!session || (channel === "clan" && !s.clan)) {
      setMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchChatMessages(channel, channelKey);
      setMessages(list);
    } catch {
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [channel, channelKey, s.clan, session]);

  useEffect(() => {
    load();
    if (!session || !channelKey) return;
    const unsubscribe = subscribeToChatChannel(channel, channelKey, (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
    return unsubscribe;
  }, [channel, channelKey, load, session]);

  const submit = async (textToSend?: string) => {
    const body = (textToSend ?? draft).trim();
    if (!body || sending || (channel === "clan" && !s.clan)) return;
    setSending(true);
    impact();
    sound.tap();
    try {
      const sent = await sendChatMessage({
        channelType: channel,
        channelKey,
        body,
        senderName: s.profile.name || "Player",
        senderAvatar: s.profile.avatar,
        senderClanTag: s.clan?.tag ?? null,
      });
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      if (!textToSend) setDraft("");
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 40);
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : "Message could not be sent." });
    } finally {
      setSending(false);
    }
  };

  const tabs: { id: ChatChannelType; label: string }[] = [
    { id: "global", label: "Global" },
    { id: "country", label: countryLabel(s.country) },
    { id: "language", label: languageLabel(s.language) },
    { id: "clan", label: s.clan ? `Clan [${s.clan.tag}]` : "Clan" },
    { id: "team", label: "Team" },
  ];

  return (
    <View style={{ borderColor: c.goldDeep }} className="flex-1 overflow-hidden rounded-card border bg-background/95 p-stack">
      <View className="mb-[6px] flex-row items-center justify-between">
        <RNText style={{ fontFamily: font.displayBold, fontSize: 15, letterSpacing: 0.8 }} className="text-primary">
          LOBBY CHAT
        </RNText>
        <Pressable accessibilityRole="button" accessibilityLabel="Close chat" onPress={onClose} className="px-inline py-[2px] active:opacity-70">
          <SymbolView {...symbolProps("xmark")} size={16} tintColor={c.foreground} />
        </Pressable>
      </View>

      {/* Channel selector tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 34 }} contentContainerStyle={{ gap: 4, marginBottom: 6 }}>
        {tabs.map((item) => {
          const active = channel === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                tick();
                setChannel(item.id);
              }}
              className={cn("h-[28px] items-center justify-center rounded-control px-stack", active ? "bg-primary" : "bg-secondary")}
            >
              <RNText style={{ fontFamily: font.displayBold, fontSize: 11 }} className={active ? "text-primary-foreground" : "text-foreground"}>
                {item.label}
              </RNText>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Messages area */}
      {channel === "clan" && !s.clan ? (
        <View className="flex-1 items-center justify-center gap-stack p-stack">
          <Text className="text-center text-[13px] text-muted-foreground">Join or create a Clan to unlock Clan chat.</Text>
          {onJoinClanPress ? (
            <Pressable
              accessibilityRole="button"
              onPress={onJoinClanPress}
              className="min-h-[36px] items-center justify-center rounded-control bg-primary px-item active:opacity-80"
            >
              <Text className="text-[13px] font-semibold text-primary-foreground">Browse Clans</Text>
            </Pressable>
          ) : undefined}
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
          className="flex-1"
          contentContainerStyle={{ gap: 6, paddingBottom: 6 }}
        >
          {loading ? (
            <Text className="py-item text-center text-[12px] text-muted-foreground">Loading messages...</Text>
          ) : messages.length === 0 ? (
            <Text className="py-item text-center text-[12px] text-muted-foreground">
              No messages in {tabs.find((t) => t.id === channel)?.label} yet. Say hello!
            </Text>
          ) : (
            messages.map((m) => {
              const mine = m.userId === session?.user.id;
              return (
                <View
                  key={m.id}
                  className={cn(
                    "flex-row items-start gap-inline rounded-control px-stack py-[5px]",
                    mine ? "bg-primary/15" : "bg-card/85",
                  )}
                >
                  <Avatar name={m.senderName} hue={m.senderAvatar} size={22} />
                  <View className="flex-1">
                    <View className="flex-row items-center gap-[4px]">
                      {m.senderClanTag ? (
                        <RNText style={{ fontFamily: font.displayBold, fontSize: 10 }} className="text-primary">
                          [{m.senderClanTag}]
                        </RNText>
                      ) : undefined}
                      <Text className="text-[11px] font-semibold text-foreground">{m.senderName}</Text>
                    </View>
                    <Text className="text-[13px] text-foreground">{m.body}</Text>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Quick chat phrases */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 30 }} contentContainerStyle={{ gap: 4, marginTop: 4 }}>
        {QUICK_CHATS.map((phrase) => (
          <Pressable
            key={phrase}
            accessibilityRole="button"
            disabled={sending || (channel === "clan" && !s.clan)}
            onPress={() => submit(phrase)}
            className="h-[26px] items-center justify-center rounded-full bg-secondary/90 px-stack active:opacity-75"
          >
            <Text className="text-[11px] text-muted-foreground">{phrase}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Composer */}
      <View className="mt-[6px] flex-row items-center gap-inline">
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => submit()}
          placeholder={channel === "clan" && !s.clan ? "Join a clan to chat" : `Message...`}
          placeholderTextColor={c.mutedForeground}
          editable={!(channel === "clan" && !s.clan)}
          maxLength={280}
          returnKeyType="send"
          accessibilityLabel="Chat message input"
          className="min-h-[38px] flex-1 rounded-control border border-border/70 bg-secondary px-stack text-[13px] text-foreground"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send chat message"
          disabled={sending || !draft.trim() || (channel === "clan" && !s.clan)}
          onPress={() => submit()}
          className={cn(
            "min-h-[38px] items-center justify-center rounded-control bg-primary px-stack active:opacity-80",
            (sending || !draft.trim()) && "opacity-40",
          )}
        >
          <RNText style={{ fontFamily: font.displayBold, fontSize: 12 }} className="text-primary-foreground">
            SEND
          </RNText>
        </Pressable>
      </View>
    </View>
  );
}

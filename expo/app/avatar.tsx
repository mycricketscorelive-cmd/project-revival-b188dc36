import { LinearGradient } from "expo-linear-gradient";
import { Redirect, Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, ScrollView, Text as RNText, useWindowDimensions, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/game/Avatar";
import { Bulbs, useBeat } from "@/components/game/Bulbs";
import { SegmentedControl } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, makeAvatarArt, removeAvatarPhoto, setAvatarPhoto, updateMe } from "@/lib/api.gen";
import { cleanLook, type Look, NONE, PARTS, randomLook } from "@/lib/avatar";
import { impact, success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { photoPickerAvailable, pickPhoto } from "@/lib/photo";
import { sound } from "@/lib/sound";
import { update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const STYLES = [
  { id: "anime", label: "Anime" },
  { id: "game", label: "Game hero" },
  { id: "real", label: "Studio" },
] as const;

/** The character workshop: build a face part by part, or use a photo, or have a photo redrawn as game art. */
export default function AvatarMaker() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const win = useWindowDimensions();
  const router = useRouter();
  const toast = useToast();
  const s = useStore();
  const { session, loading } = useSession();
  const beat = useBeat(450);
  const [tab, setTab] = useState<"character" | "photo">(s.profile.photoUrl ? "photo" : "character");
  const [look, setLook] = useState<Look>(() => cleanLook(s.profile.look));
  const [part, setPart] = useState(PARTS[1]!.key);
  const [style, setStyle] = useState<(typeof STYLES)[number]["id"]>("anime");
  const [busy, setBusy] = useState<"save" | "photo" | "art" | null>(null);
  const [artLeft, setArtLeft] = useState<number | null>(null);

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const name = s.profile.name || "Player";
  const current = PARTS.find((p) => p.key === part) ?? PARTS[0]!;
  const choices = current.optional ? [NONE, ...current.values] : current.values;
  const wide = win.width > win.height;
  const stage = wide ? Math.min(200, win.height - 150) : 190;
  const showsPhoto = tab === "photo" && !!s.profile.photoUrl;

  const choose = (value: string) => {
    tick();
    setLook({ ...look, [current.key]: value });
  };

  const saveCharacter = async () => {
    if (busy) return;
    setBusy("save");
    try {
      await updateMe({ look });
      // A character replaces a picture, so the table shows what was just built.
      if (s.profile.photoUrl) await removeAvatarPhoto();
      update({ profile: { ...s.profile, look, photoUrl: null } });
      success();
      sound.win();
      router.back();
    } catch {
      toast.show({ message: "Your character could not be saved. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const takePhoto = async (art: boolean) => {
    if (busy) return;
    let image: string | null = null;
    try {
      image = await pickPhoto(art ? 512 : 384);
    } catch {
      toast.show({ message: "That photo could not be opened. Try another one." });
      return;
    }
    if (!image) return;
    setBusy(art ? "art" : "photo");
    try {
      if (art) {
        const made = await makeAvatarArt({ image, style });
        update({ profile: { ...s.profile, photoUrl: made.photoUrl } });
        setArtLeft(made.left);
        sound.jackpot();
      } else {
        const saved = await setAvatarPhoto({ image });
        update({ profile: { ...s.profile, photoUrl: saved.photoUrl } });
        sound.win();
      }
      success();
    } catch (e) {
      toast.show({
        message: e instanceof ApiError && (e.status === 409 || e.status === 400) ? e.message : art ? "The portrait could not be made. Try again." : "The picture could not be saved. Try again.",
      });
    } finally {
      setBusy(null);
    }
  };

  const removePhoto = async () => {
    if (busy) return;
    setBusy("photo");
    try {
      await removeAvatarPhoto();
      update({ profile: { ...s.profile, photoUrl: null } });
      setTab("character");
    } catch {
      toast.show({ message: "The picture could not be removed. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const podium = (
    <View style={{ height: stage + 44 }} className="items-center justify-center overflow-hidden rounded-card">
      <LinearGradient colors={[c.feltLight, c.feltDeep, c.background]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
      <View style={{ width: stage + 36, height: stage + 36 }} className="items-center justify-center">
        <Bulbs width={stage + 36} height={stage + 36} rx={stage / 2 + 12} ry={stage / 2 + 12} count={28} beat={beat} size={3} />
        {busy === "art" || busy === "photo" ? (
          <View style={{ width: stage, height: stage, borderRadius: stage }} className="items-center justify-center bg-muted">
            <Text className="px-inset text-center text-[15px] text-muted-foreground">{busy === "art" ? "Painting your portrait. This takes up to a minute." : "Saving your picture"}</Text>
          </View>
        ) : (
          <Animated.View key={showsPhoto ? s.profile.photoUrl : JSON.stringify(look)} entering={ZoomIn.duration(160)}>
            <Avatar name={name} look={look} photo={showsPhoto ? s.profile.photoUrl : null} hue={s.profile.avatar} size={stage} />
          </Animated.View>
        )}
      </View>
    </View>
  );

  const character = (
    <View className="gap-item">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.stack }}>
        {PARTS.map((p) => (
          <Pressable
            key={p.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: p.key === part }}
            onPress={() => (tick(), setPart(p.key))}
            className={cn("min-h-[44px] items-center justify-center rounded-control px-inset active:opacity-70", p.key === part ? "bg-primary" : "bg-card")}
          >
            <Text className={cn("text-[15px] font-semibold", p.key === part ? "text-primary-foreground" : "text-foreground")}>{p.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View className="flex-row flex-wrap gap-stack">
        {choices.map((value, i) => {
          const selected = look[current.key] === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={value === NONE ? `No ${current.label.toLowerCase()}` : `${current.label} ${i + (current.optional ? 0 : 1)}`}
              onPress={() => choose(value)}
              className={cn("h-[72px] w-[72px] items-center justify-center rounded-control border-2 bg-card active:opacity-70", selected ? "border-primary" : "border-transparent")}
            >
              {value === NONE ? (
                <SymbolView {...symbolProps("xmark")} size={24} tintColor={c.mutedForeground} />
              ) : current.color ? (
                <View style={{ backgroundColor: `#${value}`, borderColor: c.border }} className="h-[40px] w-[40px] rounded-full border" />
              ) : (
                <Avatar name={name} look={{ ...look, [current.key]: value }} hue={s.profile.avatar} size={60} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const photo = (
    <View className="gap-item">
      {photoPickerAvailable ? undefined : (
        <Text className="rounded-control bg-card p-item text-[15px] text-muted-foreground">
          Choosing a photo needs the newest version of the app. Until it is installed, build a character instead.
        </Text>
      )}
      <View className="gap-item rounded-card bg-card p-inset">
        <RNText style={{ fontFamily: font.display, fontSize: 24, lineHeight: 28 }} className="text-foreground">
          YOUR OWN PHOTO
        </RNText>
        <Text className="text-[15px] text-muted-foreground">Shown at your seat exactly as it is.</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !photoPickerAvailable || busy !== null }}
          disabled={!photoPickerAvailable || busy !== null}
          onPress={() => takePhoto(false)}
          className={cn("min-h-[52px] flex-row items-center justify-center gap-stack rounded-control bg-secondary active:opacity-70", (!photoPickerAvailable || busy) && "opacity-40")}
        >
          <SymbolView {...symbolProps("photo")} size={20} tintColor={c.foreground} />
          <Text className="text-[17px] font-semibold">Choose a photo</Text>
        </Pressable>
      </View>
      <View className="gap-item rounded-card bg-card p-inset">
        <RNText style={{ fontFamily: font.display, fontSize: 24, lineHeight: 28 }} className="text-foreground">
          TURN A PHOTO INTO GAME ART
        </RNText>
        <Text className="text-[15px] text-muted-foreground">
          Pick a clear photo of your face and it is redrawn as a portrait in the style you choose.
          {artLeft !== null ? ` ${artLeft} left today.` : " Three a day."}
        </Text>
        <SegmentedControl<(typeof STYLES)[number]["id"]> options={STYLES.map((x) => ({ label: x.label, value: x.id }))} value={style} onChange={(v) => (tick(), setStyle(v))} />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !photoPickerAvailable || busy !== null || artLeft === 0 }}
          disabled={!photoPickerAvailable || busy !== null || artLeft === 0}
          onPress={() => takePhoto(true)}
          className={cn(
            "min-h-[52px] flex-row items-center justify-center gap-stack rounded-control border border-foreground/60 bg-primary active:opacity-80",
            (!photoPickerAvailable || busy || artLeft === 0) && "opacity-40",
          )}
        >
          <SymbolView {...symbolProps("sparkles")} size={20} tintColor={c.primaryForeground} />
          <RNText style={{ fontFamily: font.display, fontSize: 21, letterSpacing: 1 }} className="text-primary-foreground">
            MAKE MY PORTRAIT
          </RNText>
        </Pressable>
      </View>
      {s.profile.photoUrl ? (
        <Pressable accessibilityRole="button" disabled={busy !== null} onPress={removePhoto} className="min-h-[44px] items-center justify-center active:opacity-60">
          <Text className="text-[15px] text-destructive">Remove my picture and use my character</Text>
        </Pressable>
      ) : undefined}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Your avatar", headerBackTitle: "Back" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingTop: space.stack, paddingBottom: space.group, gap: space.item }]}
      >
        {podium}
        <SegmentedControl<"character" | "photo">
          options={[
            { label: "Build a character", value: "character" },
            { label: "Use a photo", value: "photo" },
          ]}
          value={tab}
          onChange={(v) => (tick(), setTab(v))}
        />
        {tab === "character" ? character : photo}
      </ScrollView>
      {tab === "character" ? (
        <View
          style={[readable, { paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: insets.bottom + space.item, paddingTop: space.stack }]}
          className="flex-row gap-stack"
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Surprise me"
            onPress={() => (impact(), sound.tap(), setLook(randomLook()))}
            className="h-[56px] w-[56px] items-center justify-center rounded-control bg-secondary active:opacity-70"
          >
            <SymbolView {...symbolProps("dice.fill")} size={26} tintColor={c.foreground} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy !== null}
            onPress={saveCharacter}
            className={cn("min-h-[56px] flex-1 items-center justify-center rounded-control border border-foreground/60 bg-primary active:opacity-80", busy && "opacity-40")}
          >
            <RNText style={{ fontFamily: font.display, fontSize: 22, letterSpacing: 1 }} className="text-primary-foreground">
              {busy === "save" ? "SAVING" : "SAVE MY CHARACTER"}
            </RNText>
          </Pressable>
        </View>
      ) : undefined}
    </View>
  );
}

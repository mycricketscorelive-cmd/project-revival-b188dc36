import { LinearGradient } from "expo-linear-gradient";
import { Redirect, Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Platform, Pressable, ScrollView, Text as RNText, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/game/Avatar";
import { Bulbs, useBeat } from "@/components/game/Bulbs";
import { CameraModal } from "@/components/game/CameraModal";
import { CharacterStage, SPECIAL_PROPS } from "@/components/game/CharacterStage";
import { LobbyBackdrop } from "@/components/game/LobbyBackdrop";
import { PubgEmoteGrid } from "@/components/game/PubgEmoteGrid";
import { SegmentedControl, Stepper } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { makeAvatarArt, removeAvatarPhoto, setAvatarPhoto, updateMe } from "@/lib/api.gen";
import { Image } from "expo-image";

import { type AiArtStyle, generateOpenSourceCharacterPic, stylizePhotoOnDevice } from "@/lib/ai-pic";
import { cleanLook, type Look, NONE, PARTS, randomLook } from "@/lib/avatar";
import { FIGURES, type FigureId, figureFor, STAND } from "@/lib/figures";
import { impact, success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { photoPickerAvailable, pickPhoto, takeNativeCameraPhoto } from "@/lib/photo";
import { sound } from "@/lib/sound";
import { update, useStore } from "@/lib/store";
import { useSession } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { font, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const STYLES = [
  { id: "game", label: "Battle hero" },
  { id: "casino", label: "High roller" },
  { id: "anime", label: "Anime" },
] as const;

/** The character workshop: build a face part by part, pick dances/cards/coins, or use library/live camera photo. */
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
  const [style, setStyle] = useState<(typeof STYLES)[number]["id"]>("game");
  const [stand, setStand] = useState<string>(() => figureFor(s.profile.look, s.profile.name || "Player").id);
  const [busy, setBusy] = useState<"save" | "photo" | "art" | null>(null);
  const [aiPrompt, setAiPrompt] = useState("Golden tuxedo high-roller champion");
  const [offlineGen, setOfflineGen] = useState(true);
  const [cameraMode, setCameraMode] = useState<{ open: boolean; art: boolean }>({ open: false, art: false });

  if (!loading && !session) return <Redirect href="/sign-in" />;

  const name = s.profile.name || "Player";
  const current = PARTS.find((p) => p.key === part) ?? PARTS[0]!;
  const choices = current.optional ? [NONE, ...current.values] : current.values;
  const wide = win.width > win.height;
  const stage = wide ? Math.min(200, win.height - 150) : 190;
  const showsPhoto = tab === "photo" && !!s.profile.photoUrl;
  const luckyNum = Math.min(40, Math.max(1, s.prop.startsWith("card:") ? Number(s.prop.slice(5)) || s.luckyNumber : s.luckyNumber));
  const activeFigure = s.profile.figureUrl
    ? { uri: s.profile.figureUrl }
    : (FIGURES.find((f) => f.id === stand)?.source ?? figureFor(look, name).source);

  const choose = (value: string) => {
    tick();
    setLook({ ...look, [current.key]: value });
  };

  const saveCharacter = async () => {
    if (busy) return;
    setBusy("save");
    const saved = { ...look, [STAND]: stand };
    try {
      await updateMe({ look: saved });
      if (s.profile.photoUrl) await removeAvatarPhoto();
      update({ profile: { ...s.profile, look: saved, photoUrl: null, figureUrl: null } });
      success();
      sound.win();
      router.back();
    } catch {
      update({ profile: { ...s.profile, look: saved, photoUrl: null, figureUrl: null } });
      toast.show({ message: "Saved on this device. Connect SUPABASE_SERVICE_ROLE_KEY to sync online." });
    } finally {
      setBusy(null);
    }
  };

  const processBase64 = async (image: string, art: boolean) => {
    setBusy(art ? "art" : "photo");
    try {
      if (art) {
        const made = await makeAvatarArt({ image, style });
        update({ profile: { ...s.profile, photoUrl: made.photoUrl, figureUrl: made.figureUrl ?? null } });
        sound.jackpot();
      } else {
        const kept = await setAvatarPhoto({ image });
        update({ profile: { ...s.profile, photoUrl: kept.photoUrl, figureUrl: null } });
        sound.win();
      }
      success();
    } catch {
      if (!art) {
        update({ profile: { ...s.profile, photoUrl: `data:image/jpeg;base64,${image}`, figureUrl: null } });
        toast.show({ message: "Applied on this device. Add SUPABASE_SERVICE_ROLE_KEY to sync online." });
      } else {
        // Fallback to Open-Source On-Device CartoonGAN / Cel-Shader stylizer
        try {
          const styled = await stylizePhotoOnDevice(image, style as AiArtStyle);
          setStand(styled.figureId);
          update({
            profile: {
              ...s.profile,
              look: { ...look, [STAND]: styled.figureId },
              photoUrl: styled.dataUrl,
              figureUrl: null,
            },
          });
          success();
          sound.win();
          toast.show({ message: "Styled on-device with Open-Source Cel-Shader AI!" });
        } catch {
          toast.show({ message: "Could not process photo right now. Try another image." });
        }
      }
    } finally {
      setBusy(null);
    }
  };

  const generateFromPrompt = async () => {
    if (busy) return;
    setBusy("art");
    impact();
    try {
      const generated = await generateOpenSourceCharacterPic(aiPrompt, style as AiArtStyle, !offlineGen);
      setStand(generated.figureId);
      const nextLook = { ...look, [STAND]: generated.figureId };
      update({
        profile: {
          ...s.profile,
          look: nextLook,
          photoUrl: generated.dataUrl,
          figureUrl: null,
        },
      });
      setTab("photo");
      success();
      sound.jackpot();
      toast.show({
        message: offlineGen
          ? "Anime character created 100% offline!"
          : "AI character generated with Open-Source FLUX!",
      });
      const b64 = generated.dataUrl.startsWith("data:image/jpeg;base64,")
        ? generated.dataUrl.replace(/^data:[^,]*,/, "")
        : "";
      if (b64) setAvatarPhoto({ image: b64 }).catch(() => {});
    } catch {
      toast.show({ message: "Could not generate AI character right now. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const takePhoto = async (art: boolean, fromCamera: boolean) => {
    if (busy) return;
    if (fromCamera && Platform.OS === "web") {
      setCameraMode({ open: true, art });
      return;
    }
    let image: string | null = null;
    try {
      const size = art ? 512 : 384;
      image = fromCamera ? await takeNativeCameraPhoto(size) : await pickPhoto(size);
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : "That photo could not be opened. Try another one." });
      return;
    }
    if (!image) return;
    await processBase64(image, art);
  };

  const removePhoto = async () => {
    if (busy) return;
    setBusy("photo");
    try {
      await removeAvatarPhoto();
    } catch {
      // Clear local photo regardless so user isn't blocked offline.
    } finally {
      update({ profile: { ...s.profile, photoUrl: null, figureUrl: null } });
      setTab("character");
      setBusy(null);
    }
  };

  const podium = (
    <View style={{ height: stage + 56 }} className="flex-row items-center justify-around overflow-hidden rounded-card border border-border/60 bg-background/40 px-item">
      <LinearGradient colors={[`${c.feltLight}cc`, `${c.feltDeep}cc`, `${c.background}dd`]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
      <View style={{ width: stage + 24, height: stage + 24 }} className="items-center justify-center">
        <Bulbs width={stage + 24} height={stage + 24} rx={stage / 2 + 6} ry={stage / 2 + 6} count={24} beat={beat} size={3} />
        {busy === "art" || busy === "photo" ? (
          <View style={{ width: stage - 16, height: stage - 16, borderRadius: stage }} className="items-center justify-center bg-muted/80">
            <Text className="px-inset text-center text-[13px] text-muted-foreground">
              {busy === "art" ? "Painting portrait..." : "Processing photo..."}
            </Text>
          </View>
        ) : (
          <Avatar name={name} look={look} photo={showsPhoto ? s.profile.photoUrl : null} hue={s.profile.avatar} size={stage - 28} />
        )}
      </View>
      <CharacterStage
        source={activeFigure}
        figureId={stand as FigureId}
        width={Math.round((stage + 20) * 0.66)}
        height={stage + 20}
        emote={s.emote}
        prop={s.prop}
      />
    </View>
  );

  const character = (
    <View className="gap-item">
      <View className="gap-stack rounded-card border border-border/60 bg-card/80 p-item">
        <Text className="text-[15px] font-semibold">Standing in your lobby (drag 360°)</Text>
        <View className="flex-row gap-stack">
          {FIGURES.map((f) => (
            <Pressable
              key={f.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: stand === f.id }}
              accessibilityLabel={f.label}
              onPress={() => (tick(), setStand(f.id))}
              className={cn("flex-1 items-center rounded-control border-2 bg-secondary/80 pt-inline active:opacity-70", stand === f.id ? "border-primary" : "border-transparent")}
            >
              <Image source={f.source} style={{ width: 56, height: 84 }} contentFit="contain" />
              <Text numberOfLines={1} className="py-inline text-[12px] text-muted-foreground">
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View className="gap-stack rounded-card border border-border/60 bg-card/80 p-item">
        <Text className="text-[15px] font-semibold">PUBG-Style Emotes & Moves</Text>
        <PubgEmoteGrid
          selected={s.emote}
          onSelect={(id) => {
            tick();
            sound.tap();
            update({ emote: id });
          }}
          layout="grid"
          tileSize={64}
        />

        <Text className="mt-inline text-[15px] font-semibold">Your Lucky Number Card (1-40) & Coins</Text>
        <Stepper
          label="Lucky Number (1-40)"
          detail={s.prop.startsWith("card:") ? `Character holds your Lucky #${luckyNum}` : `Set Lucky #${luckyNum} & hold in hand`}
          value={luckyNum}
          min={1}
          max={40}
          onChange={(n) => (tick(), update({ luckyNumber: n, prop: `card:${n}` }))}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.stack }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => (tick(), update({ prop: `card:${luckyNum}` }))}
            className={cn("min-h-[40px] items-center justify-center rounded-control px-item active:opacity-70", s.prop.startsWith("card:") ? "bg-primary" : "bg-secondary")}
          >
            <Text className={cn("text-[14px] font-semibold", s.prop.startsWith("card:") ? "text-primary-foreground" : "text-foreground")}>
              Hold Lucky #{luckyNum}
            </Text>
          </Pressable>
          {SPECIAL_PROPS.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              onPress={() => (tick(), update({ prop: p.id, ...(p.value > 0 ? { luckyNumber: p.value } : {}) }))}
              className={cn("min-h-[40px] items-center justify-center rounded-control px-item active:opacity-70", s.prop === p.id ? "bg-primary" : "bg-secondary")}
            >
              <Text className={cn("text-[14px] font-semibold", s.prop === p.id ? "text-primary-foreground" : "text-foreground")}>{p.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.stack }}>
        {PARTS.map((p) => (
          <Pressable
            key={p.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: p.key === part }}
            onPress={() => (tick(), setPart(p.key))}
            className={cn("min-h-[44px] items-center justify-center rounded-control px-inset active:opacity-70", p.key === part ? "bg-primary" : "bg-card/85")}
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
              className={cn("h-[72px] w-[72px] items-center justify-center rounded-control border-2 bg-card/85 active:opacity-70", selected ? "border-primary" : "border-transparent")}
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
      <View className="gap-item rounded-card border border-border/60 bg-card/80 p-inset">
        <RNText style={{ fontFamily: font.display, fontSize: 24, lineHeight: 28 }} className="text-foreground">
          YOUR OWN PHOTO
        </RNText>
        <Text className="text-[15px] text-muted-foreground">
          Supports JPEG, JPG, PNG, WebP, and iPhone/Samsung HEIC photos, or live camera capture.
        </Text>
        <View className="flex-row gap-stack">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !photoPickerAvailable || busy !== null }}
            disabled={!photoPickerAvailable || busy !== null}
            onPress={() => takePhoto(false, false)}
            className={cn("min-h-[52px] flex-1 flex-row items-center justify-center gap-stack rounded-control bg-secondary px-item active:opacity-70", (!photoPickerAvailable || busy) && "opacity-40")}
          >
            <SymbolView {...symbolProps("photo")} size={20} tintColor={c.foreground} />
            <Text className="text-[16px] font-semibold">Choose photo</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy !== null }}
            disabled={busy !== null}
            onPress={() => takePhoto(false, true)}
            className={cn("min-h-[52px] flex-1 flex-row items-center justify-center gap-stack rounded-control bg-primary px-item active:opacity-80", busy && "opacity-40")}
          >
            <SymbolView {...symbolProps("camera")} size={20} tintColor={c.primaryForeground} />
            <Text className="text-[16px] font-semibold text-primary-foreground">Live camera</Text>
          </Pressable>
        </View>
      </View>
      <View className="gap-item rounded-card border border-border/60 bg-card/80 p-inset">
        <RNText style={{ fontFamily: font.display, fontSize: 24, lineHeight: 28 }} className="text-foreground">
          OFFLINE ANIME & AI CHARACTER GENERATOR
        </RNText>
        <Text className="text-[14px] text-muted-foreground">
          Generates cel-shaded anime characters offline on-device (Android, iOS & Web) or stylizes your photo with our AnimeGAN-style edge-ink shader.
        </Text>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: offlineGen }}
          onPress={() => (tick(), setOfflineGen((prev) => !prev))}
          className="flex-row items-center justify-between rounded-control border border-border/70 bg-secondary px-item py-stack active:opacity-80"
        >
          <Text className="text-[13px] font-semibold text-foreground">
            {offlineGen ? "Generator: On-Device Offline Anime AI" : "Generator: Open-Source FLUX (Online)"}
          </Text>
          <Text className="text-[12px] font-semibold text-primary">{offlineGen ? "OFFLINE" : "ONLINE"}</Text>
        </Pressable>
        <SegmentedControl<(typeof STYLES)[number]["id"]> options={STYLES.map((x) => ({ label: x.label, value: x.id }))} value={style} onChange={(v) => (tick(), setStyle(v))} />
        <TextInput
          value={aiPrompt}
          onChangeText={setAiPrompt}
          placeholder="Describe your character (e.g. Cyberpunk sniper, Royal queen)"
          placeholderTextColor={c.mutedForeground}
          maxLength={120}
          accessibilityLabel="AI character prompt"
          className="min-h-[46px] rounded-control border border-border/70 bg-secondary px-item text-[15px] text-foreground"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {["Golden tuxedo ace", "Cyberpunk neon sniper", "Royal velvet queen", "Street ninja tactical"].map((preset) => (
            <Pressable
              key={preset}
              onPress={() => (tick(), setAiPrompt(preset))}
              className="rounded-full bg-secondary px-stack py-[4px] active:opacity-75"
            >
              <Text className="text-[12px] text-muted-foreground">{preset}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy !== null }}
          disabled={busy !== null}
          onPress={generateFromPrompt}
          className={cn(
            "min-h-[50px] flex-row items-center justify-center gap-stack rounded-control border border-foreground/60 bg-primary px-item active:opacity-80",
            busy && "opacity-40",
          )}
        >
          <SymbolView {...symbolProps("sparkles")} size={20} tintColor={c.primaryForeground} />
          <RNText style={{ fontFamily: font.display, fontSize: 19, letterSpacing: 1 }} className="text-primary-foreground">
            {busy === "art" ? "GENERATING AI PIC..." : "GENERATE AI CHARACTER"}
          </RNText>
        </Pressable>
        <View className="flex-row gap-stack">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !photoPickerAvailable || busy !== null }}
            disabled={!photoPickerAvailable || busy !== null}
            onPress={() => takePhoto(true, false)}
            className={cn(
              "min-h-[48px] flex-1 flex-row items-center justify-center gap-stack rounded-control bg-secondary px-item active:opacity-80",
              (!photoPickerAvailable || busy) && "opacity-40",
            )}
          >
            <SymbolView {...symbolProps("photo")} size={18} tintColor={c.foreground} />
            <Text className="text-[14px] font-semibold">AI Style from Photo</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy !== null }}
            disabled={busy !== null}
            onPress={() => takePhoto(true, true)}
            className={cn(
              "min-h-[48px] flex-1 flex-row items-center justify-center gap-stack rounded-control bg-secondary px-item active:opacity-80",
              busy && "opacity-40",
            )}
          >
            <SymbolView {...symbolProps("camera")} size={18} tintColor={c.foreground} />
            <Text className="text-[14px] font-semibold">AI Style Camera</Text>
          </Pressable>
        </View>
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
      <LobbyBackdrop dim />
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
      <CameraModal
        open={cameraMode.open}
        side={cameraMode.art ? 512 : 384}
        onCancel={() => setCameraMode({ open: false, art: false })}
        onCapture={(base64) => {
          const isArt = cameraMode.art;
          setCameraMode({ open: false, art: false });
          processBase64(base64, isArt);
        }}
      />
    </View>
  );
}

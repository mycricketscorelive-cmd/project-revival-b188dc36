import { LinearGradient } from "expo-linear-gradient";
import { Pressable, ScrollView, Text as RNText, View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient as SvgGrad, Polygon, Stop } from "react-native-svg";

import { EMOTE_CATALOG, type EmoteId, evaluateEmotePose, normalizeEmote, projectPoint } from "@/lib/emotes";
import { font, useThemeColors } from "@/lib/theme";

// Iconic peak pose moment [0..1) for each silhouette icon tile.
const ICON_PHASE: Record<EmoteId, number> = {
  victory: 0.25,
  dab: 0.5,
  taunt: 0.5,
  disco: 0.15,
  kick: 0.25,
  salute: 0.5,
  boss: 0.2,
  drop: 0.5,
  cheer: 0.25,
  wave: 0.3,
  cointoss: 0.48,
  cardtrick: 0.5,
  spin360: 0.12,
  idle: 0,
};

function EmoteSilhouette({ id, size = 56 }: { id: EmoteId; size?: number }) {
  const pose = evaluateEmotePose(id, ICON_PHASE[id]);
  const w = size;
  const h = size;
  const p = (v: typeof pose.head) => projectPoint(v, 0, w, h);

  const head = p(pose.head);
  const chest = p(pose.chest);
  const pelvis = p(pose.pelvis);
  const lS = p(pose.lShoulder);
  const lE = p(pose.lElbow);
  const lH = p(pose.lHand);
  const rS = p(pose.rShoulder);
  const rE = p(pose.rElbow);
  const rH = p(pose.rHand);
  const lHip = p(pose.lHip);
  const lK = p(pose.lKnee);
  const lF = p(pose.lFoot);
  const rHip = p(pose.rHip);
  const rK = p(pose.rKnee);
  const rF = p(pose.rFoot);

  const sw = Math.max(2.6, size * 0.068);
  const legSw = Math.max(3, size * 0.075);

  return (
    <View pointerEvents="none" style={{ width: w, height: h }}>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <Defs>
          <SvgGrad id={`sil_${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={1} />
            <Stop offset="0.82" stopColor="#f5e9ea" stopOpacity={0.95} />
            <Stop offset="1" stopColor="#ffffff" stopOpacity={0.18} />
          </SvgGrad>
        </Defs>

        {/* Torso silhouette */}
        <Polygon
          points={`${lS.x},${lS.y} ${rS.x},${rS.y} ${rHip.x + 1.5},${pelvis.y} ${lHip.x - 1.5},${pelvis.y}`}
          fill={`url(#sil_${id})`}
        />
        {/* Neck + Head */}
        <Line x1={chest.x} y1={chest.y} x2={head.x} y2={head.y} stroke="#ffffff" strokeWidth={sw * 0.85} strokeLinecap="round" />
        <Circle cx={head.x} cy={head.y} r={Math.max(3.6, size * 0.085)} fill="#ffffff" />

        {/* Left & Right Arms */}
        <Line x1={lS.x} y1={lS.y} x2={lE.x} y2={lE.y} stroke="#ffffff" strokeWidth={sw} strokeLinecap="round" />
        <Line x1={lE.x} y1={lE.y} x2={lH.x} y2={lH.y} stroke="#ffffff" strokeWidth={sw * 0.86} strokeLinecap="round" />
        <Line x1={rS.x} y1={rS.y} x2={rE.x} y2={rE.y} stroke="#ffffff" strokeWidth={sw} strokeLinecap="round" />
        <Line x1={rE.x} y1={rE.y} x2={rH.x} y2={rH.y} stroke="#ffffff" strokeWidth={sw * 0.86} strokeLinecap="round" />

        {/* Left & Right Legs */}
        <Line x1={lHip.x} y1={lHip.y} x2={lK.x} y2={lK.y} stroke={`url(#sil_${id})`} strokeWidth={legSw} strokeLinecap="round" />
        <Line x1={lK.x} y1={lK.y} x2={lF.x} y2={lF.y} stroke={`url(#sil_${id})`} strokeWidth={legSw * 0.84} strokeLinecap="round" />
        <Line x1={rHip.x} y1={rHip.y} x2={rK.x} y2={rK.y} stroke={`url(#sil_${id})`} strokeWidth={legSw} strokeLinecap="round" />
        <Line x1={rK.x} y1={rK.y} x2={rF.x} y2={rF.y} stroke={`url(#sil_${id})`} strokeWidth={legSw * 0.84} strokeLinecap="round" />

        {/* Coin / Card clue in icon */}
        {id === "cointoss" ? <Circle cx={rH.x} cy={Math.max(5, rH.y - size * 0.2)} r={size * 0.065} fill="#ffd56b" /> : null}
        {id === "cardtrick" ? (
          <Polygon
            points={`${rH.x - 3},${rH.y - 8} ${rH.x + 5},${rH.y - 9} ${rH.x + 4},${rH.y + 1} ${rH.x - 4},${rH.y + 2}`}
            fill="#ffd56b"
          />
        ) : null}
      </Svg>
    </View>
  );
}

/**
 * Authentic PUBG-style dark-crimson silhouette emote tiles.
 * Supports a compact horizontal lobby strip or a multi-column grid in the Workshop.
 */
export function PubgEmoteGrid({
  selected,
  onSelect,
  layout = "grid",
  tileSize = 68,
}: {
  selected: string;
  onSelect: (id: EmoteId) => void;
  layout?: "grid" | "row";
  tileSize?: number;
}) {
  const c = useThemeColors();
  const activeId = normalizeEmote(selected);

  const renderTile = (item: (typeof EMOTE_CATALOG)[number]) => {
    const active = activeId === item.id;
    return (
      <Pressable
        key={item.id}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`Emote ${item.label}`}
        onPress={() => onSelect(item.id)}
        style={{ width: tileSize }}
        className="items-center gap-[3px] active:opacity-80"
      >
        <View
          style={{
            width: tileSize,
            height: tileSize,
            borderRadius: 6,
            borderWidth: active ? 2 : 1,
            borderColor: active ? c.goldLight : "#7c1820",
            overflow: "hidden",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <LinearGradient
            colors={active ? ["#8e111b", "#45060b", "#220205"] : ["#5e0a11", "#2c0408", "#160204"]}
            style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
          />
          <EmoteSilhouette id={item.id} size={tileSize - 8} />
          <View
            pointerEvents="none"
            style={{ position: "absolute", right: 4, bottom: 2 }}
          >
            <RNText
              maxFontSizeMultiplier={1.1}
              style={{
                fontFamily: font.displayBold,
                fontSize: 11,
                lineHeight: 13,
                color: active ? c.goldLight : "#e6c7ca",
              }}
            >
              {item.tier}
            </RNText>
          </View>
        </View>
        <RNText
          maxFontSizeMultiplier={1.1}
          numberOfLines={1}
          style={{
            fontFamily: font.displayBold,
            fontSize: 11,
            lineHeight: 13,
            letterSpacing: 0.4,
            color: active ? c.goldLight : c.foreground,
          }}
        >
          {item.label}
        </RNText>
      </Pressable>
    );
  };

  if (layout === "row") {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 2 }}>
        {EMOTE_CATALOG.map(renderTile)}
      </ScrollView>
    );
  }

  return (
    <View className="flex-row flex-wrap justify-start gap-stack">
      {EMOTE_CATALOG.map(renderTile)}
    </View>
  );
}

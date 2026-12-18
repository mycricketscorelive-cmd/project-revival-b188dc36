import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, Text as RNText, View } from "react-native";
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGrad, Path, Polygon, Rect, Stop, Text as SvgText } from "react-native-svg";

import {
  EMOTE_CATALOG,
  type EmoteId,
  evaluateEmotePose,
  normalizeEmote,
  type ProjectedPoint,
  projectPoint,
} from "@/lib/emotes";
import { type FigureId } from "@/lib/figures";
import { useReduceMotion } from "@/lib/motion";
import { font, useThemeColors } from "@/lib/theme";

export type CharacterEmote = EmoteId;
export const EMOTES = EMOTE_CATALOG;

export const SPECIAL_PROPS: { id: string; label: string; badge: string; value: number }[] = [
  { id: "coins", label: "Coin Toss", badge: "COINS", value: 0 },
  { id: "special:lucky7", label: "Lucky 7", badge: "7", value: 7 },
  { id: "special:centre", label: "Centre 20", badge: "20", value: 20 },
  { id: "special:bothPrime", label: "Prime 13", badge: "13", value: 13 },
  { id: "special:crazy2", label: "Crazy 2", badge: "2", value: 2 },
  { id: "special:crazy39", label: "Crazy 39", badge: "39", value: 39 },
  { id: "none", label: "Empty", badge: "", value: 0 },
];

interface SuitPalette {
  jacketTop: string;
  jacketBottom: string;
  shirt: string;
  trousers: string;
  trim: string;
  skin: string;
  hair: string;
  shoe: string;
  longHair?: boolean;
}

const SUITS: Record<FigureId, SuitPalette> = {
  ace: {
    jacketTop: "#1f2b36",
    jacketBottom: "#10171d",
    shirt: "#f4efe4",
    trousers: "#141a21",
    trim: "#e1b853",
    skin: "#e9bfa1",
    hair: "#1d1816",
    shoe: "#0b0f12",
  },
  queen: {
    jacketTop: "#f7f3eb",
    jacketBottom: "#dcd4c4",
    shirt: "#801a25",
    trousers: "#ede7da",
    trim: "#d8ac48",
    skin: "#f1cdb4",
    hair: "#2d1b15",
    shoe: "#d9b15c",
    longHair: true,
  },
  jack: {
    jacketTop: "#143d33",
    jacketBottom: "#0a221c",
    shirt: "#f2eadb",
    trousers: "#0e1b18",
    trim: "#e2ba5c",
    skin: "#dca887",
    hair: "#241914",
    shoe: "#171411",
  },
  lady: {
    jacketTop: "#5a141d",
    jacketBottom: "#2b080d",
    shirt: "#f5eedf",
    trousers: "#1a1419",
    trim: "#ecc469",
    skin: "#e5b596",
    hair: "#1a1314",
    shoe: "#151014",
    longHair: true,
  },
};

function parseProp(prop: string): { kind: "none" | "coins" | "card" | "special"; num: number; badge: string } {
  if (!prop || prop === "none") return { kind: "none", num: 0, badge: "" };
  if (prop === "coins") return { kind: "coins", num: 0, badge: "COINS" };
  if (prop.startsWith("card:")) {
    const n = Math.min(40, Math.max(1, Number(prop.slice(5)) || 1));
    return { kind: "card", num: n, badge: String(n) };
  }
  const sp = SPECIAL_PROPS.find((item) => item.id === prop);
  if (sp) return { kind: "special", num: sp.value, badge: sp.badge };
  return { kind: "special", num: 7, badge: "7" };
}

/** Draws a tapered quad between two projected points so limbs have real sculpted volume. */
function limbPath(a: ProjectedPoint, b: ProjectedPoint, r1: number, r2: number): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return [
    `M ${(a.x + nx * r1).toFixed(1)} ${(a.y + ny * r1).toFixed(1)}`,
    `L ${(b.x + nx * r2).toFixed(1)} ${(b.y + ny * r2).toFixed(1)}`,
    `L ${(b.x - nx * r2).toFixed(1)} ${(b.y - ny * r2).toFixed(1)}`,
    `L ${(a.x - nx * r1).toFixed(1)} ${(a.y - ny * r1).toFixed(1)}`,
    "Z",
  ].join(" ");
}

/**
 * Real-time 3D-projected full-body articulated PUBG-style emote stage.
 * Supports 360° drag rotation, 14 choreographed emotes, outfit styling, and in-hand cards/coins.
 */
export function CharacterStage({
  figureId = "queen",
  width,
  height,
  emote,
  prop,
  interactive = true,
  onPress,
}: {
  source?: number | { uri: string };
  figureId?: FigureId;
  width: number;
  height: number;
  emote: string;
  prop: string;
  interactive?: boolean;
  onPress?: () => void;
}) {
  const c = useThemeColors();
  const reduced = useReduceMotion();
  const [angle, setAngle] = useState(0);
  const [phase, setPhase] = useState(0);
  const startAngleRef = useRef(0);
  const movedRef = useRef(false);

  const activeEmote = normalizeEmote(emote);
  const meta = EMOTE_CATALOG.find((e) => e.id === activeEmote) ?? EMOTE_CATALOG[0]!;
  const suit = SUITS[figureId] ?? SUITS.queen;

  useEffect(() => {
    if (reduced) {
      setPhase(activeEmote === "dab" || activeEmote === "taunt" || activeEmote === "drop" ? 0.5 : 0.25);
      return;
    }
    let raf = 0;
    const start = Date.now();
    const loop = () => {
      const elapsed = Date.now() - start;
      setPhase((elapsed % meta.durationMs) / meta.durationMs);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [activeEmote, meta.durationMs, reduced]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => interactive,
        onMoveShouldSetPanResponder: (_evt, gs) => interactive && Math.abs(gs.dx) > 4,
        onPanResponderGrant: () => {
          startAngleRef.current = angle;
          movedRef.current = false;
        },
        onPanResponderMove: (_evt, gs) => {
          if (Math.abs(gs.dx) > 6) movedRef.current = true;
          const next = ((startAngleRef.current + gs.dx * 1.4) % 360 + 360) % 360;
          setAngle(Math.round(next));
        },
        onPanResponderRelease: () => {
          if (!movedRef.current && onPress) onPress();
        },
      }),
    [angle, interactive, onPress],
  );

  const pose = evaluateEmotePose(activeEmote, phase);
  const effectiveYaw = ((angle + pose.spinDeg) % 360 + 360) % 360;
  const facingBack = effectiveYaw > 95 && effectiveYaw < 265;
  const p = (v: typeof pose.head) => projectPoint(v, effectiveYaw, width, height);

  const pelvis = p(pose.pelvis);
  const chest = p(pose.chest);
  const neck = p(pose.neck);
  const head = p(pose.head);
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

  // Depth-order body parts back-to-front using projected z.
  const drawables: { z: number; render: () => React.ReactNode }[] = [
    {
      z: (lHip.z + lK.z + lF.z) / 3,
      render: () => (
        <G key="leg-l">
          <Path d={limbPath(lHip, lK, width * 0.056 * lHip.s, width * 0.044 * lK.s)} fill={suit.trousers} />
          <Circle cx={lK.x} cy={lK.y} r={width * 0.043 * lK.s} fill={suit.trousers} />
          <Path d={limbPath(lK, lF, width * 0.042 * lK.s, width * 0.03 * lF.s)} fill={suit.trousers} />
          <Circle cx={lF.x} cy={lF.y + 3 * lF.s} r={width * 0.04 * lF.s} fill={suit.shoe} />
        </G>
      ),
    },
    {
      z: (rHip.z + rK.z + rF.z) / 3,
      render: () => (
        <G key="leg-r">
          <Path d={limbPath(rHip, rK, width * 0.056 * rHip.s, width * 0.044 * rK.s)} fill={suit.trousers} />
          <Circle cx={rK.x} cy={rK.y} r={width * 0.043 * rK.s} fill={suit.trousers} />
          <Path d={limbPath(rK, rF, width * 0.042 * rK.s, width * 0.03 * rF.s)} fill={suit.trousers} />
          <Circle cx={rF.x} cy={rF.y + 3 * rF.s} r={width * 0.04 * rF.s} fill={suit.shoe} />
        </G>
      ),
    },
    {
      z: (lS.z + lE.z + lH.z) / 3,
      render: () => (
        <G key="arm-l">
          <Circle cx={lS.x} cy={lS.y} r={width * 0.046 * lS.s} fill={suit.jacketTop} />
          <Path d={limbPath(lS, lE, width * 0.044 * lS.s, width * 0.036 * lE.s)} fill={suit.jacketTop} />
          <Circle cx={lE.x} cy={lE.y} r={width * 0.034 * lE.s} fill={suit.jacketBottom} />
          <Path d={limbPath(lE, lH, width * 0.035 * lE.s, width * 0.028 * lH.s)} fill={suit.jacketBottom} />
          <Circle cx={lH.x} cy={lH.y} r={width * 0.031 * lH.s} fill={suit.skin} />
        </G>
      ),
    },
    {
      z: (rS.z + rE.z + rH.z) / 3,
      render: () => (
        <G key="arm-r">
          <Circle cx={rS.x} cy={rS.y} r={width * 0.046 * rS.s} fill={suit.jacketTop} />
          <Path d={limbPath(rS, rE, width * 0.044 * rS.s, width * 0.036 * rE.s)} fill={suit.jacketTop} />
          <Circle cx={rE.x} cy={rE.y} r={width * 0.034 * rE.s} fill={suit.jacketBottom} />
          <Path d={limbPath(rE, rH, width * 0.035 * rE.s, width * 0.028 * rH.s)} fill={suit.jacketBottom} />
          <Circle cx={rH.x} cy={rH.y} r={width * 0.031 * rH.s} fill={suit.skin} />
        </G>
      ),
    },
    {
      z: (chest.z + pelvis.z) / 2,
      render: () => (
        <G key="torso">
          <Polygon
            points={`${lS.x},${lS.y - 4 * lS.s} ${rS.x},${rS.y - 4 * rS.s} ${rHip.x + 6 * rHip.s},${pelvis.y + 10 * pelvis.s} ${lHip.x - 6 * lHip.s},${pelvis.y + 10 * pelvis.s}`}
            fill={`url(#suit_${figureId})`}
            stroke={suit.trim}
            strokeWidth={1.2}
          />
          {!facingBack ? (
            <>
              <Polygon
                points={`${chest.x - width * 0.045 * chest.s},${neck.y + 4 * neck.s} ${chest.x + width * 0.045 * chest.s},${neck.y + 4 * neck.s} ${chest.x},${pelvis.y - 4 * pelvis.s}`}
                fill={suit.shirt}
              />
              <Line
                x1={lHip.x - 4 * lHip.s}
                y1={pelvis.y + 3 * pelvis.s}
                x2={rHip.x + 4 * rHip.s}
                y2={pelvis.y + 3 * pelvis.s}
                stroke={suit.trim}
                strokeWidth={3.5}
              />
            </>
          ) : (
            <SvgText
              x={chest.x}
              y={(chest.y + pelvis.y) / 2}
              fill={suit.trim}
              fontSize={Math.max(10, width * 0.08)}
              fontWeight="bold"
              textAnchor="middle"
            >
              V40
            </SvgText>
          )}
        </G>
      ),
    },
    {
      z: head.z + 0.02,
      render: () => {
        const hr = width * 0.086 * head.s;
        return (
          <G key="head">
            <Line x1={chest.x} y1={chest.y} x2={head.x} y2={head.y} stroke={suit.skin} strokeWidth={width * 0.055 * neck.s} strokeLinecap="round" />
            {suit.longHair ? (
              <Path
                d={`M ${(head.x - hr * 1.15).toFixed(1)} ${(head.y - hr * 0.1).toFixed(1)} C ${(head.x - hr * 1.25).toFixed(1)} ${(head.y + hr * 1.1).toFixed(1)}, ${(head.x - hr * 0.7).toFixed(1)} ${(head.y + hr * 1.15).toFixed(1)}, ${(head.x - hr * 0.55).toFixed(1)} ${(head.y + hr * 0.55).toFixed(1)} L ${(head.x + hr * 0.55).toFixed(1)} ${(head.y + hr * 0.55).toFixed(1)} C ${(head.x + hr * 0.7).toFixed(1)} ${(head.y + hr * 1.15).toFixed(1)}, ${(head.x + hr * 1.25).toFixed(1)} ${(head.y + hr * 1.1).toFixed(1)}, ${(head.x + hr * 1.15).toFixed(1)} ${(head.y - hr * 0.1).toFixed(1)} Z`}
                fill={suit.hair}
              />
            ) : null}
            <Circle cx={head.x} cy={head.y} r={hr} fill={facingBack ? suit.hair : suit.skin} />
            {/* Stylized hair crown */}
            <Path
              d={`M ${(head.x - hr * 0.98).toFixed(1)} ${(head.y - hr * 0.1).toFixed(1)} A ${hr.toFixed(1)} ${hr.toFixed(1)} 0 0 1 ${(head.x + hr * 0.98).toFixed(1)} ${(head.y - hr * 0.1).toFixed(1)} Q ${head.x.toFixed(1)} ${(head.y - hr * 0.5).toFixed(1)} ${(head.x - hr * 0.98).toFixed(1)} ${(head.y - hr * 0.1).toFixed(1)} Z`}
              fill={suit.hair}
            />
            {!facingBack ? (
              <>
                {/* Sleek casino visor / shades shifting subtly with head yaw */}
                <Rect
                  x={head.x - hr * 0.58 + Math.sin((effectiveYaw * Math.PI) / 180) * hr * 0.32}
                  y={head.y - hr * 0.12}
                  width={hr * 1.16}
                  height={hr * 0.34}
                  rx={hr * 0.16}
                  fill="#10171d"
                  stroke={suit.trim}
                  strokeWidth={1.1}
                />
              </>
            ) : null}
          </G>
        );
      },
    },
  ];

  drawables.sort((a, b) => a.z - b.z);

  const held = parseProp(prop);
  const showCoins = held.kind === "coins" || activeEmote === "cointoss";
  const showCard = (held.kind === "card" || held.kind === "special") && activeEmote !== "cointoss";
  const cardOdd = held.num % 2 === 1;
  const coinRadius = Math.max(7, width * 0.048);
  const coinX = rH.x;
  const coinY = rH.y - coinRadius * 1.5 - pose.coinArc * (height * 0.24);
  const coinScaleX = Math.max(0.22, Math.abs(Math.cos((pose.coinSpinDeg * Math.PI) / 180)));

  const cardW = Math.max(18, width * 0.125);
  const cardH = Math.round(cardW * 1.38);
  const cardLiftY = pose.cardLift * (width * 0.05);

  return (
    <View style={{ width, height, alignItems: "center", justifyContent: "center" }} {...(interactive ? panResponder.panHandlers : {})}>
      {/* Floor spotlight medallion shadow */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          bottom: 4,
          left: width * 0.16,
          right: width * 0.16,
          height: width * 0.14,
          borderRadius: width,
          backgroundColor: c.shadow,
          opacity: 0.62,
        }}
      />

      <View pointerEvents="none" style={{ width, height }}>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <Defs>
            <SvgGrad id={`suit_${figureId}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={suit.jacketTop} />
              <Stop offset="1" stopColor={suit.jacketBottom} />
            </SvgGrad>
          </Defs>

          {drawables.map((d) => d.render())}

          {/* Compact Lucky Number card held directly in the character's right hand */}
          {showCard ? (
            <G transform={`translate(${(rH.x - cardW * 0.35).toFixed(1)}, ${(rH.y - cardH * 0.88 - cardLiftY).toFixed(1)}) rotate(${activeEmote === "cardtrick" ? -12 : 8})`}>
              <Rect x={0} y={0} width={cardW} height={cardH} rx={4} fill="#fdfaf2" stroke={suit.trim} strokeWidth={1.6} />
              <SvgText
                x={cardW / 2}
                y={cardH * 0.28}
                fill={suit.trim}
                fontSize={Math.max(5.5, cardW * 0.22)}
                fontWeight="bold"
                textAnchor="middle"
              >
                LUCKY
              </SvgText>
              <SvgText
                x={cardW / 2}
                y={cardH * 0.7}
                fill={cardOdd ? "#b31e24" : "#12171b"}
                fontSize={Math.max(10, cardW * 0.5)}
                fontWeight="bold"
                textAnchor="middle"
              >
                {held.badge}
              </SvgText>
            </G>
          ) : null}

          {/* Gold Vault coin flicked directly off the character's right hand */}
          {showCoins ? (
            <G transform={`translate(${coinX.toFixed(1)}, ${coinY.toFixed(1)}) scale(${coinScaleX.toFixed(2)}, 1)`}>
              <Circle cx={0} cy={0} r={coinRadius} fill="#e8bf5a" stroke="#fff2bc" strokeWidth={1.5} />
              <SvgText x={0} y={coinRadius * 0.36} fill="#14181b" fontSize={coinRadius * 1.05} fontWeight="bold" textAnchor="middle">
                V
              </SvgText>
            </G>
          ) : null}
        </Svg>
      </View>

      {/* 360-degree quick rotate button */}
      {interactive ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Rotate character 90 degrees"
          onPress={() => setAngle((prev) => (prev + 90) % 360)}
          style={{
            position: "absolute",
            right: 6,
            bottom: 8,
            borderColor: c.goldDeep,
          }}
          className="flex-row items-center gap-[4px] rounded-full border bg-background/85 px-stack py-[4px] active:opacity-70"
        >
          <RNText maxFontSizeMultiplier={1.1} style={{ fontFamily: font.displayBold, fontSize: 11 }} className="text-primary">
            360° · {Math.round(effectiveYaw)}°
          </RNText>
        </Pressable>
      ) : null}
    </View>
  );
}

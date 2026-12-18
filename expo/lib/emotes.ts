// Pure-TS 3D forward kinematics and PUBG-inspired emote choreography (no DOM dependencies).

export type EmoteId =
  | "idle"
  | "victory"
  | "dab"
  | "taunt"
  | "disco"
  | "kick"
  | "salute"
  | "boss"
  | "drop"
  | "cheer"
  | "wave"
  | "cointoss"
  | "cardtrick"
  | "spin360";

export interface EmoteMeta {
  id: EmoteId;
  label: string;
  tier: 1 | 2 | 3;
  durationMs: number;
}

export const EMOTE_CATALOG: EmoteMeta[] = [
  { id: "victory", label: "Victory", tier: 1, durationMs: 1200 },
  { id: "dab", label: "Dab", tier: 1, durationMs: 1100 },
  { id: "taunt", label: "Bring It", tier: 1, durationMs: 1300 },
  { id: "disco", label: "Fever", tier: 1, durationMs: 1400 },
  { id: "kick", label: "Dragon Kick", tier: 2, durationMs: 1300 },
  { id: "salute", label: "Salute", tier: 1, durationMs: 1500 },
  { id: "boss", label: "Boss", tier: 2, durationMs: 1800 },
  { id: "drop", label: "Freeze", tier: 3, durationMs: 1500 },
  { id: "cheer", label: "Hyped", tier: 1, durationMs: 1100 },
  { id: "wave", label: "Greet", tier: 1, durationMs: 1300 },
  { id: "cointoss", label: "Coin Toss", tier: 2, durationMs: 1250 },
  { id: "cardtrick", label: "Card Flex", tier: 3, durationMs: 1400 },
  { id: "spin360", label: "360° Spin", tier: 1, durationMs: 1900 },
  { id: "idle", label: "Ready", tier: 1, durationMs: 2800 },
];

export function normalizeEmote(raw: string | undefined | null): EmoteId {
  if (raw === "dance") return "victory";
  if (raw === "shuffle") return "disco";
  if (raw === "toss") return "cointoss";
  if (raw === "cards") return "cardtrick";
  const found = EMOTE_CATALOG.find((e) => e.id === raw);
  return found ? found.id : "victory";
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RigPose {
  pelvis: Vec3;
  chest: Vec3;
  neck: Vec3;
  head: Vec3;
  lShoulder: Vec3;
  lElbow: Vec3;
  lHand: Vec3;
  rShoulder: Vec3;
  rElbow: Vec3;
  rHand: Vec3;
  lHip: Vec3;
  lKnee: Vec3;
  lFoot: Vec3;
  rHip: Vec3;
  rKnee: Vec3;
  rFoot: Vec3;
  coinArc: number;
  coinSpinDeg: number;
  cardLift: number;
  spinDeg: number;
}

const TAU = Math.PI * 2;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function v3(x: number, y: number, z = 0): Vec3 {
  return { x, y, z };
}

/**
 * Computes a shoulder -> elbow -> hand or hip -> knee -> foot chain from 2D/3D limb angles,
 * giving crisp natural limb lengths rather than rubber stretching.
 */
function armChain(origin: Vec3, upperLen: number, foreLen: number, swingOut: number, swingFwd: number, bend: number, foreIn: number): { mid: Vec3; end: Vec3 } {
  // swingOut: radians away from torso (+ for right side, - for left side via sign)
  const ux = Math.sin(swingOut) * Math.cos(swingFwd);
  const uy = Math.cos(swingOut) * Math.cos(swingFwd);
  const uz = Math.sin(swingFwd);
  const mid = v3(origin.x + ux * upperLen, origin.y + uy * upperLen, origin.z + uz * upperLen);

  const fx = Math.sin(swingOut + foreIn) * Math.cos(swingFwd + bend);
  const fy = Math.cos(swingOut + foreIn) * Math.cos(swingFwd + bend);
  const fz = Math.sin(swingFwd + bend);
  const end = v3(mid.x + fx * foreLen, mid.y + fy * foreLen, mid.z + fz * foreLen);
  return { mid, end };
}

function legChain(hip: Vec3, thighLen: number, shinLen: number, outAngle: number, fwdAngle: number, kneeBend: number): { mid: Vec3; end: Vec3 } {
  const tx = Math.sin(outAngle) * Math.cos(fwdAngle);
  const ty = Math.cos(outAngle) * Math.cos(fwdAngle);
  const tz = Math.sin(fwdAngle);
  const mid = v3(hip.x + tx * thighLen, hip.y + ty * thighLen, hip.z + tz * thighLen);

  // Shin folds backward (-z) when knee bends
  const sx = Math.sin(outAngle * 0.6) * Math.cos(fwdAngle - kneeBend);
  const sy = Math.cos(outAngle * 0.6) * Math.cos(fwdAngle - kneeBend);
  const sz = Math.sin(fwdAngle - kneeBend);
  const end = v3(mid.x + sx * shinLen, mid.y + sy * shinLen, mid.z + sz * shinLen);
  return { mid, end };
}

/**
 * Evaluates full-body 3D joint positions in normalized units (~ -1..1 horizontally, 0..2 vertically downward from crown).
 * `t` is loop progress in [0, 1).
 */
export function evaluateEmotePose(emote: EmoteId, t: number): RigPose {
  const w1 = Math.sin(t * TAU);
  const w2 = Math.sin(t * TAU * 2);
  const c1 = Math.cos(t * TAU);
  const bounce = Math.abs(Math.sin(t * TAU * 2));
  // Smooth pulse [0..1..0]
  const pulse = 0.5 - 0.5 * Math.cos(t * TAU);

  // Base torso posture defaults
  let hipY = 1.02;
  let hipX = 0;
  let hipZ = 0;
  let torsoLeanX = 0;
  let torsoLeanZ = 0;
  let torsoTwist = 0; // +/- horizontal shoulder offset in z/x

  // Right arm (viewer's right, character's left or symmetric: let +x = right side of screen)
  let rOut = 0.16;
  let rFwd = 0.08;
  let rBend = 0.25;
  let rForeIn = -0.08;

  // Left arm (-x)
  let lOut = -0.16;
  let lFwd = 0.08;
  let lBend = 0.25;
  let lForeIn = 0.08;

  // Legs
  let rLegOut = 0.08;
  let rLegFwd = 0.02;
  let rKnee = 0.08;

  let lLegOut = -0.08;
  let lLegFwd = -0.02;
  let lKnee = 0.08;

  let headOffsetX = 0;
  let headOffsetY = 0;
  let coinArc = 0;
  let coinSpinDeg = 0;
  let cardLift = 0;
  let spinDeg = 0;

  switch (emote) {
    case "victory": {
      // PUBG Victory bounce: hip hop groove + alternating overhead fist pumps + knee bounce
      hipY = 1.02 + bounce * 0.06;
      hipX = w1 * 0.04;
      torsoLeanX = -w1 * 0.03;
      torsoTwist = w1 * 0.04;
      rOut = 1.85 + Math.max(0, w1) * 0.7;
      rFwd = 0.35 + bounce * 0.2;
      rBend = 0.95;
      rForeIn = -0.35;
      lOut = -1.85 - Math.max(0, -w1) * 0.7;
      lFwd = 0.35 + bounce * 0.2;
      lBend = 0.95;
      lForeIn = 0.35;
      rLegOut = 0.14 + bounce * 0.06;
      lLegOut = -0.14 - bounce * 0.06;
      rKnee = 0.16 + bounce * 0.28;
      lKnee = 0.16 + bounce * 0.28;
      rLegFwd = w1 * 0.18;
      lLegFwd = -w1 * 0.18;
      headOffsetX = -w1 * 0.015;
      break;
    }
    case "dab": {
      // Sharp PUBG Dab: hit the dab pose cleanly and groove on beat
      const hit = Math.min(1, Math.sin(t * Math.PI) * 1.6);
      hipY = 1.03 + hit * 0.07;
      hipX = -hit * 0.05;
      torsoLeanX = hit * 0.06;
      torsoLeanZ = hit * 0.05;
      // Right arm extended straight diagonal up-right, left arm tucked sharply across brow
      rOut = lerp(0.25, 2.38, hit);
      rFwd = lerp(0.1, 0.18, hit);
      rBend = lerp(0.3, 0.04, hit);
      rForeIn = 0;
      lOut = lerp(-0.25, -1.15, hit);
      lFwd = lerp(0.1, 0.45, hit);
      lBend = lerp(0.3, 0.55, hit);
      lForeIn = lerp(0.1, 2.25, hit);
      rLegOut = lerp(0.08, 0.22, hit);
      lLegOut = lerp(-0.08, -0.2, hit);
      rKnee = lerp(0.08, 0.35, hit);
      lKnee = lerp(0.08, 0.2, hit);
      headOffsetY = hit * 0.05;
      headOffsetX = -hit * 0.035;
      break;
    }
    case "taunt": {
      // "Come at me" wide PUBG taunt: deep knee bend, both arms thrown open with inviting forearm flick
      hipY = 1.06 + bounce * 0.04;
      torsoLeanZ = 0.05 + pulse * 0.04;
      torsoLeanX = w1 * 0.03;
      rOut = 1.45 + pulse * 0.32;
      rFwd = 0.32 + w2 * 0.14;
      rBend = 0.65 - pulse * 0.25;
      rForeIn = 0.25;
      lOut = -1.45 - pulse * 0.32;
      lFwd = 0.32 - w2 * 0.14;
      lBend = 0.65 - pulse * 0.25;
      lForeIn = -0.25;
      rLegOut = 0.28;
      lLegOut = -0.28;
      rKnee = 0.34 + bounce * 0.14;
      lKnee = 0.34 + bounce * 0.14;
      break;
    }
    case "disco": {
      // Disco Fever: high Saturday-night finger point + low hip hand + footwork twist
      const swap = c1 >= 0 ? 1 : -1;
      hipY = 1.02 + bounce * 0.05;
      hipX = w1 * 0.06;
      torsoTwist = w1 * 0.07;
      torsoLeanX = -w1 * 0.05;
      if (swap > 0) {
        rOut = 2.55 + w2 * 0.15;
        rFwd = 0.35;
        rBend = 0.18;
        lOut = -0.45;
        lFwd = 0.45;
        lBend = 1.15;
        lForeIn = 0.55;
      } else {
        lOut = -2.55 - w2 * 0.15;
        lFwd = 0.35;
        lBend = 0.18;
        rOut = 0.45;
        rFwd = 0.45;
        rBend = 1.15;
        rForeIn = -0.55;
      }
      rLegOut = 0.15 + Math.max(0, w1) * 0.14;
      lLegOut = -0.15 - Math.max(0, -w1) * 0.14;
      rKnee = Math.max(0, -w1) * 0.42 + 0.1;
      lKnee = Math.max(0, w1) * 0.42 + 0.1;
      rLegFwd = w1 * 0.24;
      lLegFwd = -w1 * 0.24;
      break;
    }
    case "kick": {
      // Martial Dragon Kick: crouch windup -> snap high side kick -> guard recover
      const k = Math.max(0, Math.sin(t * TAU));
      const snap = Math.pow(k, 0.75);
      hipY = 1.03 - snap * 0.05;
      torsoLeanX = -snap * 0.09;
      // Right leg snaps out high!
      rLegOut = 0.12 + snap * 1.18;
      rLegFwd = snap * 0.45;
      rKnee = (1 - snap) * 0.55 + 0.06;
      lLegOut = -0.14;
      lKnee = 0.18 + (1 - snap) * 0.15;
      // Guard arms
      rOut = lerp(0.55, 1.15, snap);
      rFwd = 0.65;
      rBend = lerp(1.5, 0.85, snap);
      lOut = lerp(-0.65, -1.65, snap);
      lFwd = 0.45;
      lBend = lerp(1.4, 0.2, snap);
      break;
    }
    case "salute": {
      // Respectful crisp PUBG military salute
      const hold = Math.min(1, Math.sin(t * Math.PI) * 2.2);
      hipY = 1.01;
      torsoLeanZ = -hold * 0.02;
      // Right hand snaps cleanly up to brow
      rOut = lerp(0.16, 1.25, hold);
      rFwd = lerp(0.08, 0.48, hold);
      rBend = lerp(0.25, 1.55, hold);
      rForeIn = lerp(-0.08, -1.35, hold);
      // Left arm straight down at attention
      lOut = -0.12;
      lFwd = 0.04;
      lBend = 0.12;
      rLegOut = 0.06;
      lLegOut = -0.06;
      break;
    }
    case "boss": {
      // Boss Swagger: hip cocked, both arms crossed tight across chest, subtle confident head nod
      const breathe = 0.5 + 0.5 * w1;
      hipY = 1.02 + breathe * 0.015;
      hipX = -0.035;
      torsoLeanX = 0.025;
      rOut = 0.42;
      rFwd = 0.65;
      rBend = 1.45;
      rForeIn = -1.35;
      lOut = -0.42;
      lFwd = 0.72;
      lBend = 1.45;
      lForeIn = 1.35;
      rLegOut = 0.11;
      lLegOut = -0.09;
      lKnee = 0.16;
      headOffsetY = w2 * 0.012;
      break;
    }
    case "drop": {
      // Athletic Freeze / Low Tactical Slide (top-right tile in user's screenshot 1)
      const crouch = Math.min(1, Math.sin(t * Math.PI) * 1.9);
      hipY = lerp(1.02, 1.32, crouch);
      hipX = -crouch * 0.04;
      torsoLeanZ = crouch * 0.08;
      torsoLeanX = crouch * 0.05;
      // Right leg extended side/out, left leg deeply bent
      rLegOut = lerp(0.1, 0.78, crouch);
      rKnee = lerp(0.08, 0.12, crouch);
      lLegOut = lerp(-0.1, -0.34, crouch);
      lKnee = lerp(0.08, 1.25, crouch);
      // Left arm extended to brace, right arm flared high behind
      lOut = lerp(-0.18, -1.25, crouch);
      lFwd = lerp(0.08, 0.25, crouch);
      lBend = 0.15;
      rOut = lerp(0.18, 2.35, crouch);
      rFwd = -0.15;
      rBend = 0.2;
      break;
    }
    case "cheer": {
      // Hyped Twin Sky Point (row 4 col 1 in user's screenshot 1)
      hipY = 1.02 + bounce * 0.055;
      hipX = w1 * 0.04;
      rOut = 2.45 + w2 * 0.14;
      rFwd = 0.25;
      rBend = 0.75 + w2 * 0.15;
      rForeIn = -0.45;
      lOut = -2.45 - w2 * 0.14;
      lFwd = 0.25;
      lBend = 0.75 - w2 * 0.15;
      lForeIn = 0.45;
      rLegOut = 0.16;
      lLegOut = -0.16;
      rKnee = 0.18 + bounce * 0.22;
      lKnee = 0.18 + bounce * 0.22;
      break;
    }
    case "wave": {
      // Friendly PUBG Lobby Greet / Wave
      hipY = 1.02 + pulse * 0.015;
      torsoLeanX = -0.02;
      rOut = 2.25 + w2 * 0.24;
      rFwd = 0.28;
      rBend = 0.85 + w2 * 0.35;
      rForeIn = -0.2 + w2 * 0.35;
      lOut = -0.18;
      lFwd = 0.08;
      lBend = 0.25;
      break;
    }
    case "cointoss": {
      // Choreographed thumb coin flip! Forearm winds down then snaps up tossing the coin, then catches it.
      const flick = Math.sin(t * TAU);
      hipY = 1.02 + Math.max(0, flick) * 0.02;
      torsoLeanX = -0.02;
      rOut = 0.55;
      rFwd = 0.65;
      rBend = 0.7 + Math.max(0, Math.sin(t * TAU)) * 0.55;
      rForeIn = -0.15;
      lOut = -0.22;
      lFwd = 0.12;
      lBend = 0.35;
      rLegOut = 0.1;
      lLegOut = -0.1;
      // Coin launches high during [0.2 .. 0.85]
      const flight = Math.max(0, Math.sin(Math.max(0, (t - 0.15) / 0.75) * Math.PI));
      coinArc = t >= 0.15 && t <= 0.9 ? flight : 0;
      coinSpinDeg = t * 1080;
      break;
    }
    case "cardtrick": {
      // Smooth dealer flourish showcasing the equipped Vault 40 card right in the raised right hand
      const flourish = 0.5 - 0.5 * Math.cos(t * TAU);
      hipY = 1.02 + flourish * 0.015;
      hipX = -0.02;
      rOut = lerp(0.45, 0.88, flourish);
      rFwd = lerp(0.45, 0.78, flourish);
      rBend = lerp(1.05, 0.68, flourish);
      rForeIn = lerp(-0.35, 0.1, flourish);
      lOut = -0.24;
      lFwd = 0.25;
      lBend = 0.75;
      lForeIn = 0.35;
      cardLift = flourish;
      break;
    }
    case "spin360": {
      // Full smooth 360 turntable show-off spin with stylish swagger step
      spinDeg = t * 360;
      hipY = 1.02 + bounce * 0.02;
      rOut = 0.36;
      rFwd = 0.25;
      rBend = 0.55;
      lOut = -0.36;
      lFwd = 0.25;
      lBend = 0.55;
      rLegOut = 0.11;
      lLegOut = -0.11;
      break;
    }
    case "idle":
    default: {
      // Combat-ready subtle breathing & weight shift
      hipY = 1.02 + pulse * 0.012;
      hipX = w1 * 0.012;
      rOut = 0.18 + pulse * 0.02;
      lOut = -0.18 - pulse * 0.02;
      rFwd = 0.12;
      lFwd = 0.12;
      rBend = 0.32;
      lBend = 0.32;
      rLegOut = 0.09;
      lLegOut = -0.09;
      rKnee = 0.08 + pulse * 0.02;
      lKnee = 0.08 + pulse * 0.02;
      break;
    }
  }

  const pelvis = v3(hipX, hipY, hipZ);
  const chest = v3(hipX + torsoLeanX, hipY - 0.36, hipZ + torsoLeanZ);
  const neck = v3(chest.x + torsoLeanX * 0.35, chest.y - 0.11, chest.z + torsoLeanZ * 0.2);
  const head = v3(neck.x + headOffsetX, neck.y - 0.14 + headOffsetY, neck.z + torsoLeanZ * 0.2);

  const lShoulder = v3(chest.x - 0.21, chest.y + 0.04, chest.z - torsoTwist);
  const rShoulder = v3(chest.x + 0.21, chest.y + 0.04, chest.z + torsoTwist);

  const lArm = armChain(lShoulder, 0.27, 0.25, lOut, lFwd, lBend, lForeIn);
  const rArm = armChain(rShoulder, 0.27, 0.25, rOut, rFwd, rBend, rForeIn);

  const lHip = v3(pelvis.x - 0.11, pelvis.y + 0.04, pelvis.z - torsoTwist * 0.3);
  const rHip = v3(pelvis.x + 0.11, pelvis.y + 0.04, pelvis.z + torsoTwist * 0.3);

  const lLeg = legChain(lHip, 0.38, 0.37, lLegOut, lLegFwd, lKnee);
  const rLeg = legChain(rHip, 0.38, 0.37, rLegOut, rLegFwd, rKnee);

  return {
    pelvis,
    chest,
    neck,
    head,
    lShoulder,
    lElbow: lArm.mid,
    lHand: lArm.end,
    rShoulder,
    rElbow: rArm.mid,
    rHand: rArm.end,
    lHip,
    lKnee: lLeg.mid,
    lFoot: lLeg.end,
    rHip,
    rKnee: rLeg.mid,
    rFoot: rLeg.end,
    coinArc,
    coinSpinDeg,
    cardLift,
    spinDeg,
  };
}

export interface ProjectedPoint {
  x: number;
  y: number;
  z: number;
  s: number;
}

/** Rotates a 3D joint around Y by `yawDeg` and projects onto SVG viewport `(width, height)`. */
export function projectPoint(p: Vec3, yawDeg: number, width: number, height: number): ProjectedPoint {
  const rad = (yawDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = p.x * cos + p.z * sin;
  const rz = -p.x * sin + p.z * cos;
  const camDist = 4.0;
  const scale = camDist / Math.max(1.5, camDist - rz);
  // Hero vertical center at y=0.95 maps cleanly inside [0..height]
  const unit = height * 0.48;
  return {
    x: width * 0.5 + rx * unit * scale,
    y: height * 0.08 + p.y * unit * scale,
    z: rz,
    s: scale,
  };
}

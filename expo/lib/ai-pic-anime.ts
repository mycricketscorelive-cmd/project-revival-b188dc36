import { type FigureId } from "@/lib/figures";

export type AiArtStyle = "game" | "casino" | "anime";

export function styleToFigureId(style: AiArtStyle): FigureId {
  if (style === "casino") return "lady";
  if (style === "anime") return "jack";
  return "ace";
}

function hashText(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Generates a detailed 512x512 cel-shaded anime character portrait in pure SVG (100% offline, zero network).
 */
export function buildOfflineAnimeCharacterSvg(prompt: string, style: AiArtStyle): string {
  const p = prompt.toLowerCase();
  const h = hashText(`${style}:${p}`);

  const isFem = /queen|lady|girl|woman|princess|empress|valkyrie/.test(p);
  const hasVisor = /cyber|neon|sniper|visor|tech|sci|futur/.test(p);
  const hasHood = /ninja|hood|assassin|shadow|rogue/.test(p);
  const hasCrown = /royal|king|queen|crown|empress|lord/.test(p);

  const hairColors = ["#1c192b", "#2d1a1e", "#d7dde8", "#5a1a28", "#102838", "#3d2618"];
  const hair =
    /silver|white|snow|ice/.test(p)
      ? "#dfe5ef"
      : /gold|blonde/.test(p)
        ? "#e7be5d"
        : /red|crimson|ruby/.test(p)
          ? "#8b1e2d"
          : /blue|cyan|neon/.test(p)
            ? "#206896"
            : hairColors[h % hairColors.length]!;

  const eyeColor =
    style === "anime" || /cyan|neon|cyber/.test(p)
      ? "#38bdf8"
      : style === "casino"
        ? "#eab308"
        : "#34d399";

  const jacketTop =
    /gold/.test(p)
      ? "#3b2c12"
      : /red|crimson|velvet|queen/.test(p)
        ? "#5b131d"
        : /blue|cyan|cyber/.test(p)
          ? "#13293d"
          : style === "casino"
            ? "#55121c"
            : style === "anime"
              ? "#152b3d"
              : "#182825";

  const trim =
    style === "anime" && hasVisor ? "#38bdf8" : "#e6be5a";

  const bgTop =
    style === "casino" ? "#3b0c15" : style === "anime" ? "#0d1f36" : "#0b241d";
  const bgBot = "#070b0e";

  const skin = isFem ? "#f5d3bc" : "#ecc1a4";
  const skinShadow = isFem ? "#deb396" : "#cfa183";

  const hairBack = hasHood
    ? `<path d="M126,285 Q122,102 256,84 Q390,102 386,285 L368,370 L144,370 Z" fill="#171b24" stroke="${trim}" stroke-width="3"/>`
    : isFem
      ? `<path d="M148,175 Q138,325 128,425 L384,425 Q374,325 364,175 Q340,94 256,94 Q172,94 148,175 Z" fill="${hair}"/>`
      : `<path d="M164,168 Q166,100 256,98 Q346,100 348,168 Q346,245 325,270 L187,270 Q166,245 164,168 Z" fill="${hair}"/>`;

  const crownSvg = hasCrown
    ? `<polygon points="196,120 212,78 236,104 256,66 276,104 300,78 316,120" fill="${trim}" stroke="#fff4c4" stroke-width="2.5"/>`
    : "";

  const eyesSvg = hasVisor
    ? `<g>
        <rect x="184" y="206" width="144" height="34" rx="14" fill="#09131d" stroke="${trim}" stroke-width="3"/>
        <rect x="196" y="216" width="120" height="8" rx="4" fill="${eyeColor}" opacity="0.9"/>
        <line x1="204" y1="216" x2="236" y2="234" stroke="#ffffff" stroke-width="2" opacity="0.5"/>
      </g>`
    : `<g>
        <!-- Left & Right Cel-Shaded Anime Eyes -->
        <ellipse cx="216" cy="224" rx="22" ry="15" fill="#ffffff"/>
        <ellipse cx="296" cy="224" rx="22" ry="15" fill="#ffffff"/>
        <circle cx="218" cy="224" r="12" fill="${eyeColor}"/>
        <circle cx="294" cy="224" r="12" fill="${eyeColor}"/>
        <circle cx="218" cy="224" r="6" fill="#0b1016"/>
        <circle cx="294" cy="224" r="6" fill="#0b1016"/>
        <circle cx="213" cy="218" r="4" fill="#ffffff"/>
        <circle cx="289" cy="218" r="4" fill="#ffffff"/>
        <circle cx="223" cy="229" r="2" fill="#ffffff" opacity="0.8"/>
        <circle cx="299" cy="229" r="2" fill="#ffffff" opacity="0.8"/>
        <!-- Sharp Upper Lashes & Brows -->
        <path d="M192,216 Q216,204 238,218" fill="none" stroke="#11131a" stroke-width="5" stroke-linecap="round"/>
        <path d="M274,218 Q296,204 320,216" fill="none" stroke="#11131a" stroke-width="5" stroke-linecap="round"/>
        <path d="M193,198 Q216,190 237,199" fill="none" stroke="${hair}" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M275,199 Q296,190 319,198" fill="none" stroke="${hair}" stroke-width="4.5" stroke-linecap="round"/>
      </g>`;

  const bangsSvg = hasHood
    ? `<path d="M168,175 Q214,132 256,162 Q298,132 344,175 Q315,134 256,132 Q197,134 168,175 Z" fill="${hair}"/>`
    : `<path d="M162,196 Q178,108 256,104 Q334,108 350,196 Q326,144 294,166 Q268,132 248,174 Q220,136 196,172 Q178,154 162,196 Z" fill="${hair}"/>
       <path d="M188,142 Q256,116 324,142" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.22"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bgTop}"/>
      <stop offset="100%" stop-color="${bgBot}"/>
    </linearGradient>
    <radialGradient id="aura" cx="50%" cy="42%" r="48%">
      <stop offset="0%" stop-color="${trim}" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="${trim}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="suit" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${jacketTop}"/>
      <stop offset="100%" stop-color="#0d1117"/>
    </linearGradient>
  </defs>

  <rect width="512" height="512" fill="url(#bg)"/>
  <circle cx="256" cy="215" r="210" fill="url(#aura)"/>

  <!-- Background Sparkles -->
  <circle cx="96" cy="118" r="3" fill="${trim}" opacity="0.6"/>
  <circle cx="418" cy="134" r="3.5" fill="${trim}" opacity="0.5"/>
  <circle cx="404" cy="306" r="2.5" fill="#ffffff" opacity="0.45"/>

  ${hairBack}

  <!-- Tailored Shoulders, Jacket & Lapels -->
  <path d="M62,512 L106,368 Q138,334 214,326 L298,326 Q374,334 406,368 L450,512 Z" fill="url(#suit)" stroke="${trim}" stroke-width="3"/>
  <polygon points="214,326 298,326 256,442" fill="#f7f2e8"/>
  <polygon points="244,344 268,344 262,430 256,442 250,430" fill="${trim}"/>
  <polygon points="186,332 214,326 244,412 204,404" fill="#11161d" stroke="${trim}" stroke-width="2"/>
  <polygon points="326,332 298,326 268,412 308,404" fill="#11161d" stroke="${trim}" stroke-width="2"/>

  <!-- Neck & Chin Shadow -->
  <path d="M226,282 L226,342 Q256,356 286,342 L286,282 Z" fill="${skinShadow}"/>

  <!-- Sculpted Anime Face -->
  <path d="M174,174 Q174,254 202,290 Q230,318 256,320 Q282,318 310,290 Q338,254 338,174 Q334,116 256,116 Q178,116 174,174 Z" fill="${skin}"/>
  <ellipse cx="196" cy="252" rx="14" ry="7" fill="#e9847e" opacity="0.24"/>
  <ellipse cx="316" cy="252" rx="14" ry="7" fill="#e9847e" opacity="0.24"/>

  ${eyesSvg}

  <!-- Nose & Confident Expression -->
  <path d="M254,238 L251,256 L259,259" fill="none" stroke="${skinShadow}" stroke-width="3" stroke-linecap="round"/>
  <path d="M236,278 Q256,288 278,275" fill="none" stroke="#8a4c42" stroke-width="3.5" stroke-linecap="round"/>

  ${bangsSvg}
  ${crownSvg}
</svg>`;
}

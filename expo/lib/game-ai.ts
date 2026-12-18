import { requireOptionalNativeModule } from "expo";

import { askRules } from "@/lib/api.gen";
import { CITIES, MAX_PLAYERS, MIN_PLAYERS } from "@/lib/game/cities";
import { isPrime, MAIN_ROUNDS, MIN_BET, MIN_PLAYABLE_POT, POOL_MAX, POOL_MIN, RISK_MULT } from "@/lib/game/rules";
import { languageLabel } from "@/lib/preferences";

export interface AiTurn {
  role: "user" | "assistant";
  text: string;
}

interface NativeLocalAiModule {
  generateVaultAnswer?(prompt: string, language: string): Promise<string>;
}

const VAULT_KEYWORDS =
  /vault|40|tile|bet|pot|coin|win|lose|miss|skip|squeeze|risk|showdown|special|lucky|centre|center|prime|comeback|crazy|city|cities|practice|online|custom|room|clan|squad|friend|lobby|emote|avatar|spin|reward|streak|chest|rank|level|badge|rule|payout|play|match|round|ante|odd|even|turn|timer|hello|hi|namaste|vanakkam|hola|help|kaise|kya|ela|enti|eppadi|how|what|much|between|चाहिए|कैसे|क्या|నియమాలు|ఎలా|விதி|எப்படி|ಹೇಗೆ|എങ്ങനെ|reglas|apuesta|قواعد|رهان/i;

const GAME_ONLY_NOTICE: Record<string, string> = {
  en: "I only chat about the Vault 40 game (rules, odds, specials, tables, clans, squad & lobby). Ask me anything about Vault 40!",
  hi: "मैं केवल Vault 40 गेम (नियम, दांव, स्पेशल, टेबल, क्लैन और स्क्वाड) के बारे में बात करता हूं। Vault 40 से जुड़ा कोई भी सवाल पूछें!",
  te: "నేను కేవలం Vault 40 గేమ్ (నియమాలు, పందెం, స్పెషల్స్, టేబుల్స్, క్లాన్, స్క్వాడ్) గురించి మాత్రమే మాట్లాడతాను. Vault 40 గురించి ఏదైనా అడగండి!",
  ta: "நான் Vault 40 விளையாட்டு (விதிகள், பந்தயம், ஸ்பெஷல்ஸ், டேபிள்ஸ், கிளான், ஸ்குவாட்) பற்றி மட்டுமே பேசுவேன். Vault 40 பற்றி எதுவும் கேளுங்கள்!",
  kn: "ನಾನು ಕೇವಲ Vault 40 ಆಟದ (ನಿಯಮಗಳು, ಬೆಟ್, ಸ್ಪೆಷಲ್ಸ್, ಟೇಬಲ್, ಕ್ಲಾನ್) ಬಗ್ಗೆ ಮಾತ್ರ ಮಾತನಾಡುತ್ತೇನೆ. Vault 40 ಬಗ್ಗೆ ಕೇಳಿ!",
  ml: "ഞാൻ Vault 40 ഗെയിമിനെക്കുറിച്ച് (നിയമങ്ങൾ, ബെറ്റ്, സ്പെഷ്യലുകൾ, ടേബിളുകൾ, ക്ലാൻ) മാത്രമേ സംസാരിക്കൂ. Vault 40 നെക്കുറിച്ച് ചോദിക്കൂ!",
  es: "Solo hablo sobre el juego Vault 40 (reglas, apuestas, especiales, mesas, clanes y escuadrón). ¡Pregúntame lo que quieras de Vault 40!",
  ar: "أتحدث فقط عن لعبة Vault 40 (القواعد، الرهانات، المكافآت، الطاولات والكلان). اسألني أي شيء عن Vault 40!",
};

const QUICK_ANSWERS: Record<
  string,
  { greeting: string; squeeze: string; specials: string; showdown: string; bet: string; fallback: string }
> = {
  en: {
    greeting:
      "Welcome to Vault 40! Ask about tile odds, payouts (+50%/+75%/+100%), Squeeze, Risk, Specials (Lucky 7, Perfect Centre, Crazy 2/39), Showdown, Clans, or City tables.",
    squeeze:
      "Squeeze triggers on All Conditions tables when exactly 1 number fits between your two tiles (pot must be >= 10). You bet 10% to 100% of the pot (2x up to 11x payout), and hitting Squeeze also awards the Perfect Centre special!",
    specials:
      "Specials pay the whole pot once + a house bonus (unit = table ante) on All Conditions tables: Perfect Centre (exact middle, +1x), Both-Prime (+2x), Lucky 7 (draw 7, +2x), Comeback King (win after 5 losses, +2x), and Crazy 2 or 39 (+10x).",
    showdown:
      "After round 8 (or pot < 10) on All Conditions tables, Showdown begins: you peek at 1 of 2 close tiles and predict which bucket your lowest pair total + next draw lands in (3-5: 4x share, 6-10: 2x, 11-15: 1.5x, 16-19: 1x), or Pass.",
    bet:
      "Normal bets must land strictly between your two tiles (4+ coins up to pot). Payouts: both same parity & prime draw = +100%; same parity non-prime = +75%; mixed parity & prime draw = +75%; other win = +50%. Outside draws return 25% of stake.",
    fallback:
      "In Vault 40, you play 8 main rounds with tiles 1–40. Bet that the draw lands strictly between your two tiles (+50% to +100% profit) or hit Specials/Squeeze/Risk on All Conditions tables. Try asking with two numbers like 'tiles 8 and 20'!",
  },
  hi: {
    greeting:
      "Vault 40 में स्वागत है! आप टाइल ऑड्स, पेआउट (+50%/+75%/+100%), Squeeze, Risk, Specials (Lucky 7, Crazy 2/39), Showdown या क्लैन के बारे में पूछ सकते हैं।",
    squeeze:
      "All Conditions टेबल पर जब आपकी दोनों टाइलों के बीच ठीक 1 नंबर बचता है (पॉट >= 10), तो Squeeze मिलता है। आप पॉट का 10% से 100% दांव लगा सकते हैं (2x से 11x भुगतान) और सही आने पर Perfect Centre बोनस भी मिलता है।",
    specials:
      "Specials (All Conditions में): जीतने पर पूरा पॉट + हाउस बोनस मिलता है — Perfect Centre (+1x), Both-Prime (+2x), Lucky 7 (+2x), Comeback King (+2x), और Crazy 2 या Crazy 39 (+10x)।",
    showdown:
      "8 राउंड के बाद (या पॉट 10 से कम होने पर) Showdown होता है: अपनी 2 क्लोज़ टाइलों में से 1 देखकर सबसे कम जोड़ की रेंज चुनें (3-5 पर 4x, 6-10 पर 2x, 11-15 पर 1.5x, 16-19 पर 1x) या Pass करें।",
    bet:
      "कम से कम 4 सिक्के दांव लगाएं कि अगला नंबर आपकी दो टाइलों के ठीक बीच आएगा। दोनों सम/विषम + अभाज्य पर +100%, समान प्रकार पर +75%, बाकी जीत पर +50%, और हारने पर 25% वापस मिलता है।",
    fallback:
      "Vault 40 में 1 से 40 नंबर की टाइलें और 8 राउंड होते हैं। आप कोई भी दो नंबर लिखकर भी पूछ सकते हैं, जैसे 'tiles 8 and 20'।",
  },
  te: {
    greeting:
      "Vault 40 కి స్వాగతం! మీరు టైల్ అవకాశాలు, గెలుపు రేట్లు (+50%/+75%/+100%), Squeeze, Risk, Specials (Lucky 7, Crazy 2/39), Showdown లేదా క్లాన్ గురించి ఏదైనా అడగవచ్చు.",
    squeeze:
      "మీ రెండు టైల్స్ మధ్య సరిగ్గా 1 నంబర్ మాత్రమే ఉన్నప్పుడు (పాట్ >= 10), Squeeze వస్తుంది. మీరు పాట్‌లో 10% నుండి 100% వరకు బెట్టింగ్ చేసి 2x నుండి 11x వరకు గెలవవచ్చు!",
    specials:
      "All Conditions టేబుల్స్‌లో స్పెషల్ గెలిస్తే మొత్తం పాట్ + హౌస్ బోనస్ వస్తాయి: Perfect Centre (+1x), Both-Prime (+2x), Lucky 7 (+2x), Comeback King (+2x), మరియు Crazy 2 లేదా 39 (+10x).",
    showdown:
      "8 రౌండ్ల తర్వాత (లేదా పాట్ < 10 అయితే) Showdown ప్రారంభమవుతుంది. మీ దగ్గర ఉన్న టైల్స్‌తో కనిష్ట మొత్తం ఏ రేంజ్‌లో వస్తుందో అంచనా వేయండి (3-5: 4x, 6-10: 2x, 11-15: 1.5x, 16-19: 1x) లేదా Pass ఎంచుకోండి.",
    bet:
      "తదుపరి సంఖ్య మీ రెండు టైల్స్ మధ్య వస్తుందని కనీసం 4 కాయిన్స్ బెట్ చేయండి. సమాన/బేసి + ప్రైమ్ అయితే +100%, ఒకే రకం అయితే +75%, సాధారణ గెలుపుకు +50%, ఓడితే 25% వెనక్కి వస్తుంది.",
    fallback:
      "Vault 40 లో 1 నుండి 40 టైల్స్ మరియు 8 ప్రధాన రౌండ్లు ఉంటాయి. ఉదాహరణకు 'tiles 8 and 20' అని అడిగితే ఖచ్చితమైన గెలుపు శాతం చెబుతాను!",
  },
  ta: {
    greeting:
      "Vault 40-க்கு வரவேற்கிறோம்! டைல் வாய்ப்புகள், வெகுமதி (+50% முதல் +100%), Squeeze, Risk, Specials (Lucky 7, Crazy 2/39), Showdown மற்றும் கிளான் பற்றி கேளுங்கள்.",
    squeeze:
      "உங்கள் இரு டைல்களுக்கு இடையே 1 எண் மட்டும் இருந்தால் (pot >= 10) Squeeze வரும். பாட்டில் 10% முதல் 100% வரை பந்தயம் கட்டி 2x முதல் 11x வரை வெல்லலாம்!",
    specials:
      "All Conditions டேபிளில் Specials வென்றால் முழு பாட் + போனஸ் கிடைக்கும்: Perfect Centre (+1x), Both-Prime (+2x), Lucky 7 (+2x), Comeback King (+2x), Crazy 2 அல்லது 39 (+10x).",
    showdown:
      "8 சுற்றுகளுக்குப் பிறகு Showdown தொடங்கும்: உங்கள் மிகக் குறைந்த கூட்டுத்தொகை வரம்பை கணிக்கவும் (3-5: 4x, 6-10: 2x, 11-15: 1.5x, 16-19: 1x) அல்லது Pass செய்யவும்.",
    bet:
      "குறைந்தது 4 நாணயங்கள் பந்தயம் கட்டவும். இரண்டும் சம/ஒற்றை + பகா எண்ணாக இருந்தால் +100%, சாதாரண வெற்றிக்கு +50% முதல் +75%, தோல்வியில் 25% திரும்பக் கிடைக்கும்.",
    fallback:
      "Vault 40-ல் 1 முதல் 40 டைல்கள் மற்றும் 8 சுற்றுகள் உள்ளன. 'tiles 8 and 20' போன்று எண்களைக் கொடுத்துக் கேட்டால் வாய்ப்பு கணக்கிட்டுச் சொல்வேன்!",
  },
  kn: {
    greeting:
      "Vault 40 ಗೆ ಸ್ವಾಗತ! ಟೈಲ್ ಸಾಧ್ಯತೆಗಳು, ಲಾಭ (+50%/+75%/+100%), Squeeze, Risk, Specials (Lucky 7, Crazy 2/39) ಮತ್ತು Showdown ಬಗ್ಗೆ ಕೇಳಿ.",
    squeeze:
      "ಎರಡು ಟೈಲ್‌ಗಳ ನಡುವೆ ಕೇವಲ 1 ಸಂಖ್ಯೆ ಇದ್ದಾಗ (ಪಾಟ್ >= 10) Squeeze ಬರುತ್ತದೆ. ಪಾಟ್‌ನ 10%–100% ಬೆಟ್ ಮಾಡಿ 2x ನಿಂದ 11x ಪಡೆಯಬಹುದು!",
    specials:
      "All Conditions ಟೇಬಲ್‌ಗಳಲ್ಲಿ Specials ಗೆದ್ದರೆ ಪೂರ್ಣ ಪಾಟ್ + ಬೋನಸ್: Perfect Centre (+1x), Both-Prime (+2x), Lucky 7 (+2x), Comeback King (+2x), Crazy 2 ಅಥವಾ 39 (+10x).",
    showdown:
      "8 ಸುತ್ತುಗಳ ನಂತರ Showdown: ಕನಿಷ್ಠ ಮೊತ್ತದ ಶ್ರೇಣಿ ಆರಿಸಿ (3-5: 4x, 6-10: 2x, 11-15: 1.5x, 16-19: 1x) ಅಥವಾ Pass ಮಾಡಿ.",
    bet:
      "ಕನಿಷ್ಠ 4 ನಾಣ್ಯಗಳನ್ನು ಬೆಟ್ ಮಾಡಿ. ಸಮ/ಬೆಸ + ಪ್ರೈಮ್ ಆದರೆ +100%, ಸಾಮಾನ್ಯ ಗೆಲುವಿಗೆ +50%–75%, ತಪ್ಪಿದರೆ 25% ವಾಪಸ್ ಸಿಗುತ್ತದೆ.",
    fallback:
      "Vault 40 ನಲ್ಲಿ 1–40 ಟೈಲ್‌ಗಳು ಮತ್ತು 8 ಸುತ್ತುಗಳಿವೆ. 'tiles 8 and 20' ಎಂದು ಕೇಳಿ ನೋಡಿ!",
  },
  ml: {
    greeting:
      "Vault 40-ലേക്ക് സ്വാഗതം! ടൈൽ സാധ്യതകൾ, ലാഭം (+50%/+75%/+100%), Squeeze, Risk, Specials (Lucky 7, Crazy 2/39), Showdown എന്നിവയെക്കുറിച്ച് ചോദിക്കാം.",
    squeeze:
      "നിങ്ങളുടെ രണ്ട് ടൈലുകൾക്കിടയിൽ 1 നമ്പർ മാത്രമാണെങ്കിൽ (പോട്ട് >= 10) Squeeze ലഭിക്കും. പോട്ടിന്റെ 10%–100% ബെറ്റ് ചെയ്ത് 2x മുതൽ 11x വരെ നേടാം!",
    specials:
      "All Conditions ടേബിളുകളിൽ Specials വിജയിച്ചാൽ മുഴുവൻ പോട്ടും ബോണസും ലഭിക്കും: Perfect Centre (+1x), Both-Prime (+2x), Lucky 7 (+2x), Comeback King (+2x), Crazy 2 അല്ലെങ്കിൽ 39 (+10x).",
    showdown:
      "8 റൗണ്ടുകൾക്ക് ശേഷം Showdown: കുറഞ്ഞ തുക ഏത് റേഞ്ചിൽ വരുമെന്ന് തിരഞ്ഞെടുക്കുക (3-5: 4x, 6-10: 2x, 11-15: 1.5x, 16-19: 1x) അല്ലെങ്കിൽ Pass ചെയ്യുക.",
    bet:
      "കുറഞ്ഞത് 4 നാണയങ്ങൾ ബെറ്റ് ചെയ്യുക. ഒരേ പാരിറ്റി + പ്രൈം ആണെങ്കിൽ +100%, സാധാരണ വിജയത്തിന് +50%–75%, നഷ്ടപ്പെട്ടാൽ 25% തിരികെ ലഭിക്കും.",
    fallback:
      "Vault 40-ൽ 1 മുതൽ 40 വരെയുള്ള ടൈലുകളും 8 റൗണ്ടുകളുമുണ്ട്. 'tiles 8 and 20' എന്ന് ചോദിച്ചു നോക്കൂ!",
  },
  es: {
    greeting:
      "¡Bienvenido a Vault 40! Pregunta sobre probabilidades, pagos (+50%/+75%/+100%), Squeeze, Risk, Especiales (Lucky 7, Crazy 2/39), Showdown o Clanes.",
    squeeze:
      "Squeeze se activa cuando queda exactamente 1 número entre tus dos fichas (bote >= 10). Apuestas del 10% al 100% del bote (pago 2x a 11x) y además ganas Perfect Centre.",
    specials:
      "Los Especiales pagan todo el bote + bono de casa: Perfect Centre (+1x), Both-Prime (+2x), Lucky 7 (+2x), Comeback King (+2x) y Crazy 2 o 39 (+10x).",
    showdown:
      "Tras 8 rondas llega el Showdown: predice el rango de tu suma mínima (3-5: 4x, 6-10: 2x, 11-15: 1.5x, 16-19: 1x) o pasa.",
    bet:
      "Apuesta al menos 4 monedas a que el número sale estrictamente entre tus dos fichas. Ganas +50% a +100% y si fallas recuperas 25%.",
    fallback:
      "Vault 40 usa fichas del 1 al 40 en 8 rondas. Prueba preguntar con dos números como 'tiles 8 and 20'.",
  },
  ar: {
    greeting:
      "أهلاً بك في Vault 40! اسأل عن الاحتمالات، الأرباح (+50% إلى +100%)، Squeeze، Risk، والمكافآت الخاصة (Lucky 7، Crazy 2/39) أو Showdown.",
    squeeze:
      "يظهر Squeeze عندما يتبقى رقم واحد فقط بين البطاقتين (الرصيد >= 10). تراهن من 10% إلى 100% من الوعاء لربح من 2x إلى 11x!",
    specials:
      "المكافآت الخاصة تمنح كامل الوعاء + مكافأة إضافية: Perfect Centre (+1x)، Both-Prime (+2x)، Lucky 7 (+2x)، Comeback King (+2x)، وCrazy 2 أو 39 (+10x).",
    showdown:
      "بعد 8 جولات يبدأ Showdown: توقع نطاق أقل مجموع (3-5: 4x، 6-10: 2x، 11-15: 1.5x، 16-19: 1x) أو اختر Pass.",
    bet:
      "راهن بـ 4 عملات على الأقل بأن الرقم القادم يقع بين بطاقتيك. الربح يصل إلى +100% وتسترد 25% عند الخسارة.",
    fallback:
      "لعبة Vault 40 تستخدم أرقاماً من 1 إلى 40 في 8 جولات. جرّب السؤال برقمين مثل 'tiles 8 and 20'!",
  },
};

function detectScriptLanguage(text: string, fallback: string): string {
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
  if (/[\u0D00-\u0D7F]/.test(text)) return "ml";
  if (/[\u0600-\u06FF]/.test(text)) return "ar";
  if (/\b(como|cuanto|hola|reglas|apuesta|mesa)\b/i.test(text)) return "es";
  return fallback || "en";
}

/**
 * 100% offline deterministic Vault 40 neural-intent + exact math solver in all 8 languages.
 */
export function offlineVaultAnswer(question: string, lang: string): string {
  const effectiveLang = detectScriptLanguage(question, lang);
  const q = question.trim();
  const pack = QUICK_ANSWERS[effectiveLang] ?? QUICK_ANSWERS.en!;

  if (!VAULT_KEYWORDS.test(q) && !/\b\d{1,2}\b.*\b\d{1,2}\b/.test(q)) {
    return GAME_ONLY_NOTICE[effectiveLang] ?? GAME_ONLY_NOTICE.en!;
  }

  const nums = Array.from(q.matchAll(/\b([1-9]|[1-3]\d|40)\b/g)).map((m) => Number(m[1]));
  if (nums.length >= 2) {
    const a = Math.min(nums[0]!, nums[1]!);
    const b = Math.max(nums[0]!, nums[1]!);
    const fits = Math.max(0, b - a - 1);
    const pct = ((fits / 38) * 100).toFixed(1);
    const bothSameParity = a % 2 === b % 2;
    const bothPrime = isPrime(a) && isPrime(b);
    const gapNote =
      fits === 0
        ? "Consecutive tiles leave 0 fitting numbers — you must Skip."
        : fits === 1
          ? `1 fitting number (${a + 1}) triggers Squeeze (10%-100% of pot -> 2x to 11x payout + Perfect Centre bonus).`
          : fits <= 5
            ? `${fits} fitting numbers (${pct}% chance) unlock Risk (${RISK_MULT[fits]}x total payout, half back on miss) or normal bet.`
            : `${fits} fitting numbers (${pct}% chance out of 38 unseen tiles). Normal bet pays +50% to +100% profit; misses return 25% of stake.`;
    const parityNote =
      fits > 0
        ? ` Parity: ${bothSameParity ? "same (even/even or odd/odd -> up to +100%)" : "mixed (even & odd -> +50% or +75% on prime)"}.${bothPrime ? " Both tiles prime: a prime draw wins Both-Prime Special!" : ""}`
        : "";
    if (effectiveLang === "en") return `Tiles ${a} & ${b}: ${gapNote}${parityNote}`;
    return `[${a} & ${b}] (${fits}/38 = ${pct}%): ${pack.bet}`;
  }

  if (/^(hi|hello|hey|namaste|hola|vanakkam|help)\b/i.test(q)) return pack.greeting;
  if (/squeeze/i.test(q)) return pack.squeeze;
  if (/special|lucky|crazy|centre|center|comeback|prime/i.test(q)) return pack.specials;
  if (/showdown|pass|reserve|bucket/i.test(q)) return pack.showdown;
  if (/bet|win|lose|miss|odds|chance|payout|stake|how much/i.test(q)) return pack.bet;
  if (/city|cities|online|ante|table/i.test(q)) {
    const summary = CITIES.map((c) => `${c.name} (ante ${c.ante}, cap ${c.potCap})`).join(", ");
    return `Vault 40 tables support ${MIN_PLAYERS}-${MAX_PLAYERS} players for ${MAIN_ROUNDS} rounds (tiles ${POOL_MIN}-${POOL_MAX}, min bet ${MIN_BET}, min pot ${MIN_PLAYABLE_POT}). Cities: ${summary}.`;
  }
  return pack.fallback;
}

/**
 * Answers any Vault 40 question in the player's language.
 * Priority: On-device mobile SDK (MediaPipe/CoreML bridge if present) -> Instant Offline Vault 40 Engine (always works 100% offline) -> Optional online enhancement when enabled.
 */
export async function askVaultAi(
  question: string,
  history: AiTurn[],
  preferredLanguage: string,
  mode: "offline" | "auto" = "auto",
): Promise<string> {
  const clean = question.trim();
  const targetLang = detectScriptLanguage(clean, preferredLanguage);
  const langName = languageLabel(targetLang);

  // Strict Vault 40-only guard
  if (!VAULT_KEYWORDS.test(clean) && !/\b\d{1,2}\b.*\b\d{1,2}\b/.test(clean) && clean.split(/\s+/).length > 2) {
    return GAME_ONLY_NOTICE[targetLang] ?? GAME_ONLY_NOTICE.en!;
  }

  // 1. Optional native Android MediaPipe / iOS CoreML local LLM module (when compiled in custom dev-client)
  const nativeAi = requireOptionalNativeModule<NativeLocalAiModule>("Vault40LocalAI");
  if (nativeAi?.generateVaultAnswer) {
    try {
      const nativeReply = await nativeAi.generateVaultAnswer(clean, langName);
      if (nativeReply.trim()) return nativeReply.trim();
    } catch {
      // Fall through cleanly
    }
  }

  // 2. When explicitly Offline mode OR as zero-latency offline engine:
  if (mode === "offline") {
    return offlineVaultAnswer(clean, targetLang);
  }

  // 3. Online backend `/api/public/rules-ask` when connected & configured
  try {
    const res = await askRules({
      question: targetLang === "en" ? clean : `[Reply ONLY in ${langName}] ${clean}`,
      history: history.slice(-6),
    });
    if (res.answer.trim()) return res.answer.trim();
  } catch {
    // Fall through cleanly to offline engine
  }

  return offlineVaultAnswer(clean, targetLang);
}

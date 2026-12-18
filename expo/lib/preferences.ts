export interface RegionOption {
  code: string;
  label: string;
  flag: string;
}

export interface LanguageOption {
  code: string;
  label: string;
  native: string;
}

export const COUNTRIES: RegionOption[] = [
  { code: "IN", label: "India", flag: "IN" },
  { code: "US", label: "United States", flag: "US" },
  { code: "GB", label: "United Kingdom", flag: "UK" },
  { code: "AE", label: "UAE", flag: "AE" },
  { code: "SG", label: "Singapore", flag: "SG" },
  { code: "CA", label: "Canada", flag: "CA" },
  { code: "AU", label: "Australia", flag: "AU" },
  { code: "GLOBAL", label: "Global", flag: "GL" },
];

export const LANGUAGES: LanguageOption[] = [
  { code: "en", label: "English", native: "English" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml", label: "Malayalam", native: "മലയാളം" },
  { code: "es", label: "Spanish", native: "Español" },
  { code: "ar", label: "Arabic", native: "العربية" },
];

export function countryLabel(code: string | undefined | null): string {
  return COUNTRIES.find((c) => c.code === code)?.label ?? "Global";
}

export function languageLabel(code: string | undefined | null): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? "English";
}

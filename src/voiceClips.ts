import manifest from "./voice-manifest.json";
import { prefs, registerVoiceEn } from "./i18n";

// Nivalia speaks with a female voice only (Husam: no male voice anywhere).
// Four recorded sets live in public/voice and load lazily per clip:
//   ar-woman, ar-girl, en-woman, en-girl
// Keys are the original Arabic line; English sets carry the translation.
type Manifest = {
  ar: Record<string, string>;
  en: Record<string, { file: string; text: string }>;
};
const man = manifest as Manifest;

const enTexts: Record<string, string> = {};
for (const [ar, v] of Object.entries(man.en)) enTexts[ar] = v.text;
registerVoiceEn(enTexts);

export function hasClip(key: string): boolean {
  return key in man.ar;
}

/** URL of the recorded clip for `key` in the chosen language + female voice. */
export function clipUrl(key: string): string | undefined {
  const file = man.ar[key];
  if (!file) return undefined;
  const base = import.meta.env.BASE_URL || "/";
  return `${base}voice/${prefs.lang}-${prefs.voice}/${file}`;
}

// Coach voice policy: shuffle-bag selection + anti-chatter gating.
// Pure logic (no DOM) so long simulations can prove no repetition.

export function shuffled(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * One bag per key (event+voice+language). Every line in the list is
 * spoken exactly once before any line can repeat; a reshuffle never
 * starts with the line that ended the previous bag.
 */
export class ShuffleBag {
  constructor(random = Math.random) {
    this.random = random;
    this.bags = new Map();
    this.last = new Map();
  }
  pick(key, list) {
    const unique = [...new Set(list)].filter(Boolean);
    if (!unique.length) return "";
    let bag = this.bags.get(key) ?? [];
    // Drop lines no longer in the list (voice/language switch safety).
    bag = bag.filter((t) => unique.includes(t));
    if (!bag.length) {
      bag = shuffled(unique, this.random);
      const last = this.last.get(key);
      if (bag.length > 1 && bag[0] === last) {
        [bag[0], bag[1]] = [bag[1], bag[0]];
      }
    }
    const line = bag.shift();
    this.bags.set(key, bag);
    this.last.set(key, line);
    return line;
  }
  remaining(key) {
    return (this.bags.get(key) ?? []).length;
  }
}

// Minimum silence between spoken lines, by kind. The coach must not
// narrate every rep or every small mistake.
export const VOICE_GAPS_MS = {
  safety: 45000, // wrong exercise / injury risk: priority, still spaced
  correct: 35000, // form correction: only after it persists/repeats
  env: 60000, // camera/light/framing
  stopped: 45000,
  waiting: 45000,
  praise: 45000,
  streak: 60000,
  event: 30000,
};
// Global floor: no two coach paragraphs closer than this, whatever fires.
export const GLOBAL_VOICE_GAP_MS = 18000;
// A form error must repeat this many times (separate reps/beats) or
// persist this long before the coach speaks about it.
export const ERROR_REPEATS_BEFORE_SPEAK = 3;
export const ERROR_PERSIST_MS = 9000;

export function gapFor(category) {
  if (category === "safety" || category === "correct:stop") return VOICE_GAPS_MS.safety;
  if (category.startsWith("correct:") || category.startsWith("wrong:")) return VOICE_GAPS_MS.correct;
  if (category.startsWith("env:") || category.startsWith("framing:")) return VOICE_GAPS_MS.env;
  if (category.startsWith("stopped:")) return VOICE_GAPS_MS.stopped;
  if (category === "waiting") return VOICE_GAPS_MS.waiting;
  if (category === "praise") return VOICE_GAPS_MS.praise;
  if (category === "streak") return VOICE_GAPS_MS.streak;
  return VOICE_GAPS_MS.event;
}

/**
 * Decides whether an event may speak now. Tracks per-category last
 * spoken time, a global last-spoken time, and error persistence.
 * Safety bypasses the global gap only if it has not spoken recently;
 * it never bypasses its own gap.
 */
export class VoiceGate {
  constructor() {
    this.lastByCategory = new Map();
    this.lastAny = -Infinity;
    this.errorSeen = new Map(); // category -> {count, firstAt, lastAt}
  }
  /** Record an occurrence; returns true when it has earned a spoken line. */
  noteError(category, now) {
    const e = this.errorSeen.get(category) ?? { count: 0, firstAt: now, lastAt: 0 };
    // Occurrences far apart are a new episode, not persistence.
    if (now - e.lastAt > 20000) { e.count = 0; e.firstAt = now; }
    e.count += 1;
    e.lastAt = now;
    this.errorSeen.set(category, e);
    return e.count >= ERROR_REPEATS_BEFORE_SPEAK || now - e.firstAt >= ERROR_PERSIST_MS;
  }
  clearError(category) {
    this.errorSeen.delete(category);
  }
  canSpeak(category, now, { safety = false } = {}) {
    const last = this.lastByCategory.get(category) ?? -Infinity;
    if (now - last < gapFor(category)) return false;
    if (!safety && now - this.lastAny < GLOBAL_VOICE_GAP_MS) return false;
    if (safety && now - this.lastAny < 6000) return false;
    return true;
  }
  markSpoken(category, now) {
    this.lastByCategory.set(category, now);
    this.lastAny = now;
    this.errorSeen.delete(category);
  }
}

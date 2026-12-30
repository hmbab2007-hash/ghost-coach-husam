export function shuffled<T>(list: T[], random?: () => number): T[];
export class ShuffleBag {
  constructor(random?: () => number);
  pick(key: string, list: string[]): string;
  remaining(key: string): number;
}
export const VOICE_GAPS_MS: Record<string, number>;
export const GLOBAL_VOICE_GAP_MS: number;
export const ERROR_REPEATS_BEFORE_SPEAK: number;
export const ERROR_PERSIST_MS: number;
export function gapFor(category: string): number;
export class VoiceGate {
  noteError(category: string, now: number): boolean;
  clearError(category: string): void;
  canSpeak(category: string, now: number, opts?: { safety?: boolean }): boolean;
  markSpoken(category: string, now: number): void;
}

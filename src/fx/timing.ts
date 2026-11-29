import type { BallId } from '../game/scoring.ts';

// Timeline of the catch scene, in seconds. The sounds (sound.ts) are scheduled from these, and the
// CSS keyframes in styles.css (drop, wobble-3, wobble-1) are written to match them.

export const WOBBLE_START = 0.35;
export const WOBBLE_GAP = 0.3;
/** Pause between the shiny reveal and the jackpot celebration. */
export const JACKPOT_DELAY = 0.9;

/** A miss shakes once and pops open; every catch shakes three times, like the games. */
export const wobbleCount = (tier: BallId) => (tier === 'miss' ? 1 : 3);

export const revealAt = (tier: BallId) => WOBBLE_START + wobbleCount(tier) * WOBBLE_GAP + 0.1;

/** How long the result stays on screen after the reveal (better tiers linger a little longer). */
const HOLD: Record<BallId, number> = { miss: 1.0, poke: 1.1, great: 1.2, ultra: 1.35, master: 1.8 };
const JACKPOT_HOLD = 3.6;

export function sceneLength(tier: BallId, jackpot: boolean, instant: boolean): number {
  const reveal = instant ? 0 : revealAt(tier);
  return reveal + (jackpot ? JACKPOT_DELAY + JACKPOT_HOLD : HOLD[tier]);
}

// Tune the game's difficulty here.

export type BallId = 'master' | 'ultra' | 'great' | 'poke' | 'miss';

export interface Ball {
  id: BallId;
  name: string;
  /** Largest |team total - target| that still earns this ball. */
  maxDiff: number;
  emoji: string;
  /** The trainer class this result earns. */
  rank: string;
  blurb: string;
}

export const BALLS: Ball[] = [
  { id: 'master', name: 'Master Ball', maxDiff: 0, emoji: '👑', rank: 'Champion', blurb: 'A perfect total. The League bows to you.' },
  { id: 'ultra', name: 'Ultra Ball', maxDiff: 10, emoji: '🟡', rank: 'Elite Four', blurb: 'Nearly perfect. Only the Champion stands above you.' },
  { id: 'great', name: 'Great Ball', maxDiff: 25, emoji: '🔵', rank: 'Ace Trainer', blurb: 'Sharp picks. You know your stat lines.' },
  { id: 'poke', name: 'Poké Ball', maxDiff: 50, emoji: '🔴', rank: 'Grunt', blurb: 'In the neighborhood, but the target got away.' },
  { id: 'miss', name: 'It broke free!', maxDiff: Infinity, emoji: '⚫', rank: 'Bug Catcher', blurb: 'Everyone starts somewhere. Try again tomorrow!' },
];

export function ballFor(diff: number): Ball {
  return BALLS.find((b) => Math.abs(diff) <= b.maxDiff)!;
}

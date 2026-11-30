import type { BallId } from '../game/scoring.ts';
import { useEffect, useState } from 'react';
import greatBall from '../assets/balls/great-ball.png';
import masterBall from '../assets/balls/master-ball.png';
import pokeBall from '../assets/balls/poke-ball.png';
import ultraBall from '../assets/balls/ultra-ball.png';
import { STAT_LABELS, STAT_SHORT, type Pokemon, type Prompt, type StatKey } from '../game/types.ts';

/** Whether a CSS media query currently matches (updates live as the window resizes). */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export const cls = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

export function formatDiff(diff: number): string {
  if (diff === 0) return 'exact';
  return diff > 0 ? `+${diff}` : `−${-diff}`;
}

/** Pokédex-style number, e.g. "No.0025". */
export const dexNo = (p: Pokemon) => `No.${String(p.speciesId).padStart(4, '0')}`;

// ---- Colors ----

export const TYPE_COLORS: Record<string, string> = {
  normal: '#a8a77a', fire: '#ee8130', water: '#6390f0', grass: '#7ac74c', electric: '#f7d02c',
  ice: '#96d9d6', fighting: '#c22e28', poison: '#a33ea1', ground: '#e2bf65', flying: '#a98ff3',
  psychic: '#f95587', bug: '#a6b91a', rock: '#b6a136', ghost: '#735797', dragon: '#6f35fc',
  dark: '#705746', steel: '#b7b7ce', fairy: '#d685ad',
};

const POKEDEX_COLORS: Record<string, string> = {
  red: '#f0506e', blue: '#5b8def', yellow: '#f7d02c', green: '#7ac74c', black: '#4a4a5a',
  brown: '#b07c4f', purple: '#a06cd5', gray: '#a3a8b8', white: '#e6e9f2', pink: '#f7a1c4',
};

/** The accent for a prompt card: its type or Pokédex color if it has exactly one, else Poké Ball red. */
export function promptAccent(prompt: Prompt): string {
  const f = prompt.filter;
  if (f?.types?.length === 1) return TYPE_COLORS[f.types[0]] ?? '#ee1515';
  if (f?.colors?.length === 1) return POKEDEX_COLORS[f.colors[0]] ?? '#ee1515';
  return '#ee1515';
}

/** Dark or white text, whichever has more contrast on `hex`. */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.234 ? '#2b2d42' : '#ffffff';
}

// ---- Little components ----

const SPRITE_BASE = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

interface SpriteProps {
  pokemon: Pokemon;
  size?: number;
  /** Stand it on a little battle platform. */
  platform?: boolean;
  shiny?: boolean;
}

export function Sprite({ pokemon, size = 48, platform = false, shiny = false }: SpriteProps) {
  const normal = `${SPRITE_BASE}/${pokemon.id}.png`;
  return (
    <span className={cls('sprite', platform && 'has-platform', shiny && 'is-shiny')} style={{ width: size, height: size }}>
      <img
        src={shiny ? `${SPRITE_BASE}/shiny/${pokemon.id}.png` : normal}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={(e) => {
          const img = e.currentTarget;
          // Fall back to the regular sprite if a shiny one is missing, then hide if that fails too.
          if (shiny && img.src !== normal) img.src = normal;
          else img.style.visibility = 'hidden';
        }}
      />
    </span>
  );
}

export function TypeBadge({ type }: { type: string }) {
  const bg = TYPE_COLORS[type] ?? '#888888';
  return (
    <span className="type-badge" style={{ background: bg, color: inkOn(bg) }}>
      {type}
    </span>
  );
}

/** Stat name in its summary-screen color (HP red, Attack orange, …). */
export function StatPill({ stat, long = false }: { stat: StatKey; long?: boolean }) {
  return <span className={cls('stat-pill', `stat-${stat}`)}>{long ? STAT_LABELS[stat] : STAT_SHORT[stat]}</span>;
}

// ---- Balls ----

const TOP_COLOR: Record<BallId, string> = {
  poke: '#ee1515',
  great: '#3b7ddd',
  ultra: '#2b2b2b',
  master: '#7b3fb5',
  miss: '#a3a7ad',
};
const LINE = '#2b2d42';
const TOP_HALF = 'M2.5 16a13.5 13.5 0 0 1 27 0z';
const BOTTOM_HALF = 'M2.5 16a13.5 13.5 0 0 0 27 0z';

function BallTop({ id }: { id: BallId }) {
  return (
    <>
      <path d={TOP_HALF} fill={TOP_COLOR[id]} />
      {/* Shine */}
      <path d="M7 11.5a10 10 0 0 1 5.5-6" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" />
      {id === 'great' && (
        <>
          <path d="M6.6 11.2 9.8 5.6l2.6 1.6-3 5.2z" fill="#ee1515" />
          <path d="M25.4 11.2 22.2 5.6l-2.6 1.6 3 5.2z" fill="#ee1515" />
        </>
      )}
      {id === 'ultra' && (
        <>
          <path d="M7.5 15.9V7.2l3.4-2.5v11.2z" fill="#ffcb05" />
          <path d="M24.5 15.9V7.2l-3.4-2.5v11.2z" fill="#ffcb05" />
        </>
      )}
      {id === 'master' && (
        <>
          <circle cx="9.4" cy="9.6" r="2.3" fill="#ff7ac0" />
          <circle cx="22.6" cy="9.6" r="2.3" fill="#ff7ac0" />
          <path d="M12.8 12.2V6.8l3.2 3.2 3.2-3.2v5.4" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        </>
      )}
      <path d={TOP_HALF} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
    </>
  );
}

interface BallProps {
  id: BallId;
  size?: number;
  title?: string;
  /** Play the drop-and-wobble catch animation when it appears. */
  animate?: boolean;
}

/**
 * The games' item sprites, bundled with the app (src/assets/balls, from PokeAPI) since they're on
 * screen constantly. "Broke free" has none, so it reuses the Poké Ball, grayed and tipped over.
 */
const BALL_SPRITE: Record<BallId, string> = {
  master: masterBall,
  ultra: ultraBall,
  great: greatBall,
  poke: pokeBall,
  miss: pokeBall,
};

/** A ball, using the real in-game sprite (falls back to a drawn one if the sprite can't load). */
export function Ball({ id, size = 24, title, animate = false }: BallProps) {
  const [failed, setFailed] = useState(false);
  const className = cls('ball', `ball-${id}`, animate && 'is-animated');
  if (failed) return <DrawnBall id={id} size={size} title={title} className={className} />;
  return (
    <span className={className} style={{ width: size, height: size }} role="img" aria-label={title} aria-hidden={title ? undefined : true} title={title}>
      {/* Each 30px sprite is an 18px ball centered in transparent padding, so scale by 30/18 to make
          the visible ball `size` wide; CSS pins it to the exact center of the box. */}
      <img
        src={BALL_SPRITE[id]}
        alt=""
        width={Math.round((size * 30) / 18)}
        height={Math.round((size * 30) / 18)}
        draggable={false}
        onError={() => setFailed(true)}
      />
    </span>
  );
}

function DrawnBall({ id, size, title, className }: { id: BallId; size: number; title?: string; className: string }) {
  const broke = id === 'miss';
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      overflow="visible"
      role="img"
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <path d={BOTTOM_HALF} fill={broke ? '#e4e6e8' : '#fff'} stroke={LINE} strokeWidth="2" strokeLinejoin="round" />
      {/* "It broke free!": the lid pops open. */}
      <g transform={broke ? 'rotate(-14 3 16) translate(0 -1.5)' : undefined}>
        <BallTop id={id} />
      </g>
      {!broke && (
        <>
          <path d="M2.5 16h27" stroke={LINE} strokeWidth="2" />
          <circle cx="16" cy="16" r="4.2" fill="#fff" stroke={LINE} strokeWidth="2" />
          <circle cx="16" cy="16" r="1.7" fill="none" stroke={LINE} strokeWidth="1" />
        </>
      )}
    </svg>
  );
}

/** Speaker icon for the mute button, drawn in the same ink as the "?" button. */
export function SoundIcon({ muted, size = 20 }: { muted: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinejoin="round"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <path d="M3.5 9h4l5-4.5v15l-5-4.5h-4z" fill="currentColor" />
      {muted ? (
        <path d="M16 9.5l5 5m0-5l-5 5" />
      ) : (
        <>
          <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" strokeLinecap="round" />
          <path d="M18 7a7 7 0 0 1 0 10" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** A pixel "i" that shows `text` in a speech bubble on hover, keyboard focus, or tap. */
export function InfoTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={cls('info-tip', open && 'is-open')}>
      <button
        type="button"
        className="info-btn"
        aria-label="What does this rule mean?"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
      >
        <svg viewBox="0 0 12 12" width="18" height="18" aria-hidden="true" shapeRendering="crispEdges">
          <path d="M4 0h4v1h2v1h1v2h1v4h-1v2h-1v1h-2v1h-4v-1h-2v-1h-1v-2h-1v-4h1v-2h1v-1h2z" fill="currentColor" />
          <path d="M5 2h2v2h-2zM5 5h2v5h-2z" fill="#fffdf6" />
        </svg>
      </button>
      <span className="info-bubble" role="tooltip">
        {text}
      </span>
    </span>
  );
}

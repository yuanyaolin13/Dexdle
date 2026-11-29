import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { playCatch } from '../fx/sound.ts';
import { JACKPOT_DELAY, revealAt, sceneLength, wobbleCount } from '../fx/timing.ts';
import type { BallId } from '../game/scoring.ts';
import type { Pokemon } from '../game/types.ts';
import { Ball, Sprite, cls } from './bits.tsx';

/** What a scene shows: a catch after each throw, or the final result when the team is locked in. */
export interface Moment {
  ball: BallId;
  title: string;
  line: string;
  /** Exact Pokémon found: continue into the shiny celebration. */
  shiny?: { pokemon: Pokemon; line: string };
  /** The Pokémon just caught (for its cry and the throw sounds); absent for the final result. */
  caught?: Pokemon;
}
/** Better tiers burst with more sparkles. */
const SPARKS: Record<BallId, number> = { miss: 7, poke: 6, great: 9, ultra: 12, master: 18 };
const CONFETTI_COLORS = ['#ee1515', '#ffcb05', '#3b7ddd', '#7ac74c', '#ff7ac0', '#b07cf0', '#ffffff'];

type Phase = 'throw' | 'reveal' | 'jackpot';

const cssVars = (vars: Record<string, string>) => vars as CSSProperties;

/**
 * Full-screen moment: the ball drops and shakes, then reveals the tier (the ball, sparkles and sound
 * scale with how good it is). A shiny find continues into the celebration. Click, Enter or Escape skips.
 */
export function CatchScene({ moment, onDone }: { moment: Moment; onDone: () => void }) {
  const tier = moment.ball;
  const jackpot = !!moment.shiny;
  const [instant] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [phase, setPhase] = useState<Phase>(instant ? 'reveal' : 'throw');
  const [openedAt] = useState(() => performance.now());
  const [confetti] = useState(() =>
    Array.from({ length: 44 }, (_, i) => ({
      x: Math.random() * 100,
      delay: Math.random() * 1.6,
      duration: 2.4 + Math.random() * 1.8,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      round: i % 3 === 0,
    })),
  );

  useEffect(() => {
    const reveal = instant ? 0 : revealAt(tier);
    const sound = playCatch({ tier, jackpot, instant, pokemonId: moment.caught?.id });
    let endedNaturally = false;
    const timers = [
      setTimeout(() => setPhase('reveal'), reveal * 1000),
      setTimeout(() => {
        endedNaturally = true;
        onDone();
      }, sceneLength(tier, jackpot, instant) * 1000),
    ];
    if (jackpot) timers.push(setTimeout(() => setPhase('jackpot'), (reveal + JACKPOT_DELAY) * 1000));
    return () => {
      timers.forEach(clearTimeout);
      // Skipped: cut the sound. Ended on its own: let a longer jingle ring out.
      if (endedNaturally) sound.release();
      else sound.stop();
    };
  }, [instant, tier, jackpot, onDone, moment.caught]);

  // Ignore the first moment so a double-click or double Enter doesn't skip the whole scene.
  const dismiss = useCallback(() => {
    if (performance.now() - openedAt > 450) onDone();
  }, [openedAt, onDone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Enter') && dismiss();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismiss]);

  const sparks = Array.from({ length: SPARKS[tier] }, (_, i) => (
    <span
      key={i}
      className="spark"
      style={cssVars({
        '--a': `${(360 / SPARKS[tier]) * i}deg`,
        '--d': `${72 + (i % 3) * 26}px`,
        '--delay': `${(i % 4) * 0.035}s`,
      })}
    />
  ));

  return (
    <div
      className={cls(
        'catch-scene',
        `tier-${tier}`,
        phase !== 'throw' && 'is-revealed',
        phase === 'jackpot' && 'is-jackpot',
      )}
      onClick={dismiss}
      role="status"
      aria-live="assertive"
    >
      <div className="flash" />
      {phase === 'jackpot' && (
        <>
          <div className="rays" />
          {confetti.map((c, i) => (
            <span
              key={i}
              className={cls('confetti', c.round && 'is-round')}
              style={cssVars({
                '--x': `${c.x}%`,
                '--delay': `${c.delay}s`,
                '--dur': `${c.duration}s`,
                '--col': c.color,
              })}
            />
          ))}
        </>
      )}

      <div className="catch-stage">
        {phase === 'jackpot' ? (
          <div className="jackpot-sprite">
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} className="twinkle" style={cssVars({ '--a': `${i * 36}deg`, '--delay': `${(i % 5) * 0.18}s` })} />
            ))}
            <Sprite pokemon={moment.shiny!.pokemon} size={176} platform shiny />
          </div>
        ) : (
          <div className={cls('catch-ball', `wobble-${wobbleCount(tier)}`)}>
            <span className="catch-ring" />
            {phase === 'reveal' && sparks}
            {/* Every throw starts as a Poké Ball; it becomes the earned ball on reveal. */}
            <Ball id={phase === 'throw' ? 'poke' : tier} size={108} />
          </div>
        )}

        <div className="catch-text" key={phase}>
          {phase === 'jackpot' ? (
            <>
              <strong className="jackpot-title">✨ Shiny find! ✨</strong>
              <span className="catch-line">{moment.shiny!.line}</span>
            </>
          ) : phase === 'reveal' ? (
            <>
              <strong>{moment.title}</strong>
              <span className="catch-line">{moment.line}</span>
            </>
          ) : null}
        </div>
        {phase !== 'throw' && <span className="catch-skip">Tap to continue</span>}
      </div>
    </div>
  );
}

import { useState } from 'react';
import type { Puzzle, ScoredPick, Summary } from '../game/puzzle.ts';
import { STATS, STAT_LABELS, type Pokemon, type StatKey } from '../game/types.ts';
import { Ball, Sprite, StatPill, cls, formatDiff } from './bits.tsx';

interface Props {
  puzzle: Puzzle;
  scored: ScoredPick[];
  summary: Summary;
  label: string;
  isDaily: boolean;
  onPlayUnlimited: () => void;
  onNewUnlimited: () => void;
  onRestart: () => void;
  /** Which part to show: everything (phones), or on desktop your trainer card + team / the mystery team. */
  part?: 'all' | 'player' | 'mystery';
}

export function Results({ puzzle, scored, summary, label, isDaily, onPlayUnlimited, onNewUnlimited, onRestart, part = 'all' }: Props) {
  const [copied, setCopied] = useState(false);
  const { ball, total, diff } = summary;
  const team = STATS.flatMap((stat) => scored.filter((s) => s.stat === stat));
  const shinies = team.filter((s) => s.jackpot).length;
  const rankSlug = ball.rank.toLowerCase().replace(/\s+/g, '-');

  // "Dexdle #12" for the daily ("Dexdle Unlimited" otherwise); an exact total needs no "(±n)".
  const shareText = [
    `Dexdle ${label.replace(/^Daily /, '')}`,
    `${ball.emoji} ${ball.rank} · ${total}/${puzzle.targetBst}${diff === 0 ? '' : ` (${formatDiff(diff)})`}`,
    ...(shinies > 0 ? [`✨ ${shinies} shiny find${shinies === 1 ? '' : 's'}`] : []),
  ].join('\n');

  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy your result:', shareText);
    }
  };

  // The three parts of the results screen. Phones show them in one card, in this order; on desktop
  // (part="player" / part="mystery") the Pokédex puts your trainer card and team on the left, and the
  // mystery team on the right under the day's rule.
  const summaryBlock = (
    <>
        <div className={cls('trainer-card', `rank-${rankSlug}`)}>
          <div className="trainer-card-top">
            <span>TRAINER CARD</span>
            <span>{label}</span>
          </div>
          <Ball id={ball.id} size={part === 'all' ? 64 : 56} title={ball.name} animate />
          <span className="eyebrow">You battled like a…</span>
          <h2 className="rank-title">{ball.rank}</h2>
          <p className="rank-blurb">{ball.blurb}</p>
          <p className="score">
            {total} / {puzzle.targetBst} ({formatDiff(diff)}) · {team.length} Pokémon
          </p>
          {shinies > 0 && (
            <p className="shiny-count">
              ✨ {shinies} shiny find{shinies === 1 ? '' : 's'}!
            </p>
          )}
        </div>

        <div className="actions">
          <button type="button" className="btn primary" onClick={share}>
            {copied ? 'Copied!' : 'Share result'}
          </button>
          {isDaily ? (
            <button type="button" className="btn" onClick={onPlayUnlimited}>
              Play Unlimited
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={onRestart}>
                ↺ Replay this puzzle
              </button>
              <button type="button" className="btn" onClick={onNewUnlimited}>
                New puzzle
              </button>
            </>
          )}
        </div>
    </>
  );
  const teamBlock = (
    <>
        <h3>Your team</h3>
        <ul className="team is-yours">
          {team.map((s) => (
            <TeamCard key={s.stat} pokemon={s.pokemon} stat={s.stat} value={s.value} shiny={s.jackpot} spriteSize={104} />
          ))}
        </ul>
    </>
  );
  const mysteryBlock = (
    <>
        <h3>The mystery stat line</h3>
        <p className="muted small">The six Pokémon the target BST of {puzzle.targetBst} was built from.</p>
        <ul className="team is-mystery">
          {STATS.map((stat) => {
            const t = puzzle.targets[stat];
            // Your pick for this stat was this exact Pokémon: show the mystery card as shiny too.
            const matched = team.some((s) => s.stat === stat && s.jackpot);
            return <TeamCard key={stat} pokemon={t.source} stat={stat} value={t.value} shiny={matched} spriteSize={60} />;
          })}
        </ul>
    </>
  );

  if (part === 'mystery') return <section className="card final">{mysteryBlock}</section>;
  if (part === 'player') {
    return (
      <section className="card final" aria-live="polite">
        {summaryBlock}
        {teamBlock}
      </section>
    );
  }
  return (
    <section className="card final" aria-live="polite">
      {summaryBlock}
      {teamBlock}
      {mysteryBlock}
    </section>
  );
}

/** One Pokémon and the single stat it contributed. Used for both your team and the mystery line. */
interface TeamCardProps {
  pokemon: Pokemon;
  stat: StatKey;
  value: number;
  shiny?: boolean;
  spriteSize: number;
}

function TeamCard({ pokemon, stat, value, shiny = false, spriteSize }: TeamCardProps) {
  return (
    <li className={cls('team-card', `stat-${stat}`, shiny && 'is-shiny')} title={`${pokemon.name}’s ${STAT_LABELS[stat]}`}>
      {shiny && <span className="shiny-ribbon">✨ Shiny find</span>}
      <Sprite pokemon={pokemon} size={spriteSize} platform shiny={shiny} />
      <span className="team-name">{pokemon.name}</span>
      <span className="team-focus">
        <StatPill stat={stat} long />
        <strong className="team-value">{value}</strong>
      </span>
    </li>
  );
}

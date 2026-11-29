import type { Puzzle, ScoredPick, Summary } from '../game/puzzle.ts';
import { STATS, type StatKey } from '../game/types.ts';
import { Sprite, StatPill, cls } from './bits.tsx';

interface Props {
  puzzle: Puzzle;
  scored: ScoredPick[];
  summary: Summary;
  /** The stat being called out right now. */
  current: StatKey | null;
  /** Why the team can't be locked in yet, or null. */
  lockProblem: string | null;
  onLock: () => void;
  /** Present when there's a pick to take back. */
  onUndo?: () => void;
}

/** Target vs. running total, the six stat slots, and the undo / lock-in controls. */
export function Board({ puzzle, scored, summary, current, lockProblem, onLock, onUndo }: Props) {
  const byStat = new Map(scored.map((s) => [s.stat, s]));
  const { total, diff } = summary;
  const over = diff > 0;
  const fill = `${Math.min(100, (total / puzzle.targetBst) * 100)}%`;
  const status = total === 0 ? 'no catches yet' : diff === 0 ? 'on target!' : over ? `${diff} over` : `${-diff} to go`;

  return (
    <section className="card board" aria-label="Your team">
      <div className="score-row">
        <div className="bst-box is-target">
          <span className="eyebrow">Target</span>
          <strong className="big-num">{puzzle.targetBst}</strong>
        </div>
        <div className="meter">
          <div className={cls('progress', over && 'is-over')} aria-hidden="true">
            <span className="progress-fill" style={{ width: fill }} />
          </div>
          <span className="small">{status}</span>
        </div>
        <div className="bst-box">
          <span className="eyebrow">You</span>
          <strong className={cls('big-num', over && 'is-over', diff === 0 && 'is-exact')}>{total}</strong>
        </div>
      </div>

      <ol className="slots">
        {STATS.map((stat) => {
          const s = byStat.get(stat);
          return (
            <li
              key={stat}
              className={cls('slot', `stat-${stat}`, s && 'is-filled', s?.jackpot && 'is-shiny', stat === current && 'is-current')}
              title={s ? `${s.pokemon.name}${s.jackpot ? ' ✨ shiny find' : ''}` : undefined}
            >
              <StatPill stat={stat} />
              {s ? (
                <>
                  <Sprite pokemon={s.pokemon} size={36} shiny={s.jackpot} />
                  <strong className="slot-value">{s.value}</strong>
                </>
              ) : (
                <span className="slot-empty">{stat === current ? 'now!' : '…'}</span>
              )}
            </li>
          );
        })}
      </ol>

      <div className="lock-row">
        <span className="small muted">{lockProblem && scored.length > 0 ? lockProblem : 'Lock in whenever you’re happy.'}</span>
        <button type="button" className="btn small-btn" disabled={!onUndo} onClick={onUndo} title="Undo last pick (⌘Z / Ctrl+Z)">
          ↶ Undo
        </button>
        <button type="button" className="btn primary small-btn" disabled={!!lockProblem} onClick={onLock}>
          Lock in
        </button>
      </div>
    </section>
  );
}

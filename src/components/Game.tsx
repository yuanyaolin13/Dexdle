import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { primeAudio } from '../fx/sound.ts';
import { POKEMON, POKEMON_BY_ID } from '../game/data.ts';
import { lockProblem, scorePick, summarize, type Puzzle, type Summary } from '../game/puzzle.ts';
import type { BallId } from '../game/scoring.ts';
import { loadProgress, saveProgress, type Progress } from '../game/storage.ts';
import { STATS, STAT_LABELS, type Pokemon } from '../game/types.ts';
import { Board } from './Board.tsx';
import { CatchScene, type Moment } from './CatchScene.tsx';
import { Picker } from './Picker.tsx';
import { Results } from './Results.tsx';
import { InfoTip, inkOn, promptAccent } from './bits.tsx';

const FINAL_TITLES: Record<BallId, string> = {
  master: 'Perfect match!',
  ultra: 'So close!',
  great: 'Great team!',
  poke: 'Not bad!',
  miss: 'Oh no… it broke free!',
};

function totalLine(s: Summary, target: number): string {
  if (s.diff === 0) return `Your team totals exactly ${target}!`;
  return `Your team totals ${s.total}: ${Math.abs(s.diff)} ${s.diff > 0 ? 'over' : 'under'} the target of ${target}.`;
}

interface Props {
  puzzle: Puzzle;
  label: string;
  isDaily: boolean;
  /** Daily results → unlimited mode. */
  onPlayUnlimited: () => void;
  /** Unlimited: start a fresh puzzle. */
  onNewUnlimited: () => void;
  onBackToDaily: () => void;
  /** Shown in the rule badge on holidays, e.g. "🎄 Christmas special". */
  special?: string;
}

/** One playthrough. Remount (via `key`) to start a different puzzle. */
export function Game({ puzzle, label, isDaily, onPlayUnlimited, onNewUnlimited, onBackToDaily, special }: Props) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(puzzle));
  // Scenes play one after another (a catch, then the final result if that throw ended the round).
  const [scenes, setScenes] = useState<Moment[]>([]);
  const [scenesShown, setScenesShown] = useState(0);
  const nextScene = useCallback(() => {
    setScenes((queue) => queue.slice(1));
    setScenesShown((n) => n + 1);
  }, []);

  const { picks, locked } = progress;
  const team = picks.map((pick) => POKEMON_BY_ID.get(pick.pokemonId)!);
  const scored = picks.map((pick, i) => scorePick(puzzle, team[i], pick.stat));
  const summary = summarize(puzzle, scored);
  const current = picks.length < STATS.length ? puzzle.order[picks.length] : null;
  const accent = promptAccent(puzzle.prompt);
  const speciesCount = new Set(puzzle.pool.map((p) => p.speciesId)).size;
  const last = scored.at(-1);

  const save = (next: Progress) => {
    setProgress(next);
    saveProgress(puzzle, next);
  };

  const finalMoment = (s: Summary): Moment => ({
    ball: s.ball.id,
    title: FINAL_TITLES[s.ball.id],
    line: totalLine(s, puzzle.targetBst),
  });

  const choose = (pokemon: Pokemon) => {
    if (!current) return;
    const stat = current;
    const nextPicks = [...picks, { stat, pokemonId: pokemon.id }];
    const pick = scorePick(puzzle, pokemon, stat);
    const nextSummary = summarize(puzzle, [...scored, pick]);
    // The round ends by itself once all six stats are used, or on an exact hit (any more would overshoot).
    const autoLock =
      (nextPicks.length === STATS.length || nextSummary.diff === 0) && !lockProblem(puzzle, [...team, pokemon]);
    save({ picks: nextPicks, locked: autoLock });

    const caught: Moment = {
      caught: pokemon,
      ball: 'poke',
      title: 'Gotcha!',
      line: `${pokemon.name} adds ${pick.value} ${STAT_LABELS[stat]}. Team total: ${nextSummary.total} / ${puzzle.targetBst}.`,
      shiny: pick.jackpot
        ? { pokemon, line: `${pokemon.name}’s ${STAT_LABELS[stat]} is part of the mystery stat line!` }
        : undefined,
    };
    // A throw that ends the round skips its "Gotcha!" and goes straight to the result reveal
    // (carrying a shiny find along, so its celebration still plays).
    setScenes(autoLock ? [{ ...finalMoment(nextSummary), shiny: caught.shiny }] : [caught]);
  };

  const lockIn = () => {
    if (lockProblem(puzzle, team)) return;
    primeAudio();
    save({ picks, locked: true });
    setScenes([finalMoment(summary)]);
  };

  /** Take back the last pick. Always allowed before locking in; after that only in unlimited mode. */
  const canUndo = picks.length > 0 && (!locked || !isDaily);
  const undo = () => {
    if (!canUndo) return;
    save({ picks: picks.slice(0, -1), locked: false });
    setScenes([]);
  };

  // ⌘Z / Ctrl+Z, unless it's meant for text the player is typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement && el.value) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Unlimited mode only: same puzzle, empty team. */
  const restart = () => {
    save({ picks: [], locked: false });
    setScenes([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const promptCard = (
    <section className="card prompt" style={{ '--prompt': accent, '--prompt-ink': inkOn(accent) } as CSSProperties}>
      <div className="prompt-top">
        <span className="prompt-badge">{isDaily ? `${label} · ${special ?? 'Today’s rule'}` : 'Unlimited rule'}</span>
        {!isDaily && (
          <span className="unlimited-actions">
            <button type="button" className="btn small-btn" onClick={onBackToDaily}>
              ← Daily
            </button>
            <button type="button" className="btn small-btn" onClick={restart} disabled={picks.length === 0}>
              ↺ Restart
            </button>
            <button type="button" className="btn small-btn" onClick={onNewUnlimited}>
              New puzzle
            </button>
          </span>
        )}
      </div>
      <h1 className="prompt-title">
        {puzzle.prompt.title}
        {puzzle.prompt.description && <InfoTip text={puzzle.prompt.description} />}
      </h1>
      <p className="muted small">{speciesCount} eligible Pokémon</p>
    </section>
  );

  return (
    <>
      {locked ? (
        <div className="play is-done">
          <div className="play-side">{promptCard}</div>
          <div className="play-main">
            <Results
              puzzle={puzzle}
              scored={scored}
              summary={summary}
              label={label}
              isDaily={isDaily}
              onPlayUnlimited={onPlayUnlimited}
              onNewUnlimited={onNewUnlimited}
              onRestart={restart}
              onUndo={canUndo ? undo : undefined}
            />
          </div>
        </div>
      ) : (
        // Two columns on wide screens (rule + team | picker) so a whole round fits on one screen.
        <div className="play">
          <div className="play-side">
            {promptCard}
            <Board
              puzzle={puzzle}
              scored={scored}
              summary={summary}
              current={current}
              lockProblem={lockProblem(puzzle, team)}
              onLock={lockIn}
              onUndo={canUndo ? undo : undefined}
            />
          </div>
          <div className="play-main">
            <Picker
              key={picks.length}
              puzzle={puzzle}
              all={POKEMON}
              team={team}
              stat={current!}
              total={summary.total}
              lastLine={last && `Gotcha! ${last.pokemon.name} added ${last.value} ${STAT_LABELS[last.stat]}.`}
              onThrow={choose}
            />
          </div>
        </div>
      )}

      {scenes[0] && <CatchScene key={scenesShown} moment={scenes[0]} onDone={nextScene} />}
    </>
  );
}

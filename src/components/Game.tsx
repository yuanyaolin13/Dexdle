import { useCallback, useState, type CSSProperties } from 'react';
import { primeAudio } from '../fx/sound.ts';
import { POKEMON, POKEMON_BY_ID } from '../game/data.ts';
import { lockProblem, scorePick, summarize, type Pick, type Puzzle, type Summary } from '../game/puzzle.ts';
import type { BallId } from '../game/scoring.ts';
import { loadProgress, saveProgress, type Progress } from '../game/storage.ts';
import { STATS, STAT_LABELS, type Pokemon } from '../game/types.ts';
import { Board, LockRow } from './Board.tsx';
import { CatchScene, type Moment } from './CatchScene.tsx';
import { CallOut, Picker } from './Picker.tsx';
import { Results } from './Results.tsx';
import { InfoTip, inkOn, promptAccent, useMediaQuery } from './bits.tsx';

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
  /** Pause the turn timer (e.g. while How to play is open). */
  paused?: boolean;
  /** Shown in the rule badge on holidays, e.g. "🎄 Christmas special". */
  special?: string;
}

/** One playthrough. Remount (via `key`) to start a different puzzle. */
export function Game({ puzzle, label, isDaily, onPlayUnlimited, onNewUnlimited, onBackToDaily, special, paused = false }: Props) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(puzzle));
  const isDesktop = useMediaQuery('(min-width: 900px)');
  // Scenes play one after another (a catch, then the final result if that throw ended the round).
  const [scenes, setScenes] = useState<Moment[]>([]);
  const [scenesShown, setScenesShown] = useState(0);
  const nextScene = useCallback(() => {
    setScenes((queue) => queue.slice(1));
    setScenesShown((n) => n + 1);
  }, []);

  const { picks, locked } = progress;
  // The turn clock waits for the player's first search; once they've started (or picked), it runs.
  const [hasSearched, setHasSearched] = useState(false);
  const started = hasSearched || picks.length > 0;
  // Missed stats (the turn timer ran out) are picks with no Pokémon: they add nothing.
  const caughtPicks = picks.filter((pick): pick is Pick & { pokemonId: number } => pick.pokemonId !== null);
  const team = caughtPicks.map((pick) => POKEMON_BY_ID.get(pick.pokemonId)!);
  const scored = caughtPicks.map((pick, i) => scorePick(puzzle, team[i], pick.stat));
  const missed = picks.filter((pick) => pick.pokemonId === null).map((pick) => pick.stat);
  const summary = summarize(puzzle, scored);
  const current = picks.length < STATS.length ? puzzle.order[picks.length] : null;
  const accent = promptAccent(puzzle.prompt);
  const speciesCount = new Set(puzzle.pool.map((p) => p.speciesId)).size;
  const lastPick = picks.at(-1);
  const last = scored.at(-1);
  const lastLine = !lastPick
    ? undefined
    : lastPick.pokemonId === null
      ? `Time’s up! Nothing added for ${STAT_LABELS[lastPick.stat]}.`
      : last && `Gotcha! ${last.pokemon.name} added ${last.value} ${STAT_LABELS[last.stat]}.`;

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
      nextPicks.length === STATS.length || (nextSummary.diff === 0 && !lockProblem(puzzle, [...team, pokemon]));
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

  /** The turn timer ran out with nothing thrown: the stat is missed and the next one is called. */
  const missTurn = () => {
    if (!current) return;
    const nextPicks = [...picks, { stat: current, pokemonId: null }];
    const lastTurn = nextPicks.length === STATS.length;
    save({ picks: nextPicks, locked: lastTurn });
    const timesUp: Moment = { ball: 'miss', title: 'Time’s up!', line: `No Pokémon added for ${STAT_LABELS[current]}.` };
    setScenes(lastTurn ? [timesUp, finalMoment(summary)] : [timesUp]);
  };

  const lockIn = () => {
    if (lockProblem(puzzle, team)) return;
    primeAudio();
    save({ picks, locked: true });
    setScenes([finalMoment(summary)]);
  };

  /** Unlimited mode only: same puzzle, empty team. */
  const restart = () => {
    save({ picks: [], locked: false });
    setHasSearched(false); // the clock waits for the first search again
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
          {/* Desktop: the day's rule and the mystery team on the left half; your trainer card and team
              on the right. Phones: the rule card, then everything else in one card. */}
          <div className="play-side">
            {promptCard}
            {isDesktop && (
              <Results
                puzzle={puzzle}
                scored={scored}
                summary={summary}
                label={label}
                isDaily={isDaily}
                onPlayUnlimited={onPlayUnlimited}
                onNewUnlimited={onNewUnlimited}
                onRestart={restart}
                part="mystery"
              />
            )}
          </div>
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
              part={isDesktop ? 'player' : 'all'}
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
              missed={missed}
              hideLock={isDesktop}
              fullStatNames={isDesktop}
              header={current && <CallOut key={picks.length} stat={current} lastLine={lastLine} />}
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
              turnsLeft={STATS.length - picks.length}
              onThrow={choose}
              onTimeUp={missTurn}
              paused={paused || scenes.length > 0}
              waitingToStart={!started}
              onStart={() => setHasSearched(true)}
              footer={isDesktop && <LockRow picked={picks.length} lockProblem={lockProblem(puzzle, team)} onLock={lockIn} />}
            />
          </div>
        </div>
      )}

      {scenes[0] && <CatchScene key={scenesShown} moment={scenes[0]} onDone={nextScene} />}
    </>
  );
}

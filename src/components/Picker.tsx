import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type UIEvent } from 'react';
import { playBounce, playCursor, playSelect, preloadCry, primeAudio } from '../fx/sound.ts';
import { normalize } from '../game/filters.ts';
import { throwProblem, type Puzzle } from '../game/puzzle.ts';
import { STATS, STAT_LABELS, STAT_SHORT, type Pokemon, type StatKey } from '../game/types.ts';
import { Ball, Sprite, TypeBadge, cls, dexNo, formatDiff } from './bits.tsx';

/** Seconds to pick a Pokémon for each called-out stat. */
const TURN_SECONDS = 30;

/** The dropdown is one scrolling list; rows are rendered in batches as you scroll (lazy loading). */
const BATCH = 20;
/** Start rendering the next batch when the scroll position is this close to the bottom (px). */
const LOAD_AHEAD = 120;
/** Stat bars fill against this value, like a summary screen. */
const BAR_MAX = 180;

interface Props {
  puzzle: Puzzle;
  /** Everything the player can search, eligible or not. */
  all: Pokemon[];
  team: Pokemon[];
  /** The stat the game is calling out right now. */
  stat: StatKey;
  total: number;
  /** Turns still to play (including this one), for the "save a slot for a required Pokémon" rule. */
  turnsLeft: number;
  onThrow: (pokemon: Pokemon) => void;
  /** The turn timer ran out with nothing to throw: the stat is missed. */
  onTimeUp: () => void;
  /** Hold the turn timer (catch scenes, How to play). */
  paused?: boolean;
  /** The game hasn't started: the clock waits until the player first searches. */
  waitingToStart?: boolean;
  /** Called on the first search keystroke while waiting to start. */
  onStart?: () => void;
  /** Shown at the bottom of the card (desktop puts the lock-in row here). */
  footer?: ReactNode;
}

/**
 * The game calls out a stat; search (results pop up in a dropdown) → select a Pokémon, which reveals
 * its stats in the panel below → throw. The panel has a fixed size, so the column never changes height.
 * Keyboard: type, ↑ ↓ to move, Enter to select, Enter again to throw, Esc to close / deselect.
 */
export function Picker({ puzzle, all, team, stat, total, turnsLeft, onThrow, onTimeUp, paused = false, waitingToStart = false, onStart, footer }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(BATCH);
  const [cursorId, setCursorId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Pokemon | null>(null);
  // `attempt` increments on each failed throw so the shake animation replays.
  const [failure, setFailure] = useState<{ message: string; attempt: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const target = puzzle.targetBst;
  const label = STAT_LABELS[stat];

  const index = useMemo(() => all.map((p) => ({ p, key: normalize(p.name) })), [all]);
  const q = normalize(query);

  // Names starting with the query, followed (for 3+ letters) by names containing it.
  const matches = useMemo(() => {
    if (!q) return [];
    const starts = index.filter((e) => e.key.startsWith(q));
    const contains = q.length >= 3 ? index.filter((e) => !e.key.startsWith(q) && e.key.includes(q)) : [];
    return [...starts, ...contains].map((e) => e.p);
  }, [index, q]);

  const shown = matches.slice(0, limit);
  const cursor = matches.find((p) => p.id === cursorId) ?? null;
  const teamSpecies = new Set(team.map((t) => t.speciesId));
  const showDropdown = open && !!q;

  useEffect(() => {
    // Skip on touch devices so the keyboard doesn't pop up after every throw.
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
  }, []);

  const search = (text: string) => {
    if (waitingToStart && text.trim()) onStart?.(); // the first search starts the clock
    setQuery(text);
    setOpen(true);
    setLimit(BATCH);
    setCursorId(null);
    setFailure(null);
  };

  /** Pick from the dropdown: show its stats below and close the list. */
  const select = (p: Pokemon) => {
    playSelect(p.id);
    setSelected(p);
    setQuery(p.name);
    setOpen(false);
    setFailure(null);
  };

  // ↑ ↓ walk through all matches, rendering more rows ahead of the cursor as needed.
  const move = (delta: number) => {
    if (!matches.length) return;
    setOpen(true);
    const next = cursor ? Math.min(Math.max(matches.indexOf(cursor) + delta, 0), matches.length - 1) : 0;
    if (matches[next].id !== cursorId) playCursor();
    preloadCry(matches[next].id);
    setCursorId(matches[next].id);
    if (next >= limit - 2) setLimit(next + BATCH);
    // Keep the cursor row visible (keyboard only, so hovering never makes the list jump).
    const id = matches[next].id;
    requestAnimationFrame(() => document.getElementById(`pick-${id}`)?.scrollIntoView({ block: 'nearest' }));
  };

  // Lazy loading: render the next batch when scrolled near the bottom.
  const onListScroll = (e: UIEvent<HTMLUListElement>) => {
    const el = e.currentTarget;
    if (limit < matches.length && el.scrollTop + el.clientHeight >= el.scrollHeight - LOAD_AHEAD) {
      setLimit((l) => l + BATCH);
    }
  };

  // ---- Turn timer: TURN_SECONDS per stat. Runs only while not paused. ----
  const [msLeft, setMsLeft] = useState(TURN_SECONDS * 1000);
  const timeUpHandled = useRef(false);

  useEffect(() => {
    if (paused || waitingToStart) return;
    let lastTick = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const elapsed = now - lastTick;
      lastTick = now;
      setMsLeft((ms) => Math.max(0, ms - elapsed));
    }, 100);
    return () => clearInterval(id);
  }, [paused, waitingToStart]);

  // Time's up: throw the selected Pokémon if it would count; otherwise the stat is missed.
  useEffect(() => {
    if (msLeft > 0 || timeUpHandled.current) return;
    timeUpHandled.current = true;
    if (selected && !throwProblem(selected, puzzle, team, turnsLeft)) onThrow(selected);
    else onTimeUp();
  }, [msLeft]); // eslint-disable-line react-hooks/exhaustive-deps

  const timeFraction = msLeft / (TURN_SECONDS * 1000);
  // Like the Gen 4 HP bar: green above half, yellow below half, red in the last fifth.
  const timeColor = timeFraction > 0.5 ? 'is-green' : timeFraction > 0.2 ? 'is-yellow' : 'is-red';
  const secondsLeft = Math.ceil(msLeft / 1000);

  const attemptThrow = (p: Pokemon) => {
    primeAudio();
    const problem = throwProblem(p, puzzle, team, turnsLeft);
    if (!problem) return onThrow(p);
    playBounce();
    setFailure((f) => ({ message: problem, attempt: (f?.attempt ?? 0) + 1 }));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      PageDown: () => move(5),
      PageUp: () => move(-5),
      Escape: () => (showDropdown ? setOpen(false) : setSelected(null)),
      Enter: () => {
        const pick = cursor ?? shown[0];
        if (showDropdown && pick) select(pick);
        else if (selected) attemptThrow(selected);
      },
    };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };

  const value = selected?.stats[stat] ?? 0;

  return (
    <section className="card picker" aria-label={`Pick a Pokémon for its ${label}`}>

      <div className="search-wrap">
        <Ball id="poke" size={22} />
        <input
          ref={inputRef}
          className="search"
          type="search"
          value={query}
          placeholder="Search a Pokémon… (Enter, Enter to throw)"
          aria-label="Search Pokémon by name"
          aria-expanded={showDropdown}
          aria-controls="pokemon-dropdown"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => search(e.target.value)}
          onFocus={() => q && setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />

        {showDropdown && (
          // mousedown is prevented so clicking inside doesn't blur (and close) before the click lands.
          <div id="pokemon-dropdown" className="dropdown" onMouseDown={(e) => e.preventDefault()}>
            {shown.length === 0 ? (
              <p className="dropdown-empty">No Pokémon match “{query}”.</p>
            ) : (
              <ul className="results" role="listbox" aria-label="Matching Pokémon" onScroll={onListScroll}>
                {shown.map((p) => (
                  <li key={p.id}>
                    <button
                      id={`pick-${p.id}`}
                      type="button"
                      role="option"
                      aria-selected={cursor?.id === p.id}
                      className={cls('result', cursor?.id === p.id && 'is-cursor')}
                      onMouseEnter={() => {
                        setCursorId(p.id);
                        preloadCry(p.id);
                      }}
                      onClick={() => select(p)}
                      onDoubleClick={() => attemptThrow(p)}
                    >
                      <Sprite pokemon={p} size={36} />
                      <span className="result-name">{p.name}</span>
                      <span className="types">
                        {teamSpecies.has(p.speciesId) && <span className="on-team">On team</span>}
                        {p.types.map((t) => <TypeBadge key={t} type={t} />)}
                      </span>
                      <span className="dex-no">{dexNo(p)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {matches.length > 0 && (
              <p className="dropdown-count small">
                {matches.length} Pokémon{matches.length > shown.length ? ' · scroll for more' : ''}
              </p>
            )}
          </div>
        )}
      </div>

      <div className={cls('focus-card', !selected && 'is-empty')}>
        {selected ? (
          <>
            <div className="focus-top">
              <Sprite pokemon={selected} size={84} platform />
              <span className="focus-info">
                <span className="dex-no">{dexNo(selected)}</span>
                <strong className="focus-name">{selected.name}</strong>
                <span className="types">
                  {selected.types.map((t) => <TypeBadge key={t} type={t} />)}
                </span>
              </span>
              <span className="focus-bst">
                <span className="eyebrow">BST</span>
                {selected.bst}
              </span>
            </div>

            <ul className="stat-bars">
              {STATS.map((s) => (
                <li key={s} className={cls('stat-bar-row', `stat-${s}`, s === stat && 'is-now')}>
                  <span className="sb-label">{STAT_SHORT[s]}</span>
                  <span className="sb-value">{selected.stats[s]}</span>
                  <span className="sb-track">
                    <span className="sb-fill" style={{ width: `${Math.min(100, (selected.stats[s] / BAR_MAX) * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ul>

            <button type="button" className="btn primary block throw-btn" onClick={() => attemptThrow(selected)}>
              <Ball id="poke" size={22} />
              Throw! +{value} {STAT_SHORT[stat]} → {total + value}
              <small className="throw-diff">({formatDiff(total + value - target)})</small>
            </button>
          </>
        ) : (
          <span className="focus-empty">
            <Ball id="poke" size={56} />
            Search for a Pokémon to see its stats.
          </span>
        )}
      </div>

      <div className={cls('turn-timer', timeColor, secondsLeft <= 5 && 'is-low')} role="timer" aria-label={`${secondsLeft} seconds left`}>
        <div className="turn-timer-frame">
          <span className="turn-timer-label">TIME</span>
          <div className="turn-timer-track">
            <div className="turn-timer-fill" style={{ width: `${timeFraction * 100}%` }} />
          </div>
        </div>
        <span className="turn-timer-secs">{secondsLeft}s</span>
      </div>

      <div className="message-slot">
        {failure ? (
          <div key={failure.attempt} className="dialog dialog-fail" role="alert">
            <p>
              <strong>It bounced off!</strong> {failure.message}
            </p>
          </div>
        ) : (
          <p className="small muted">
            {waitingToStart ? 'The clock starts when you search · ' : ''}↑ ↓ to move · Enter to select · Enter again to throw
          </p>
        )}
      </div>
      {footer}
    </section>
  );
}

/** The stat being called out ("HP!"), with the line about the last catch. */
export function CallOut({ stat, lastLine }: { stat: StatKey; lastLine?: string }) {
  const label = STAT_LABELS[stat];
  return (
    <div className={cls('call-out', `stat-${stat}`)}>
      <span className="call-stat">{label}!</span>
      <span className="call-text">
        {lastLine && <span className="muted">{lastLine} </span>}
        Pick a Pokémon for its {label}.
      </span>
    </div>
  );
}

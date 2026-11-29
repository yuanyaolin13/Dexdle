import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { playBounce, playCursor, playSelect, preloadCry, primeAudio } from '../fx/sound.ts';
import { normalize } from '../game/filters.ts';
import { throwProblem, type Puzzle } from '../game/puzzle.ts';
import { STATS, STAT_LABELS, STAT_SHORT, type Pokemon, type StatKey } from '../game/types.ts';
import { Ball, Sprite, TypeBadge, cls, dexNo, formatDiff } from './bits.tsx';

/** How many Pokémon the dropdown lists at once. */
const PAGE_SIZE = 5;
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
  /** Dialog line about the previous throw. */
  lastLine?: string;
  onThrow: (pokemon: Pokemon) => void;
}

/**
 * The game calls out a stat; search (results pop up in a dropdown) → select a Pokémon, which reveals
 * its stats in the panel below → throw. The panel has a fixed size, so the column never changes height.
 * Keyboard: type, ↑ ↓ to move, Enter to select, Enter again to throw, Esc to close / deselect.
 */
export function Picker({ puzzle, all, team, stat, total, lastLine, onThrow }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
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

  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const first = page * PAGE_SIZE;
  const shown = matches.slice(first, first + PAGE_SIZE);
  const cursor = matches.find((p) => p.id === cursorId) ?? null;
  const teamSpecies = new Set(team.map((t) => t.speciesId));
  const showDropdown = open && !!q;

  useEffect(() => {
    // Skip on touch devices so the keyboard doesn't pop up after every throw.
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
  }, []);

  const search = (text: string) => {
    setQuery(text);
    setOpen(true);
    setPage(0);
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

  const goToPage = (n: number) => {
    setPage(Math.min(Math.max(n, 0), pageCount - 1));
    setCursorId(null);
  };

  // ↑ ↓ walk through all matches; the dropdown page follows the cursor.
  const move = (delta: number) => {
    if (!matches.length) return;
    setOpen(true);
    const next = cursor ? Math.min(Math.max(matches.indexOf(cursor) + delta, 0), matches.length - 1) : first;
    if (matches[next].id !== cursorId) playCursor();
    preloadCry(matches[next].id);
    setCursorId(matches[next].id);
    setPage(Math.floor(next / PAGE_SIZE));
  };

  const attemptThrow = (p: Pokemon) => {
    primeAudio();
    const problem = throwProblem(p, puzzle, team);
    if (!problem) return onThrow(p);
    playBounce();
    setFailure((f) => ({ message: problem, attempt: (f?.attempt ?? 0) + 1 }));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      PageDown: () => showDropdown && goToPage(page + 1),
      PageUp: () => showDropdown && goToPage(page - 1),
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
      <div className={cls('call-out', `stat-${stat}`)}>
        <span className="call-stat">{label}!</span>
        <span className="call-text">
          {lastLine && <span className="muted">{lastLine} </span>}
          Pick a Pokémon for its {label}.
        </span>
      </div>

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
              <ul className="results" role="listbox" aria-label="Matching Pokémon">
                {shown.map((p) => (
                  <li key={p.id}>
                    <button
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
            {matches.length > PAGE_SIZE && (
              <div className="pager">
                <button type="button" className="btn small-btn" disabled={page === 0} onClick={() => goToPage(page - 1)}>
                  ‹
                </button>
                <span className="small">
                  {first + 1}–{first + shown.length} of {matches.length}
                </span>
                <button
                  type="button"
                  className="btn small-btn"
                  disabled={page >= pageCount - 1}
                  onClick={() => goToPage(page + 1)}
                >
                  ›
                </button>
              </div>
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

      <div className="message-slot">
        {failure ? (
          <div key={failure.attempt} className="dialog dialog-fail" role="alert">
            <p>
              <strong>It bounced off!</strong> {failure.message}
            </p>
          </div>
        ) : (
          <p className="small muted">↑ ↓ to move · Enter to select · Enter again to throw</p>
        )}
      </div>
    </section>
  );
}

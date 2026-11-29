import { useEffect } from 'react';
import { BALLS } from '../game/scoring.ts';
import { Ball } from './bits.tsx';

export function HowToPlay({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const tierText = (i: number) => {
    const b = BALLS[i];
    if (b.maxDiff === 0) return 'exactly on target';
    if (b.maxDiff === Infinity) return `off by more than ${BALLS[i - 1].maxDiff}`;
    return `within ${b.maxDiff}`;
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="card modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="icon-btn modal-close" aria-label="Close how to play" onClick={onClose}>
          <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true" shapeRendering="crispEdges">
            <path
              d="M1 1h2v1h1v1h1v1h2v-1h1v-1h1v-1h2v2h-1v1h-1v1h-1v2h1v1h1v1h1v2h-2v-1h-1v-1h-1v-1h-2v1h-1v1h-1v1h-2v-2h1v-1h1v-1h1v-2h-1v-1h-1v-1h-1z"
              fill="currentColor"
            />
          </svg>
        </button>
        <div className="dialog">
          <h2 id="how-title">Hello there! Welcome to Dexdle!</h2>
        </div>
        <div className="how-body">
          <section>
            <h3>How to play</h3>
            <ol className="how-list">
              <li>
                The <strong>target BST</strong> is a mystery stat line: one stat each from six different Pokémon, like
                Bulbasaur’s Attack plus Charmander’s Defense, added up.
              </li>
              <li>
                The game calls out a stat at random, like <strong>“HP!”</strong>. Pick a Pokémon and its HP joins your
                total. Then the next stat is called. Build a team of <strong>up to 6</strong> that adds up to the target.
              </li>
              <li>
                Stats stay hidden until you select a Pokémon. Follow the rule (like <em>Grass types only</em>): throw
                one that doesn’t fit and <strong>it bounces off</strong>. Each Pokémon can join once.
              </li>
              <li>
                Made a mistake? <strong>↶ Undo</strong> (or ⌘Z / Ctrl+Z). Press <strong>Lock in</strong> when
                you’re happy.
              </li>
              <li>
                Catch the exact Pokémon a mystery stat came from, on that stat’s turn, for a <strong>✨ Shiny find</strong>!
              </li>
            </ol>
          </section>

          <section>
            <h3>Your result</h3>
            <ul className="legend">
              {BALLS.map((b, i) => (
                <li key={b.id}>
                  <Ball id={b.id} size={26} />
                  <strong>{b.rank}</strong>
                  <span className="muted small">
                    {b.name} · {tierText(i)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <button type="button" className="btn primary block" onClick={onClose}>
          Let’s go!
        </button>
      </div>
    </div>
  );
}

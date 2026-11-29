import { useEffect, useMemo, useState } from 'react';
import { Game } from './components/Game.tsx';
import { HowToPlay } from './components/HowToPlay.tsx';
import { SoundIcon } from './components/bits.tsx';
import { isMuted, setMuted } from './fx/sound.ts';
import { POKEMON, PROMPTS } from './game/data.ts';
import { dailyPrompt, dayNumber, generatePuzzle, unlimitedPrompt, todayKey } from './game/puzzle.ts';
import { randomSeed } from './game/rng.ts';
import { hasSeenHelp, loadProgress, loadUnlimitedSeed, markHelpSeen, saveUnlimitedSeed } from './game/storage.ts';
import { hrefFor, navigate, useRoute } from './router.ts';

export default function App() {
  const route = useRoute();
  const [unlimitedSeed, setUnlimitedSeed] = useState(() => loadUnlimitedSeed() ?? randomSeed());
  const [showHelp, setShowHelp] = useState(() => !hasSeenHelp());
  const [muted, setMutedState] = useState(isMuted);
  const today = useMemo(() => todayKey(), []);

  useEffect(() => saveUnlimitedSeed(unlimitedSeed), [unlimitedSeed]);

  const daily = useMemo(() => generatePuzzle(`daily-${today}`, dailyPrompt(today, PROMPTS), POKEMON), [today]);
  const unlimited = useMemo(
    () => generatePuzzle(`unlimited-${unlimitedSeed}`, unlimitedPrompt(unlimitedSeed, PROMPTS), POKEMON),
    [unlimitedSeed],
  );

  // Unlimited unlocks once today's daily is finished (its results page has been reached).
  const unlimitedUnlocked = loadProgress(daily).locked;
  const isUnlimited = route === 'unlimited' && unlimitedUnlocked;
  const puzzle = isUnlimited ? unlimited : daily;

  useEffect(() => {
    if (route === 'unlimited' && !unlimitedUnlocked) navigate('daily', { replace: true });
  }, [route, unlimitedUnlocked]);

  /** From the daily results: continue the saved unlimited puzzle (or start one). */
  const playUnlimited = () => navigate('unlimited');

  /** Inside unlimited: a fresh puzzle. */
  const newUnlimited = () => {
    setUnlimitedSeed(randomSeed());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeHelp = () => {
    markHelpSeen();
    setShowHelp(false);
  };

  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  return (
    <>
      <header className="dex-top">
        <div className="dex-top-inner">
          <div className="dex-lights" aria-hidden="true">
            <span className="dex-lens" />
            <span className="dex-light red" />
            <span className="dex-light yellow" />
            <span className="dex-light green" />
          </div>
          <a
            className="logo"
            href={hrefFor('daily')}
            aria-label="Dexdle: back to today’s daily"
            onClick={(e) => {
              e.preventDefault();
              navigate('daily');
            }}
          >
            Dexdle
          </a>
          <div className="dex-controls">
            <button
              type="button"
              className="icon-btn"
              aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
              title={muted ? 'Sound off' : 'Sound on'}
              onClick={toggleMute}
            >
              <SoundIcon muted={muted} />
            </button>
            <button type="button" className="icon-btn" aria-label="How to play" onClick={() => setShowHelp(true)}>
              ?
            </button>
          </div>
        </div>
      </header>

      <div className="app">
        <main>
          <Game
            key={puzzle.seed}
            puzzle={puzzle}
            label={isUnlimited ? 'Unlimited' : `Daily #${dayNumber(today)}`}
            isDaily={!isUnlimited}
            onPlayUnlimited={playUnlimited}
            onNewUnlimited={newUnlimited}
            onBackToDaily={() => navigate('daily')}
          />
        </main>

        <footer className="footer small">
          Dexdle is an unofficial fan project, not affiliated with Nintendo, Game Freak, or The Pokémon Company.
          Pokémon data and sprites from PokeAPI.
        </footer>
      </div>

      <div className="grain" aria-hidden="true" />
      {showHelp && <HowToPlay onClose={closeHelp} />}
    </>
  );
}

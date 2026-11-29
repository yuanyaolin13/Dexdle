import { useEffect, useMemo, useState } from 'react';
import { Game } from './components/Game.tsx';
import { HowToPlay } from './components/HowToPlay.tsx';
import { SoundIcon, cls } from './components/bits.tsx';
import { isMuted, setMuted } from './fx/sound.ts';
import { POKEMON, PROMPTS } from './game/data.ts';
import { dailyPrompt, dayNumber, generatePuzzle, practicePrompt, todayKey } from './game/puzzle.ts';
import { randomSeed } from './game/rng.ts';
import { hasSeenHelp, loadPracticeSeed, markHelpSeen, savePracticeSeed } from './game/storage.ts';

type Mode = 'daily' | 'practice';

export default function App() {
  const [mode, setMode] = useState<Mode>('daily');
  const [practiceSeed, setPracticeSeed] = useState(() => loadPracticeSeed() ?? randomSeed());
  const [showHelp, setShowHelp] = useState(() => !hasSeenHelp());
  const [muted, setMutedState] = useState(isMuted);
  const today = useMemo(() => todayKey(), []);

  useEffect(() => savePracticeSeed(practiceSeed), [practiceSeed]);

  const puzzle = useMemo(
    () =>
      mode === 'daily'
        ? generatePuzzle(`daily-${today}`, dailyPrompt(today, PROMPTS), POKEMON)
        : generatePuzzle(`practice-${practiceSeed}`, practicePrompt(practiceSeed, PROMPTS), POKEMON),
    [mode, today, practiceSeed],
  );

  const newPractice = () => {
    setPracticeSeed(randomSeed());
    setMode('practice');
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
          <span className="logo">Statmon</span>
          <nav className="tabs" aria-label="Game mode">
            {(['daily', 'practice'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={cls('tab', mode === m && 'is-active')}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {m === 'daily' ? 'Daily' : 'Practice'}
              </button>
            ))}
          </nav>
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
      </header>

      <div className="app">
        <main>
          <Game
            key={puzzle.seed}
            puzzle={puzzle}
            label={mode === 'daily' ? `Daily #${dayNumber(today)}` : 'Practice'}
            isDaily={mode === 'daily'}
            onNewPractice={newPractice}
          />
        </main>

        <footer className="footer small">
          Statmon is an unofficial fan project, not affiliated with Nintendo, Game Freak, or The Pokémon Company.
          Pokémon data and sprites from PokeAPI.
        </footer>
      </div>

      <div className="grain" aria-hidden="true" />
      {showHelp && <HowToPlay onClose={closeHelp} />}
    </>
  );
}

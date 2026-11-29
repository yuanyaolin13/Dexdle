import { useMemo, useState, type MouseEvent } from 'react';
import { Game } from './components/Game.tsx';
import { HowToPlay } from './components/HowToPlay.tsx';
import { SoundIcon } from './components/bits.tsx';
import { isMuted, setMuted } from './fx/sound.ts';
import { POKEMON, PROMPTS } from './game/data.ts';
import { dailyPrompt, dayNumber, generatePuzzle, holidayOn, nextUnlimitedPrompt, todayKey } from './game/puzzle.ts';
import type { Prompt } from './game/types.ts';
import { randomSeed } from './game/rng.ts';
import { hasSeenHelp, loadUnlimited, markHelpSeen, saveUnlimited, type UnlimitedState } from './game/storage.ts';
import { hrefFor, navigate, useRoute } from './router.ts';

/** Deal a new unlimited puzzle: a fresh seed and a rule the player hasn't had yet. */
function dealUnlimited(state: UnlimitedState, avoid: string[]): UnlimitedState {
  const seed = randomSeed();
  const { prompt, seen } = nextUnlimitedPrompt(PROMPTS, state.seen, avoid, seed);
  const next = { current: { seed, promptId: prompt.id }, seen };
  saveUnlimited(next);
  return next;
}

/** The saved unlimited puzzle, or a newly dealt one if there isn't one (or its rule was removed). */
function initialUnlimited(dailyId: string): UnlimitedState {
  const saved = loadUnlimited();
  const valid = saved.current && PROMPTS.some((p) => p.id === saved.current!.promptId);
  return valid ? saved : dealUnlimited(saved, [dailyId]);
}

const promptById = (id: string): Prompt => PROMPTS.find((p) => p.id === id)!;

export default function App() {
  const route = useRoute();
  const [showHelp, setShowHelp] = useState(() => !hasSeenHelp());
  const [muted, setMutedState] = useState(isMuted);
  const today = useMemo(() => todayKey(), []);

  const dailyRule = useMemo(() => dailyPrompt(today, PROMPTS), [today]);
  const [unlimitedState, setUnlimitedState] = useState(() => initialUnlimited(dailyRule.id));

  const daily = useMemo(() => generatePuzzle(`daily-${today}`, dailyRule, POKEMON), [today, dailyRule]);
  const { seed: unlimitedSeed, promptId: unlimitedPromptId } = unlimitedState.current!;
  const unlimited = useMemo(
    () => generatePuzzle(`unlimited-${unlimitedSeed}`, promptById(unlimitedPromptId), POKEMON),
    [unlimitedSeed, unlimitedPromptId],
  );

  // Anyone can play /unlimited directly; the daily's results page also links to it.
  const isUnlimited = route === 'unlimited';
  const puzzle = isUnlimited ? unlimited : daily;
  const holiday = holidayOn(today);

  /** From the daily results: continue the saved unlimited puzzle (or start one). */
  const playUnlimited = () => navigate('unlimited');

  /** Inside unlimited: a fresh puzzle. */
  const newUnlimited = () => {
    // Never today's daily rule, and never the rule just played.
    setUnlimitedState((state) => dealUnlimited(state, [dailyRule.id, unlimitedPromptId]));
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

  const goHome = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    navigate('daily');
  };

  // The sound and help buttons appear twice: in the red header bar (phones and tablets) and on the
  // Pokédex's top band, on the right with labels (desktop). CSS shows exactly one set at a time.
  const soundButton = (
    <button
      type="button"
      className="icon-btn"
      aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
      title={muted ? 'Sound off' : 'Sound on'}
      onClick={toggleMute}
    >
      <SoundIcon muted={muted} />
    </button>
  );
  const helpButton = (
    <button type="button" className="icon-btn" aria-label="How to play" onClick={() => setShowHelp(true)}>
      ?
    </button>
  );
  const lights = (
    <div className="dex-lights" aria-hidden="true">
      <span className="dex-lens" />
      <span className="dex-light red" />
      <span className="dex-light yellow" />
      <span className="dex-light green" />
    </div>
  );

  return (
    <>
      {/* Phones and tablets: the red header bar. Hidden on desktop. */}
      <header className="dex-top">
        <div className="dex-top-inner">
          {lights}
          <a className="logo" href={hrefFor('daily')} aria-label="Dexdle: back to today’s daily" onClick={goHome}>
            Dexdle
          </a>
          <div className="dex-controls">
            {soundButton}
            {helpButton}
          </div>
        </div>
      </header>

      <div className="app">
        {/* Desktop: the game sits inside an open, two-half Pokédex. On smaller screens these
            wrappers don't affect layout and the device-only pieces are hidden. */}
        <div className="dex-device">
          <div className="dex-device-top">
            {lights}
            <a className="logo dex-device-logo" href={hrefFor('daily')} aria-label="Dexdle: back to today’s daily" onClick={goHome}>
              Dexdle
            </a>
            <div className="dex-buttons">
              <span className="dex-button">
                {soundButton}
                <span className="dex-button-label" aria-hidden="true">{muted ? 'Unmute' : 'Mute'}</span>
              </span>
              <span className="dex-button">
                {helpButton}
                <span className="dex-button-label" aria-hidden="true">Help</span>
              </span>
            </div>
          </div>
          <span className="dex-hinge" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>

          <main>
            <Game
              key={puzzle.seed}
              puzzle={puzzle}
              label={isUnlimited ? 'Unlimited' : `Daily #${dayNumber(today)}`}
              isDaily={!isUnlimited}
              onPlayUnlimited={playUnlimited}
              onNewUnlimited={newUnlimited}
              onBackToDaily={() => navigate('daily')}
              special={!isUnlimited && holiday ? `${holiday.emoji} ${holiday.name} special` : undefined}
            />
          </main>
        </div>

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

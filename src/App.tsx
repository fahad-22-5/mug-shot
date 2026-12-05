import { useCallback, useEffect, useRef, useState } from 'react';
import StartScreen from './components/StartScreen';
import GameScreen from './components/GameScreen';
import EndScreen from './components/EndScreen';
import { trackEvent } from './analytics';
import { audio } from './game/audio';
import type { RoundStats } from './game/engine';
import { defaultFaces, faceFromFile, type Face } from './game/faces';
import { loadBest, loadMuted, saveBest, saveMuted } from './game/storage';

type Screen = 'start' | 'playing' | 'end';

interface RoundResult {
  stats: RoundStats;
  isNewBest: boolean;
}

/** Object URLs point at local files only; free them once a face is gone. */
const release = (faces: Face[]) => faces.forEach((f) => f.custom && URL.revokeObjectURL(f.src));

export default function App() {
  const [screen, setScreen] = useState<Screen>('start');
  const [faces, setFaces] = useState<Face[]>(defaultFaces);
  const [best, setBest] = useState(loadBest);
  const [muted, setMuted] = useState(loadMuted);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [round, setRound] = useState(0);
  const facesRef = useRef(faces);

  useEffect(() => {
    facesRef.current = faces;
  }, [faces]);

  useEffect(() => () => release(facesRef.current), []);

  useEffect(() => {
    audio.setMuted(muted);
    saveMuted(muted);
  }, [muted]);

  const addFiles = useCallback((files: File[]) => {
    const start = facesRef.current.length + 1;
    const added = files.map((file, i) => faceFromFile(file, start + i));
    setFaces((prev) => [...prev, ...added]);
    trackEvent('faces_added', { count: added.length, total_faces: facesRef.current.length + added.length });
  }, []);

  const removeFace = useCallback((id: string) => {
    const current = facesRef.current;
    const face = current.find((f) => f.id === id);
    if (!face || current.length <= 1) return;
    release([face]);
    setFaces(current.filter((f) => f.id !== id));
  }, []);

  const renameFace = useCallback((id: string, name: string) => {
    setFaces((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)));
  }, []);

  const resetFaces = useCallback(() => {
    release(facesRef.current);
    setFaces(defaultFaces());
  }, []);

  const startRound = useCallback(() => {
    audio.unlock(); // runs inside the click handler, so browsers allow sound
    setRound((r) => r + 1);
    setScreen('playing');
    const current = facesRef.current;
    trackEvent('round_start', {
      face_count: current.length,
      custom_faces: current.filter((f) => f.custom).length,
    });
  }, []);

  const finishRound = useCallback(
    (stats: RoundStats) => {
      const isNewBest = stats.score > best;
      if (isNewBest) {
        setBest(stats.score);
        saveBest(stats.score);
      }
      setResult({ stats, isNewBest });
      setScreen('end');
      // Numbers only: face names stay on the device.
      trackEvent('round_end', {
        score: stats.score,
        punches: stats.punches,
        hits: stats.hits,
        accuracy: stats.accuracy,
        best_combo: stats.bestChain,
        golden_hits: stats.goldenHits,
        new_high_score: isNewBest,
      });
    },
    [best],
  );

  const toggleMute = useCallback(() => setMuted((m) => !m), []);

  return (
    <div className={`app ${screen === 'playing' ? 'is-playing' : ''}`}>
      {screen === 'start' && (
        <StartScreen
          faces={faces}
          best={best}
          muted={muted}
          onToggleMute={toggleMute}
          onAddFiles={addFiles}
          onRemoveFace={removeFace}
          onRenameFace={renameFace}
          onResetFaces={resetFaces}
          onStart={startRound}
        />
      )}
      {screen === 'playing' && (
        <GameScreen
          key={round}
          faces={faces}
          muted={muted}
          onToggleMute={toggleMute}
          onEnd={finishRound}
          onQuit={() => setScreen('start')}
        />
      )}
      {screen === 'end' && result && (
        <EndScreen
          stats={result.stats}
          isNewBest={result.isNewBest}
          best={best}
          faces={faces}
          onPlayAgain={startRound}
          onChangeFaces={() => setScreen('start')}
        />
      )}
    </div>
  );
}

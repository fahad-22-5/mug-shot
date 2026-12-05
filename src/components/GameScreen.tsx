import { useCallback, useEffect, useRef, useState } from 'react';
import Hud from './Hud';
import { audio } from '../game/audio';
import { DEFAULT_FACE_URL } from '../game/assets';
import { PunchEngine, ROUND_SECONDS, type FaceInput, type HudState, type RoundStats } from '../game/engine';
import { displayName, type Face } from '../game/faces';

interface Props {
  faces: Face[];
  muted: boolean;
  onToggleMute: () => void;
  onEnd: (stats: RoundStats) => void;
  onQuit: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export default function GameScreen({ faces, muted, onToggleMute, onEnd, onQuit }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PunchEngine | null>(null);
  const onEndRef = useRef(onEnd);
  const [hud, setHud] = useState<HudState>({ score: 0, timeLeft: ROUND_SECONDS, multiplier: 1, chain: 0 });
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  // Boot the engine once every face image (and the comic font) is ready.
  useEffect(() => {
    let cancelled = false;
    let engine: PunchEngine | null = null;

    const boot = async () => {
      const inputs: FaceInput[] = await Promise.all(
        faces.map(async (face, i) => ({
          id: face.id,
          name: displayName(face.name, i),
          img: await loadImage(face.src).catch(() => loadImage(DEFAULT_FACE_URL)),
        })),
      );
      await document.fonts?.load('40px Bangers').catch(() => undefined);
      if (cancelled || !canvasRef.current) return;
      engine = new PunchEngine(canvasRef.current, inputs, audio, {
        onHud: setHud,
        onEnd: (stats) => onEndRef.current(stats),
      });
      engineRef.current = engine;
      engine.start();
    };
    void boot();

    return () => {
      cancelled = true;
      engine?.destroy();
      engineRef.current = null;
    };
  }, [faces]);

  const pausedRef = useRef(false);
  const setPause = useCallback((value: boolean) => {
    pausedRef.current = value;
    engineRef.current?.setPaused(value);
    setPaused(value);
  }, []);

  // Pause automatically when the tab is hidden; P or Esc toggles pause.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) setPause(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') setPause(!pausedRef.current);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKey);
    };
  }, [setPause]);

  return (
    <div className="game">
      <canvas
        ref={canvasRef}
        className="game-canvas"
        aria-label="Game area: punch the flying faces"
        onPointerDown={(e) => {
          e.preventDefault();
          engineRef.current?.pointerDown(e.clientX, e.clientY, e.pointerType);
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      <Hud {...hud} muted={muted} onToggleMute={onToggleMute} onPause={() => setPause(true)} />

      {paused && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Paused">
          <div className="panel panel-small">
            <h2 className="title title-small">Paused</h2>
            <button type="button" className="btn btn-big" onClick={() => setPause(false)} autoFocus>
              Resume
            </button>
            <button type="button" className="btn btn-white" onClick={onQuit}>
              Quit to menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import MuteButton from './MuteButton';
import type { HudState } from '../game/engine';

interface Props extends HudState {
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

export default function Hud({ score, timeLeft, multiplier, chain, muted, onToggleMute, onPause }: Props) {
  const danger = timeLeft <= 10;
  return (
    <div className="hud">
      <div className="hud-box hud-score">
        <span className="hud-label">Score</span>
        <span className="hud-value">{score}</span>
      </div>

      <div className={`hud-box hud-timer ${danger ? 'is-danger' : ''}`} aria-label={`${timeLeft} seconds left`}>
        {timeLeft}
      </div>

      <div className="hud-actions">
        <MuteButton muted={muted} onToggle={onToggleMute} />
        <button type="button" className="icon-btn" onClick={onPause} aria-label="Pause" title="Pause (P)">
          ⏸
        </button>
      </div>

      {multiplier > 1 && (
        // Keyed on the chain so the pop animation replays on every hit.
        <div key={chain} className={`combo combo-${multiplier}`} aria-live="polite">
          x{multiplier} Combo!
          <span className="combo-chain">{chain} hit chain</span>
        </div>
      )}
    </div>
  );
}

import type { CSSProperties } from 'react';
import type { RoundStats } from '../game/engine';
import { DEFAULT_FACE_URL } from '../game/assets';
import type { Face } from '../game/faces';

interface Props {
  stats: RoundStats;
  isNewBest: boolean;
  best: number;
  faces: Face[];
  onPlayAgain: () => void;
  onChangeFaces: () => void;
}

function verdict(score: number): string {
  if (score >= 2500) return 'Undisputed champ!';
  if (score >= 1500) return 'Heavyweight hands!';
  if (score >= 800) return 'Solid right hook.';
  if (score >= 300) return 'Getting warmed up...';
  return 'Was that a punch or a high-five?';
}

export default function EndScreen({ stats, isNewBest, best, faces, onPlayAgain, onChangeFaces }: Props) {
  const srcFor = (id: string) => faces.find((f) => f.id === id)?.src ?? DEFAULT_FACE_URL;
  // Most-punched first; stable for ties so the order matches the start screen.
  const scorecard = [...stats.faces].sort((a, b) => b.points - a.points || b.hits - a.hits);
  const topPoints = Math.max(1, scorecard[0]?.points ?? 0);
  const champ = scorecard[0];

  return (
    <main className="screen">
      <div className="panel">
        <h1 className="title">
          Knock<span>out!</span>
        </h1>

        <div className="dizzy">
          <div className="face-preview face-preview-dizzy">
            <img src={champ ? srcFor(champ.id) : DEFAULT_FACE_URL} alt={champ ? `${champ.name}, the most punched face` : ''} />
          </div>
          <div className="dizzy-ring" aria-hidden="true">
            <span>★</span>
            <span>★</span>
            <span>★</span>
          </div>
        </div>

        {isNewBest && <div className="badge">New high score!</div>}

        <div className="final-score">
          <span className="hud-label">Final score</span>
          <span className="final-score-value">{stats.score}</span>
          <span className="verdict">{verdict(stats.score)}</span>
        </div>

        <section className="scorecard" aria-label="Score per face">
          <h2 className="scorecard-title">Scorecard</h2>
          <ol className="scorecard-list">
            {scorecard.map((face, i) => (
              <li
                key={face.id}
                className="scorecard-row"
                style={{ '--share': `${(face.points / topPoints) * 100}%` } as CSSProperties}
              >
                <span className="scorecard-rank">{i === 0 && face.points > 0 ? '👑' : i + 1}</span>
                <img className="scorecard-thumb" src={srcFor(face.id)} alt="" />
                <span className="scorecard-name">
                  {face.name}
                  <small>
                    {face.hits} {face.hits === 1 ? 'punch' : 'punches'}
                    {face.goldenHits > 0 && ` · ${face.goldenHits} golden`}
                  </small>
                </span>
                <span className="scorecard-points">{face.points}</span>
              </li>
            ))}
          </ol>
        </section>

        <dl className="stats">
          <div>
            <dt>Punches thrown</dt>
            <dd>{stats.punches}</dd>
          </div>
          <div>
            <dt>Landed</dt>
            <dd>{stats.hits}</dd>
          </div>
          <div>
            <dt>Accuracy</dt>
            <dd>{stats.accuracy}%</dd>
          </div>
          <div>
            <dt>Best combo</dt>
            <dd>
              {stats.bestChain} <small>(x{stats.bestMultiplier})</small>
            </dd>
          </div>
          <div>
            <dt>Golden hits</dt>
            <dd>{stats.goldenHits}</dd>
          </div>
          <div>
            <dt>High score</dt>
            <dd>{best}</dd>
          </div>
        </dl>

        <div className="button-row">
          <button type="button" className="btn btn-big" onClick={onPlayAgain} autoFocus>
            Play again
          </button>
          <button type="button" className="btn btn-blue" onClick={onChangeFaces}>
            Change faces
          </button>
        </div>
      </div>
    </main>
  );
}

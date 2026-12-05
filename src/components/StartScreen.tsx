import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import MuteButton from './MuteButton';
import { MAX_NAME_LENGTH, type Face } from '../game/faces';

interface Props {
  faces: Face[];
  best: number;
  muted: boolean;
  onToggleMute: () => void;
  onAddFiles: (files: File[]) => void;
  onRemoveFace: (id: string) => void;
  onRenameFace: (id: string, name: string) => void;
  onResetFaces: () => void;
  onStart: () => void;
}

export default function StartScreen({
  faces,
  best,
  muted,
  onToggleMute,
  onAddFiles,
  onRemoveFace,
  onRenameFace,
  onResetFaces,
  onStart,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasCustom = faces.some((f) => f.custom);

  // A file dropped outside the drop zone would make the browser navigate away from the game.
  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => {
      window.removeEventListener('dragover', block);
      window.removeEventListener('drop', block);
    };
  }, []);

  const acceptFiles = (list: FileList | null | undefined) => {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    const images = files.filter((f) => f.type.startsWith('image/'));
    const skipped = files.length - images.length;
    setError(skipped > 0 ? `Skipped ${skipped} file${skipped > 1 ? 's' : ''} that ${skipped > 1 ? "aren't images" : "isn't an image"}.` : null);
    // Stays in the browser: each photo becomes a local object URL, nothing is uploaded.
    if (images.length > 0) onAddFiles(images);
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    acceptFiles(e.target.files);
    e.target.value = ''; // allow picking the same files again
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    acceptFiles(e.dataTransfer.files);
  };

  const onImageError = (face: Face) => {
    if (!face.custom) return;
    setError(`Couldn't read "${face.name || 'that image'}", so it was removed.`);
    onRemoveFace(face.id);
  };

  return (
    <main className="screen">
      <div className="corner-actions">
        <MuteButton muted={muted} onToggle={onToggleMute} />
      </div>

      <div className="panel">
        <h1 className="title">
          Mug <span>Shot!</span>
        </h1>
        <p className="tagline">Bop the faces. Chain the hits. Become legend.</p>

        <section
          className={`faces ${dragging ? 'is-dragging' : ''}`}
          aria-label="Faces to punch"
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={onDrop}
        >
          <div className="faces-head">
            <strong>
              {dragging ? 'Drop them in!' : `Faces in the ring: ${faces.length}`}
            </strong>
            {hasCustom && (
              <button type="button" className="link-btn" onClick={onResetFaces}>
                Reset to defaults
              </button>
            )}
          </div>

          <ul className="face-grid">
            {faces.map((face, i) => (
              <li key={face.id} className="face-card">
                <div className="face-thumb">
                  <img src={face.src} alt="" onError={() => onImageError(face)} />
                </div>
                <input
                  className="face-name"
                  value={face.name}
                  placeholder={`Face ${i + 1}`}
                  maxLength={MAX_NAME_LENGTH}
                  aria-label={`Name for face ${i + 1}`}
                  onChange={(e) => onRenameFace(face.id, e.target.value)}
                />
                <button
                  type="button"
                  className="face-remove"
                  onClick={() => onRemoveFace(face.id)}
                  disabled={faces.length <= 1}
                  aria-label={`Remove ${face.name || `face ${i + 1}`}`}
                  title={faces.length <= 1 ? 'You need at least one face' : 'Remove'}
                >
                  ×
                </button>
              </li>
            ))}
            <li>
              <label className="face-card face-add">
                <input className="visually-hidden" type="file" accept="image/*" multiple onChange={onInputChange} />
                <span className="face-add-plus" aria-hidden="true">
                  +
                </span>
                <span>Add photos</span>
              </label>
            </li>
          </ul>

          <p className="small muted faces-note">
            Add as many as you like: tap "+" or drag photos here. They stay on your device and are never uploaded.
          </p>
        </section>

        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}

        <button type="button" className="btn btn-big" onClick={onStart}>
          Start!
        </button>

        <div className="best">
          Best score: <strong>{best}</strong>
        </div>

        <ul className="rules small">
          <li>60 seconds. Click or tap faces to punch them for 10 points.</li>
          <li>Land hits within 1 second of each other to build a combo, up to x5. A miss resets it.</li>
          <li>Golden faces are small, fast and worth 50.</li>
        </ul>
      </div>
    </main>
  );
}

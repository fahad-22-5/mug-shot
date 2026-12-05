import { DEFAULT_FACES } from './assets';

/** A punchable face. Custom faces point at a local object URL (never uploaded). */
export interface Face {
  id: string;
  name: string;
  src: string;
  custom: boolean;
}

export const MAX_NAME_LENGTH = 20;

let counter = 0;
const newId = () => `face-${Date.now().toString(36)}-${counter++}`;

export function defaultFaces(): Face[] {
  return DEFAULT_FACES.map((f) => ({ id: newId(), name: f.name, src: f.src, custom: false }));
}

/** "holiday_photo-2024.jpg" -> "Holiday photo 2024" */
function nameFromFile(file: File, fallback: string): string {
  const base = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[_\-.]+/g, ' ')
    .trim();
  if (!base) return fallback;
  const name = base.charAt(0).toUpperCase() + base.slice(1);
  return name.slice(0, MAX_NAME_LENGTH).trim();
}

export function faceFromFile(file: File, index: number): Face {
  return {
    id: newId(),
    name: nameFromFile(file, `Face ${index}`),
    src: URL.createObjectURL(file),
    custom: true,
  };
}

export function displayName(name: string, index: number): string {
  return name.trim() || `Face ${index + 1}`;
}

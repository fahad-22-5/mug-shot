// localStorage can throw (private mode, blocked storage), so every access is guarded.

// Keys keep the game's original name so existing high scores survive the rename to "Mug Shot!".
const BEST_KEY = 'punch-bag:best-score';
const MUTED_KEY = 'punch-bag:muted';

export function loadBest(): number {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveBest(score: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    /* storage unavailable: high score just won't persist */
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    /* ignore */
  }
}

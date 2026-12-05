// Default face photos, the fallback cartoon face and the boxing-glove cursors.

import champUrl from '../assets/faces/champ.jpg';
import rivalUrl from '../assets/faces/rival.jpg';

export const COMIC_FONT = 'Bangers, Impact, "Arial Black", sans-serif';

const toDataUrl =(svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const FACE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect width="256" height="256" fill="#7fd3ff"/>
  <g stroke="#1a1a1a" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="44" cy="142" rx="20" ry="28" fill="#ffc48a" stroke-width="6"/>
    <ellipse cx="212" cy="142" rx="20" ry="28" fill="#ffc48a" stroke-width="6"/>
    <ellipse cx="128" cy="144" rx="86" ry="96" fill="#ffc48a" stroke-width="6"/>
    <path d="M46 116 C38 52 92 26 130 30 C178 32 216 60 210 116 C196 90 178 82 162 70 C150 90 120 94 98 80 C86 96 66 104 46 116 Z" fill="#3b2314" stroke-width="6"/>
    <path d="M74 116 L114 106" stroke-width="9" fill="none"/>
    <path d="M142 104 L184 116" stroke-width="9" fill="none"/>
    <ellipse cx="96" cy="138" rx="16" ry="18" fill="#fff" stroke-width="5"/>
    <ellipse cx="162" cy="138" rx="16" ry="18" fill="#fff" stroke-width="5"/>
    <circle cx="101" cy="141" r="7" fill="#1a1a1a" stroke="none"/>
    <circle cx="157" cy="141" r="7" fill="#1a1a1a" stroke="none"/>
    <path d="M128 144 C120 164 118 172 134 174" fill="none" stroke-width="5"/>
    <path d="M92 192 C106 178 122 184 128 190 C134 184 150 178 164 192 C150 198 138 196 128 194 C118 196 106 198 92 192 Z" fill="#3b2314" stroke-width="4"/>
    <path d="M104 210 C120 220 146 218 162 204" fill="none" stroke-width="6"/>
  </g>
  <circle cx="76" cy="172" r="12" fill="#ff7a7a" opacity="0.55"/>
  <circle cx="182" cy="172" r="12" fill="#ff7a7a" opacity="0.55"/>
</svg>`;

export const DEFAULT_FACE_URL = toDataUrl(FACE_SVG);

/** The faces every player starts with. The cartoon above is only a fallback if an image fails to load. */
export const DEFAULT_FACES = [
  { name: 'Bad Shah', src: champUrl },
  { name: 'Ek Chaiwala', src: rivalUrl },
];

const GLOVE_BODY = `
  <g stroke="#111" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
    <rect x="15" y="33" width="18" height="11" rx="3" fill="#fff"/>
    <path d="M14 24 C12 12 18 5 27 5 C36 5 41 12 40 22 C39.5 30 35 34 28 34 L20 34 C16 34 14 30 14 24 Z" fill="#e8202f"/>
    <path d="M14 20 C8 19 7 27 11 29 C14 31 18 29 19 25" fill="#e8202f"/>
    <path d="M20 14 C24 11 31 11 35 14" fill="none" stroke="#fff" stroke-width="2" opacity="0.75"/>
  </g>`;

const GLOVE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">${GLOVE_BODY}</svg>`;

const GLOVE_PUNCH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
  <g stroke="#111" stroke-width="2.5" stroke-linecap="round">
    <path d="M6 10 L11 14"/><path d="M42 10 L37 14"/><path d="M24 1 L24 4"/>
  </g>
  <g transform="translate(24 26) scale(0.86) rotate(-12) translate(-24 -22)">${GLOVE_BODY}</g>
</svg>`;

export const GLOVE_CURSOR = `url("${toDataUrl(GLOVE_SVG)}") 26 12, pointer`;
export const GLOVE_PUNCH_CURSOR = `url("${toDataUrl(GLOVE_PUNCH_SVG)}") 26 12, pointer`;

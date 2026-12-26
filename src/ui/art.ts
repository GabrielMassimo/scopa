// Gezeichnetes der Oberfläche: Gegner, Farbzeichen, Symbole. Alles eigene SVG.
import type { Level, Suit } from '../game/types.ts'

const HAUT = '#e8c294', SCHATTEN = '#a5643a', TIEF = '#6e3b22', DUNKEL = '#17110f', CREME = '#f6ebd3'

/** Köpfe wie auf alten Plakaten: Licht von links, rechts fällt alles ins Dunkel */
export const PORTRAIT: Record<Level, string> = {
  leicht: `<svg viewBox="0 0 120 120">
    <rect width="120" height="120" fill="#1f3d2e"/>
    <path d="M8 122C10 100 34 94 60 94s50 6 52 28z" fill="#b93a22"/><path d="M60 94c26 0 50 6 52 28H62z" fill="#7d2015"/>
    <path d="M45 80h30v16L61 114 45 96z" fill="${SCHATTEN}"/><path d="M45 80h9l3 20 4 14-16-18z" fill="${HAUT}"/>
    <path d="M42 92l19 22-12 6-14-22zM78 92l-17 22 12 6 13-22z" fill="${CREME}"/><path d="M78 92l-17 22 12 6 13-22z" fill="#cdb893"/>
    <ellipse cx="35" cy="62" rx="5.5" ry="8" fill="${HAUT}"/><ellipse cx="85" cy="62" rx="5.5" ry="8" fill="${TIEF}"/>
    <path d="M37 46c0-20 46-20 46 0l-1 22c-1 14-12 24-22 24S39 82 38 68z" fill="${HAUT}"/>
    <path d="M62 34c12 0 21 4 21 12l-1 22c-1 14-12 24-22 24 5-3 5-8 3-12l-3-4 7-5-5-14z" fill="${SCHATTEN}"/>
    <path d="M33 56c-6-12-2-22 5-24-1-9 9-14 15-11 5-7 17-6 20 1 9-2 15 6 13 13 6 5 5 15 1 21-2-3-3-8-6-11-4 2-9 0-11-4-4 4-10 4-14 1-4 5-11 5-15 3-4 2-7 6-8 11z" fill="${DUNKEL}"/>
    <path d="M41 30c2-3 6-4 9-2M55 25c3-3 8-3 11 0M36 41c1-3 4-5 7-4" stroke="#4a3a30" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M43 52c3-4 8-4 12-1M66 49c4-3 9-2 12 2" stroke="${DUNKEL}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <ellipse cx="50" cy="59" rx="2.6" ry="3" fill="${DUNKEL}"/><ellipse cx="72" cy="59" rx="2.6" ry="3" fill="${DUNKEL}"/>
    <path d="M47 74c8 3 19 3 27-1-2 9-8 12-14 12s-11-4-13-11z" fill="${DUNKEL}"/><path d="M49 75.500c7 2 16 2 23-.8-.6 2.200-1.500 3.600-2.600 4.600-6 1.700-12 1.700-17.600.2-1.200-1-2.200-2.300-2.800-4z" fill="#fffaf0"/>
  </svg>`,
  mittel: `<svg viewBox="0 0 120 120">
    <rect width="120" height="120" fill="#7a1420"/>
    <path d="M10 122c2-20 24-26 50-26s48 6 50 26z" fill="#1d1a22"/><path d="M36 97c8 14 40 14 48 0l4 2c-8 20-48 20-56 0z" fill="#33303a"/>
    <ellipse cx="60" cy="15" rx="15" ry="11" fill="${DUNKEL}"/><path d="M49 11c4-4 9-5 14-4" stroke="#5a4a42" stroke-width="1.800" fill="none" stroke-linecap="round"/>
    <path d="M31 62c-5-26 8-42 29-42s34 16 29 42c-2 8-5 12-9 14H40c-4-2-7-6-9-14z" fill="${DUNKEL}"/>
    <path d="M48 80h24v17c-6 7-18 7-24 0z" fill="${SCHATTEN}"/><path d="M48 80h8l2 21c-4 0-8-1-10-4z" fill="${HAUT}"/>
    <path d="M39 54c0-16 9-24 21-24s21 8 21 24c0 20-9 36-21 36S39 74 39 54z" fill="${HAUT}"/>
    <path d="M62 30c12 1 19 9 19 24 0 20-9 36-21 36 4-3 4-7 2-11l-2-4 6-6-4-15z" fill="${SCHATTEN}"/>
    <path d="M60 28c-12 2-20 9-22 24-3-14 6-26 22-26s25 12 22 26c-2-15-10-22-22-24z" fill="${DUNKEL}"/>
    <path d="M44 27c-6 4-10 11-11 19M50 24c-3 1-5 2-7 4" stroke="#8d8078" stroke-width="2.200" fill="none" stroke-linecap="round"/>
    <path d="M43 49c3-3 8-3 11-1M66 48c3-2 8-2 11 1" stroke="${DUNKEL}" stroke-width="2.400" fill="none" stroke-linecap="round"/>
    <path d="M41 54l14 1.500c0 6-3 9-7 9-5 0-7-4-7-10.500zM79 54l-14 1.500c0 6 3 9 7 9 5 0 7-4 7-10.500z" fill="none" stroke="#e2a93b" stroke-width="2"/><path d="M55 56c3-1.500 7-1.500 10 0" stroke="#e2a93b" stroke-width="2" fill="none"/>
    <ellipse cx="49" cy="58.500" rx="2.300" ry="2.600" fill="${DUNKEL}"/><ellipse cx="71" cy="58.500" rx="2.300" ry="2.600" fill="${DUNKEL}"/>
    <path d="M51 78c4-3.500 7-3.500 9-2 2-1.500 5-1.500 9 2-4 5-14 5-18 0z" fill="#b01c28"/><path d="M51 78c6 1 12 1 18 0" stroke="#5c0d15" stroke-width="1.200" fill="none"/>
    <circle cx="36" cy="75" r="5" fill="none" stroke="#e2a93b" stroke-width="2.600"/><circle cx="84" cy="75" r="5" fill="none" stroke="#9c6e22" stroke-width="2.600"/>
    <g fill="${CREME}"><circle cx="42" cy="99" r="3"/><circle cx="48" cy="103" r="3.200"/><circle cx="55" cy="105.500" r="3.400"/></g><g fill="#bfa987"><circle cx="63" cy="105.800" r="3.400"/><circle cx="70.500" cy="103.500" r="3.200"/><circle cx="77" cy="99.500" r="3"/></g>
  </svg>`,
  schwer: `<svg viewBox="0 0 120 120">
    <rect width="120" height="120" fill="#22304a"/>
    <path d="M6 122c2-22 28-29 54-29s52 7 54 29z" fill="#4a3020"/><path d="M60 93c26 0 52 7 54 29H62z" fill="#2a1810"/>
    <path d="M46 82h28v12L60 118 44 94z" fill="${CREME}"/><path d="M64 88l10-2v8L60 118z" fill="#cdb893"/>
    <path d="M40 93l20 27-14 2-18-24zM80 93l-20 27 14 2 18-24z" fill="#1d120c"/>
    <ellipse cx="34" cy="64" rx="6" ry="10" fill="${HAUT}"/><ellipse cx="86" cy="64" rx="6" ry="10" fill="${TIEF}"/>
    <path d="M36 50h48l-1 22c-1 14-12 24-23 24S38 86 37 72z" fill="${HAUT}"/>
    <path d="M62 50h22l-1 22c-1 14-12 24-23 24l2-14-2-8 6-6-5-10z" fill="${SCHATTEN}"/>
    <path d="M36 52c-1 6-1 10 1 14l3-2V52zM84 52c1 6 1 10-1 14l-3-2V52z" fill="#d9d2c6"/>
    <path d="M26 48c-4-18 14-30 36-30 22 0 38 12 34 30-10-5-22-7-35-7s-25 2-35 7z" fill="#5b5148"/><path d="M62 18c22 0 38 12 34 30-8-4-17-6-26-7z" fill="#37302a"/>
    <path d="M26 48c8-7 22-9 35-9s27 2 35 9c-4 7-18 8-35 8s-31-1-35-8z" fill="#1a1512"/><path d="M32 47c8-4 18-5 28-5" stroke="#6d6257" stroke-width="1.600" fill="none" stroke-linecap="round"/>
    <path d="M40 62c3-5 10-5 15-1l-2 3c-4-3-8-3-13-2zM80 62c-3-5-10-5-15-1l2 3c4-3 8-3 13-2z" fill="${CREME}"/>
    <path d="M44 67c3-1.500 6-1.500 9 0M68 67c3-1.500 6-1.500 9 0" stroke="${DUNKEL}" stroke-width="2.200" fill="none" stroke-linecap="round"/>
    <path d="M60 60c-1 6-4 10-6 14 1 4 11 4 13 0-2-4-4-8-4-14z" fill="#d9a26e"/><path d="M62 60c1 6 3 10 5 14-1 3-4 3.500-6 3z" fill="${TIEF}"/>
    <path d="M38 84c4-9 14-11 22-6 8-5 18-3 22 6-6 5-15 5-22-1-7 6-16 6-22 1z" fill="#fffaf0"/><path d="M61 78c8-5 17-3 21 6-6 5-15 5-22-1z" fill="#cbbfa9"/>
  </svg>`,
}

/** Farbzeichen, stark vereinfacht */
export const SUIT_ICON: Record<Suit, string> = {
  ori: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500" fill="#e2a93b" stroke="#8a5a14" stroke-width="1.200"/><circle cx="12" cy="12" r="6" fill="none" stroke="#b93a22" stroke-width="1.400"/><path d="M12 7l1.400 3.600L17 12l-3.600 1.400L12 17l-1.400-3.600L7 12l3.600-1.400z" fill="#8a5a14"/></svg>`,
  coppe: `<svg viewBox="0 0 24 24"><path d="M4.500 3h15c0 7-3 10.500-6 11.500v3.500l4 3h-11l4-3v-3.500C7.500 13.500 4.500 10 4.500 3z" fill="#b93a22" stroke="#5c0d15" stroke-width="1.200" stroke-linejoin="round"/><path d="M5.200 6.500h13.600" stroke="#e2a93b" stroke-width="1.600"/></svg>`,
  spade: `<svg viewBox="0 0 24 24"><path d="M20.500 2.500l-1 5L9.500 17.500l-3-3L16 4z" fill="#7f97bd" stroke="#1b2f55" stroke-width="1.200" stroke-linejoin="round"/><path d="M4.500 13l6.500 6.500M7.500 16.500l-4.500 4.500" stroke="#b98a3e" stroke-width="2.400" stroke-linecap="round"/></svg>`,
  bastoni: `<svg viewBox="0 0 24 24"><path d="M19 2c3 1 3.500 4 2 6L7.500 21.500 3 21l-.5-4L15 3.500C16 2.200 17.500 1.600 19 2z" fill="#3f8152" stroke="#17402a" stroke-width="1.200" stroke-linejoin="round"/><path d="M10 11.500L7.500 9M13.500 13.500l2.500 1.500M14 7l-1-2.500" stroke="#17402a" stroke-width="1.800" stroke-linecap="round"/></svg>`,
}
/** Genommene Karten, Scopa (Besen), Menü */
export const ICON = {
  karten: '<svg viewBox="0 0 20 20"><path d="M7.500 3.200l7.800 1.400a1 1 0 01.8 1.200L14.300 15a1 1 0 01-1.200.8" fill="none" stroke="currentColor" stroke-width="1.400"/><rect x="4" y="3.500" width="8" height="12.500" rx="1.200" fill="none" stroke="currentColor" stroke-width="1.400"/></svg>',
  scopa: '<svg viewBox="0 0 20 20"><path d="M17 2.500L10.500 9" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/><path d="M8.500 7.500l4 4c-1 4-4.500 6.500-9.500 6 0-5 1.500-9 5.500-10z" fill="currentColor"/><path d="M4.500 16l3.200-4M7.500 16.300l2-3.300" stroke="#120e0c" stroke-width="1" stroke-linecap="round"/></svg>',
  zu: '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></svg>',
}

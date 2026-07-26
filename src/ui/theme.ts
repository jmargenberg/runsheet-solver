/** Programmatic access to the 3a design tokens for places CSS variables
 *  can't reach (SVG charts, pdfmake, per-performer colour assignment). */
export const theme = {
  paper: '#efe9e0',
  paperWarm: '#faf4ef',
  panel: '#fffdfb',
  rail: '#f4e9e1',
  plum: '#5c2e4f',
  plumDeep: '#3d2334',
  plumSoft: '#7a5e70',
  plumMuted: '#8a6f80',
  plumFaint: '#9a7f90',
  plumGhost: '#a890a0',
  gold: '#c4943a',
  sage: '#7a9471',
  heat0: '#b3223a',
  heat1: '#d95b25',
  heat1Ink: '#a8440f',
  heat2: '#e08a2e',
  heat3: '#c9a145',
} as const;

/** Distinct, non-red palette for the multi-show highlight mode — each split
 *  performer gets their own colour (spec §6.2b). Reds are reserved for heat. */
export const multiShowPalette = [
  '#5c2e4f', // plum
  '#2e6e91', // teal-blue
  '#7a9471', // sage
  '#8a6d3b', // ochre
  '#4b5aa7', // indigo
  '#2f7d6d', // deep teal
  '#9a6a8f', // orchid
  '#5e7d3a', // olive
  '#356fb5', // cerulean
  '#7d5aa0', // violet
  '#3f8577', // jade
  '#a0813c', // brass
  '#4a708c', // slate blue
  '#6d5a9e', // amethyst
  '#557a52', // fern
  '#8c5f7d', // mauve
] as const;

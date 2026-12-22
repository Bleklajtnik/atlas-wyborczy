// Kolory i klasy dla wszystkich trybów mapy: progi (breaks), palety, opisy do legendy
// oraz funkcje mix (mieszanie kolorów) i classColor (wybór klasy). Używane przez paint.js, Legend.jsx i Tooltip.jsx.

export const NO_DATA = '#ececec';

/** Kolor „#rrggbb” -> tablica trzech liczb 0..255. */
function hexToRgb(hex) {
  const red = parseInt(hex.slice(1, 3), 16);
  const green = parseInt(hex.slice(3, 5), 16);
  const blue = parseInt(hex.slice(5, 7), 16);
  return [red, green, blue];
}

/** Liczba 0..255 -> dwa znaki szesnastkowe, np. 5 -> „05”. */
function toHex(value) {
  return value.toString(16).padStart(2, '0');
}

/** Miesza dwa kolory: t = 0 daje kolor a, t = 1 daje kolor b, 0.5 – kolor pośrodku. */
export function mix(a, b, t) {
  const colorA = hexToRgb(a);
  const colorB = hexToRgb(b);
  let result = '#';
  for (let i = 0; i < 3; i++) {
    const value = Math.round(colorA[i] + (colorB[i] - colorA[i]) * t);
    result = result + toHex(value);
  }
  return result;
}

/** Kolor klasy, do której należy wartość: breaks to granice klas, colors ma o jeden element więcej. */
export function classColor(value, breaks, colors) {
  if (value === null) {
    return NO_DATA;
  }
  let classNumber = 0;
  while (classNumber < breaks.length && value >= breaks[classNumber]) {
    classNumber = classNumber + 1;
  }
  return colors[classNumber];
}

// Poparcie ugrupowania: stałe progi, dzięki czemu mapy z różnych lat są porównywalne
export const SHARE_BREAKS = [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6];
export const SHARE_LABELS = ['< 5%', '5–10%', '10–20%', '20–30%', '30–40%', '40–50%', '50–60%', '≥ 60%'];

/** 8 odcieni koloru ugrupowania: 7 coraz mocniejszych zmieszanych z bielą i ostatni przyciemniony. */
export function shareColors(color) {
  const steps = [0.1, 0.22, 0.36, 0.5, 0.66, 0.82, 1.0];
  const colors = [];
  for (const step of steps) {
    colors.push(mix('#f9f9f7', color, step));
  }
  colors.push(mix(color, '#000000', 0.3));
  return colors;
}

export const TURNOUT_BREAKS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
export const TURNOUT_COLORS = ['#f3f0f8', '#d9d6ea', '#b7bddb', '#8fa9cc', '#5f8fbe', '#2f6fa7', '#0f4c81'];
export const TURNOUT_LABELS = ['< 30%', '30–40%', '40–50%', '50–60%', '60–70%', '70–80%', '≥ 80%'];

// Zmiana w punktach procentowych: brąz = spadek, zieleń morska = wzrost
export const CHANGE_BREAKS = [-0.15, -0.08, -0.03, -0.01, 0.01, 0.03, 0.08, 0.15];
export const CHANGE_COLORS = ['#7a3e1d', '#b5763f', '#dcb07a', '#efdcbd', '#f4f2ee', '#c2e0dc', '#7fbfb6', '#3b8f86', '#0f5f58'];
export const CHANGE_LABELS = ['< −15 pp', '−15…−8', '−8…−3', '−3…−1', '±1 pp', '+1…+3', '+3…+8', '+8…+15', '> +15 pp'];

// Kody klastrów LISA z biblioteki esda: 1 = HH, 2 = LH, 3 = LL, 4 = HL; 0 = brak istotnego klastra
export const LISA_COLORS = { 1: '#c62828', 2: '#90caf9', 3: '#1565c0', 4: '#ef9a9a', 0: '#efefef' };
export const LISA_LABELS = {
  1: 'Wysoki–Wysoki (hot spot)',
  3: 'Niski–Niski (cold spot)',
  4: 'Wysoki–Niski (odstający)',
  2: 'Niski–Wysoki (odstający)',
  0: 'nieistotne (p ≥ 0,05)',
};
// kolejność klastrów w legendzie
export const LISA_ORDER = [1, 3, 4, 2, 0];

// Tryb „zwycięzca”: im mniejszy udział zwycięzcy, tym jaśniejszy (bardziej zmieszany z bielą) kolor
export const WINNER_STEPS = [
  { minShare: 0.5, strength: 1, label: '≥ 50%' },
  { minShare: 0.4, strength: 0.82, label: '40–50%' },
  { minShare: 0.3, strength: 0.64, label: '30–40%' },
  { minShare: 0, strength: 0.46, label: '< 30%' },
];

/** Kolor jednostki w trybie „zwycięzca”: kolor ugrupowania rozjaśniony zależnie od jego udziału. */
export function winnerColor(color, share) {
  for (const step of WINNER_STEPS) {
    if (share >= step.minShare) {
      return mix('#ffffff', color, step.strength);
    }
  }
  return mix('#ffffff', color, 0.46);
}

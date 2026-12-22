// Formatowanie liczb po polsku: liczby całkowite ze spacjami, procenty i punkty procentowe z przecinkiem,
// skrócone nazwy komitetów. Używane przez Tooltip, DetailPanel i AboutPanel.

const numberFormat = new Intl.NumberFormat('pl-PL');

/** 1357214 -> „1 357 214” */
export function fmtInt(n) {
  if (n === null || n === undefined) {
    return '–';
  }
  return numberFormat.format(Math.round(n));
}

/** Ułamek -> tekst z jednym miejscem po przecinku, np. 0.423 -> „42,3”. */
function percentText(value) {
  const percent = (value * 100).toFixed(1);
  return percent.replace('.', ',');
}

/** 0.423 -> „42,3%” */
export function fmtPct(value) {
  if (value === null || value === undefined) {
    return '–';
  }
  return percentText(value) + '%';
}

/** Zmiana w punktach procentowych: 0.051 -> „+5,1 pp” */
export function fmtPp(value) {
  if (value === null || value === undefined) {
    return '–';
  }
  let sign = '';
  if (value > 0) {
    sign = '+';
  }
  return sign + percentText(value) + ' pp';
}

// początek pełnej nazwy komitetu -> skrót (kolejność ważna: najpierw dłuższe)
const COMMITTEE_PREFIXES = [
  ['KOALICYJNY KOMITET WYBORCZY ', 'KKW '],
  ['KOMITET WYBORCZY WYBORCÓW ', 'KWW '],
  ['KOMITET WYBORCZY ', 'KW '],
];

/** Skraca nazwę komitetu: „KOMITET WYBORCZY NOWA LEWICA” -> „KW NOWA LEWICA”. */
export function shortCommittee(name) {
  // porównujemy wielkimi literami, bo w starszych plikach nazwy są pisane „Komitet Wyborczy ...”
  const upperName = name.toUpperCase();
  for (const [prefix, short] of COMMITTEE_PREFIXES) {
    if (upperName.startsWith(prefix)) {
      return short + name.slice(prefix.length);
    }
  }
  return name;
}

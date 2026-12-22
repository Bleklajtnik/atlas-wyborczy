// Zamienia wyniki wyborów na kolory mapy: dla wybranego trybu, poziomu i roku zwraca kolor i wartość każdej jednostki
// oraz opis legendy. Korzysta z derive.js (obliczenia) i colors.js (palety).

import { groupById, groupIndexFor, unitStats, variableValue } from './derive';
import {
  CHANGE_BREAKS, CHANGE_COLORS, CHANGE_LABELS, LISA_COLORS, LISA_LABELS, LISA_ORDER, NO_DATA, SHARE_BREAKS, SHARE_LABELS,
  TURNOUT_BREAKS, TURNOUT_COLORS, TURNOUT_LABELS, classColor, shareColors, winnerColor,
} from './colors';

/**
 * Główna funkcja: dla wybranego poziomu, roku i trybu zwraca obiekt „paint”:
 *   colors  – { idJednostki: kolor }  (MapView ustawia z tego feature-state)
 *   values  – { idJednostki: liczba } (pokazywane w tooltipie)
 *   legend  – [{ color, label }], title, subtitle – dla legendy
 */
export function computePaint(data, params) {
  if (params.mode === 'winner') {
    return paintWinner(data, params);
  }
  if (params.mode === 'party') {
    return paintParty(data, params);
  }
  if (params.mode === 'turnout') {
    return paintTurnout(data, params);
  }
  if (params.mode === 'change') {
    return paintChange(data, params);
  }
  return paintLisa(data, params);
}

function variableLabel(meta, variable) {
  if (variable === 'turnout') {
    return 'Frekwencja';
  }
  return groupById(meta, variable).short;
}

/** Legenda z dwóch tablic tej samej długości: kolory i opisy. */
function legendFrom(colors, labels) {
  const legend = [];
  for (let i = 0; i < colors.length; i++) {
    legend.push({ color: colors[i], label: labels[i] });
  }
  return legend;
}

/** Legenda trybu „zwycięzca”: ugrupowania od największej liczby wygranych jednostek. */
function winnerLegend(meta, winCount) {
  const groups = Object.keys(winCount);
  groups.sort(function (a, b) {
    return winCount[b] - winCount[a];
  });
  const legend = [];
  for (const group of groups) {
    const info = groupById(meta, group);
    legend.push({ color: info.color, label: `${info.short} (${winCount[group]})` });
  }
  return legend;
}

function paintWinner(data, params) {
  const groupIndex = groupIndexFor(data.meta, params.year);
  const colors = {};
  const values = {};
  const winCount = {};
  for (const unit of data.meta.units[params.level]) {
    const stats = unitStats(data.results[params.level][params.year][unit.id], groupIndex);
    if (stats === null || stats.winner === null) {
      colors[unit.id] = NO_DATA;
      values[unit.id] = null;
      continue;
    }
    const group = stats.winner.g;
    colors[unit.id] = winnerColor(groupById(data.meta, group).color, stats.winner.share);
    values[unit.id] = stats.winner.share;
    if (winCount[group] === undefined) {
      winCount[group] = 0;
    }
    winCount[group] = winCount[group] + 1;
  }
  const legend = winnerLegend(data.meta, winCount);
  return { kind: 'winner', colors, values, legend, title: `Zwycięskie ugrupowanie · ${params.year}`, subtitle: 'nasycenie koloru = udział zwycięzcy' };
}

function paintParty(data, params) {
  const groupIndex = groupIndexFor(data.meta, params.year);
  const palette = shareColors(groupById(data.meta, params.party).color);
  const colors = {};
  const values = {};
  for (const unit of data.meta.units[params.level]) {
    const value = variableValue(data.results[params.level][params.year][unit.id], groupIndex, params.party);
    values[unit.id] = value;
    colors[unit.id] = classColor(value, SHARE_BREAKS, palette);
  }
  let subtitle = '% głosów ważnych';
  if (groupIndex[params.party] === undefined) {
    subtitle = 'ugrupowanie nie startowało w tym roku';
  }
  const title = `Poparcie: ${variableLabel(data.meta, params.party)} · ${params.year}`;
  return { kind: 'party', colors, values, legend: legendFrom(palette, SHARE_LABELS), title, subtitle };
}

function paintTurnout(data, params) {
  const groupIndex = groupIndexFor(data.meta, params.year);
  const colors = {};
  const values = {};
  for (const unit of data.meta.units[params.level]) {
    const value = variableValue(data.results[params.level][params.year][unit.id], groupIndex, 'turnout');
    values[unit.id] = value;
    colors[unit.id] = classColor(value, TURNOUT_BREAKS, TURNOUT_COLORS);
  }
  const legend = legendFrom(TURNOUT_COLORS, TURNOUT_LABELS);
  return { kind: 'turnout', colors, values, legend, title: `Frekwencja · ${params.year}`, subtitle: 'karty wydane / uprawnieni' };
}

/** Różnica wartości między rokiem year a rokiem odniesienia year2 (w ułamku, np. 0,05 = 5 pp). */
function paintChange(data, params) {
  const indexNow = groupIndexFor(data.meta, params.year);
  const indexBefore = groupIndexFor(data.meta, params.year2);
  const colors = {};
  const values = {};
  for (const unit of data.meta.units[params.level]) {
    const now = variableValue(data.results[params.level][params.year][unit.id], indexNow, params.party);
    const before = variableValue(data.results[params.level][params.year2][unit.id], indexBefore, params.party);
    let difference = null;
    if (now !== null && before !== null) {
      difference = now - before;
    }
    values[unit.id] = difference;
    colors[unit.id] = classColor(difference, CHANGE_BREAKS, CHANGE_COLORS);
  }
  let subtitle = 'różnica w punktach procentowych';
  const startedBoth = indexNow[params.party] !== undefined && indexBefore[params.party] !== undefined;
  if (params.party !== 'turnout' && !startedBoth) {
    subtitle = 'brak ugrupowania w jednym z lat';
  }
  const title = `Zmiana: ${variableLabel(data.meta, params.party)} · ${params.year2} → ${params.year}`;
  return { kind: 'change', colors, values, legend: legendFrom(CHANGE_COLORS, CHANGE_LABELS), title, subtitle };
}

function lisaSubtitle(level, clusters, moran) {
  if (level !== 'gminy') {
    return 'analiza dostępna na poziomie gmin';
  }
  if (clusters === undefined) {
    return 'brak analizy dla tej zmiennej (wynik < 3% w kraju)';
  }
  const moranText = moran.I.toFixed(3).replace('.', ',');
  return `Moran I = ${moranText} (p = ${moran.p}), sąsiedztwo queen, 999 permutacji`;
}

/** Klastry LISA policzone w pipeline (spatial/<rok>.json) – tylko dla gmin. */
function paintLisa(data, params) {
  const groupIndex = groupIndexFor(data.meta, params.year);
  const spatial = data.spatial[params.year];
  let clusters = undefined;
  if (params.level === 'gminy') {
    clusters = spatial.lisa[params.party];
  }
  const colors = {};
  const values = {};
  for (const unit of data.meta.units[params.level]) {
    colors[unit.id] = NO_DATA;
    if (clusters !== undefined) {
      // w pliku są tylko gminy z istotnym klastrem; brak wpisu = klasa 0 (nieistotne)
      let cluster = clusters[unit.id];
      if (cluster === undefined) {
        cluster = 0;
      }
      colors[unit.id] = LISA_COLORS[cluster];
    }
    values[unit.id] = variableValue(data.results[params.level][params.year][unit.id], groupIndex, params.party);
  }
  const legend = [];
  for (const cluster of LISA_ORDER) {
    legend.push({ color: LISA_COLORS[cluster], label: LISA_LABELS[cluster] });
  }
  let clustersForTooltip = {};
  if (clusters !== undefined) {
    clustersForTooltip = clusters;
  }
  const subtitle = lisaSubtitle(params.level, clusters, spatial.moran[params.party]);
  const title = `Klastry LISA: ${variableLabel(data.meta, params.party)} · ${params.year}`;
  return { kind: 'lisa', colors, values, clusters: clustersForTooltip, legend, title, subtitle };
}

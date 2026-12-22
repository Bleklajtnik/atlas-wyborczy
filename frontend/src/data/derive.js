// Obliczenia na wynikach jednej jednostki: sumowanie głosów komitetów w ugrupowania, udziały, frekwencja, zwycięzca.
// Używane przez paint.js, Tooltip, DetailPanel, TopBar i SearchBox.

/**
 * W plikach wyników głosy są tablicą k[] w kolejności komitetów z meta.committees[rok].
 * Ta funkcja zwraca, które pozycje tablicy należą do którego ugrupowania, np. { PIS: [3], PO: [5], INNE: [0, 6] }.
 */
export function groupIndexFor(meta, year) {
  const index = {};
  const committees = meta.committees[year];
  for (let i = 0; i < committees.length; i++) {
    const group = committees[i].g;
    if (index[group] === undefined) {
      index[group] = [];
    }
    index[group].push(i);
  }
  return index;
}

/** Suma głosów każdego ugrupowania w jednej jednostce. */
export function groupVotes(rec, groupIndex) {
  const votes = {};
  for (const group in groupIndex) {
    let sum = 0;
    for (const position of groupIndex[group]) {
      sum = sum + rec.k[position];
    }
    votes[group] = sum;
  }
  return votes;
}

/** Udziały ugrupowań (0..1), frekwencja i zwycięzca dla jednej jednostki; null, gdy brak danych. */
export function unitStats(rec, groupIndex) {
  if (!rec) {
    return null;
  }
  const votes = groupVotes(rec, groupIndex);
  const shares = {};
  let winner = null;
  for (const group in votes) {
    shares[group] = 0;
    if (rec.v > 0) {
      shares[group] = votes[group] / rec.v;
    }
    // „Inne” to suma wielu małych komitetów, więc nie może być zwycięzcą
    if (group === 'INNE') {
      continue;
    }
    if (winner === null || shares[group] > shares[winner]) {
      winner = group;
    }
  }
  let turnout = 0;
  if (rec.e > 0) {
    turnout = rec.c / rec.e;
  }
  let winnerInfo = null;
  if (winner !== null && rec.v > 0) {
    winnerInfo = { g: winner, share: shares[winner] };
  }
  return { valid: rec.v, eligible: rec.e, turnout: turnout, votes: votes, shares: shares, winner: winnerInfo };
}

/** Frekwencja (variable = 'turnout') albo udział ugrupowania; wartość 0..1 lub null, gdy nie da się policzyć. */
export function variableValue(rec, groupIndex, variable) {
  if (!rec) {
    return null;
  }
  if (variable === 'turnout') {
    if (rec.e > 0) {
      return rec.c / rec.e;
    }
    return null;
  }
  // ugrupowanie nie startowało w tym roku albo w jednostce nie ma głosów ważnych
  if (groupIndex[variable] === undefined || !rec.v) {
    return null;
  }
  let votes = 0;
  for (const position of groupIndex[variable]) {
    votes = votes + rec.k[position];
  }
  return votes / rec.v;
}

/** Ugrupowania (bez „Inne”), które startowały w co najmniej jednym roku – do listy wyboru. */
export function groupsInAnyYear(meta) {
  const used = {};
  for (const year of meta.years) {
    for (const committee of meta.committees[year]) {
      used[committee.g] = true;
    }
  }
  const result = [];
  for (const group of meta.groups) {
    if (used[group.id] && group.id !== 'INNE') {
      result.push(group.id);
    }
  }
  return result;
}

export function groupById(meta, id) {
  for (const group of meta.groups) {
    if (group.id === id) {
      return group;
    }
  }
  return null;
}

/** Tekst do wyszukiwania: małe litery, bez polskich znaków („Łódź” -> „lodz”). */
export function normalize(text) {
  let result = text.toLowerCase();
  // NFD rozbija litery z ogonkami na literę + znak diakrytyczny (np. „ó” -> „o” + „´”), które potem usuwamy
  result = result.normalize('NFD');
  result = result.replace(/[̀-ͯ]/g, '');
  // „ł” nie rozbija się w NFD, więc zamieniamy ją osobno
  result = result.replaceAll('ł', 'l');
  return result;
}

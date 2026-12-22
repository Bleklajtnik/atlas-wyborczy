// Wyszukiwarka gmin, powiatów i województw po nazwie (działa też bez polskich znaków).
// Lista jednostek pochodzi z meta.json; wybrany wynik przekazujemy do App.jsx funkcją onPick.

import { useState } from 'react';
import { normalize } from '../data/derive';
import { LEVEL_SINGULAR } from '../labels';

const MAX_HITS = 12;

/** Lista wszystkich jednostek do przeszukiwania; w polu key nazwa bez polskich znaków. */
function buildIndex(meta) {
  const items = [];
  for (const unit of meta.units.wojewodztwa) {
    items.push({ id: unit.id, level: 'wojewodztwa', name: unit.n, sub: '', key: normalize(unit.n) });
  }
  for (const unit of meta.units.powiaty) {
    items.push({ id: unit.id, level: 'powiaty', name: unit.n, sub: `woj. ${unit.w}`, key: normalize(unit.n) });
  }
  for (const unit of meta.units.gminy) {
    items.push({ id: unit.id, level: 'gminy', name: unit.n, sub: `pow. ${unit.p}, woj. ${unit.w}`, key: normalize(unit.n) });
  }
  return items;
}

/** Najpierw nazwy zaczynające się od wpisanego tekstu, potem zawierające go w środku; najwyżej 12 wyników. */
function findHits(index, query) {
  const text = normalize(query);
  if (text.length < 2) {
    return [];
  }
  const startsWith = [];
  const contains = [];
  for (const item of index) {
    if (item.key.startsWith(text)) {
      startsWith.push(item);
    } else if (item.key.includes(text)) {
      contains.push(item);
    }
  }
  const hits = startsWith.concat(contains);
  return hits.slice(0, MAX_HITS);
}

export function SearchBox({ meta, onPick }) {
  const [query, setQuery] = useState('');
  const index = buildIndex(meta);
  const hits = findHits(index, query);

  function pick(hit) {
    onPick(hit.id, hit.level);
    setQuery('');
  }

  // Enter wybiera pierwszy wynik
  function handleKeyDown(event) {
    if (event.key === 'Enter' && hits.length > 0) {
      pick(hits[0]);
    }
  }

  const listItems = [];
  for (const hit of hits) {
    let description = LEVEL_SINGULAR[hit.level];
    if (hit.sub !== '') {
      description = description + ' · ' + hit.sub;
    }
    // onMouseDown zamiast onClick: działa, zanim pole wyszukiwania straci fokus
    listItems.push(
      <li key={hit.level + '-' + hit.id} onMouseDown={() => pick(hit)}>
        <span className="hit-name">{hit.name}</span>
        <span className="hit-sub">{description}</span>
      </li>,
    );
  }

  return (
    <div className="search">
      <input
        type="search"
        placeholder="Szukaj gminy, powiatu, województwa…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      {hits.length > 0 && <ul className="search-results">{listItems}</ul>}
    </div>
  );
}

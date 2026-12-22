// Okienko z informacjami o jednostce pod kursorem: nazwa, wartość z bieżącego trybu mapy, trzy największe ugrupowania
// i frekwencja. Pokazuje je MapView; obliczenia pochodzą z data/derive.js.

import { groupById, groupIndexFor, unitStats } from '../data/derive';
import { LISA_LABELS } from '../data/colors';
import { fmtInt, fmtPct, fmtPp } from '../utils/format';
import { LEVEL_SINGULAR, TYPE_LABELS } from '../labels';

/** Główna liczba w tooltipie – zależy od trybu mapy (w trybie „zwycięzca” jej nie ma). */
function mainValue(paint, unitId) {
  const value = paint.values[unitId];
  if (paint.kind === 'change') {
    return fmtPp(value);
  }
  if (paint.kind === 'party' || paint.kind === 'turnout') {
    return fmtPct(value);
  }
  if (paint.kind === 'lisa') {
    let cluster = paint.clusters[unitId];
    if (cluster === undefined) {
      cluster = 0;
    }
    return LISA_LABELS[cluster] + ' · ' + fmtPct(value);
  }
  return null;
}

/** Trzy ugrupowania z najwyższym udziałem (bez „Inne”). */
function topGroups(shares) {
  const groups = [];
  for (const group in shares) {
    if (group !== 'INNE') {
      groups.push(group);
    }
  }
  groups.sort(function (a, b) {
    return shares[b] - shares[a];
  });
  return groups.slice(0, 3);
}

/** Opis pod nazwą: poziom, typ gminy, powiat, województwo (tylko te, które są znane). */
function unitDescription(unit, level) {
  let text = LEVEL_SINGULAR[level];
  if (unit.ty) {
    text = text + ' · ' + TYPE_LABELS[unit.ty];
  }
  if (unit.p) {
    text = text + ' · pow. ' + unit.p;
  }
  if (unit.w) {
    text = text + ' · woj. ' + unit.w;
  }
  return text;
}

function findUnit(units, unitId) {
  for (const unit of units) {
    if (unit.id === unitId) {
      return unit;
    }
  }
  return null;
}

function resultsTable(meta, stats) {
  const rows = [];
  for (const group of topGroups(stats.shares)) {
    const info = groupById(meta, group);
    rows.push(
      <tr key={group}>
        <td><span className="swatch" style={{ background: info.color }} />{info.short}</td>
        <td className="num">{fmtPct(stats.shares[group])}</td>
      </tr>,
    );
  }
  return (
    <table className="tooltip-table">
      <tbody>
        {rows}
        <tr className="tooltip-turnout"><td>Frekwencja</td><td className="num">{fmtPct(stats.turnout)}</td></tr>
        <tr><td>Głosy ważne</td><td className="num">{fmtInt(stats.valid)}</td></tr>
      </tbody>
    </table>
  );
}

export function Tooltip({ x, y, unitId, data, level, year, paint }) {
  const unit = findUnit(data.meta.units[level], unitId);
  if (unit === null) {
    return null;
  }
  const rec = data.results[level][year][unitId];
  const stats = unitStats(rec, groupIndexFor(data.meta, year));
  const main = mainValue(paint, unitId);
  // okienko 14 px od kursora, ale nie dalej niż do prawej krawędzi okna (tooltip ma ok. 270 px szerokości)
  const left = Math.min(x + 14, window.innerWidth - 280);

  return (
    <div className="tooltip" style={{ left: left, top: y + 14 }}>
      <div className="tooltip-title">{unit.n}</div>
      <div className="tooltip-sub">{unitDescription(unit, level)}</div>
      {rec && rec.inh && <div className="tooltip-note">W {year} r. część innej gminy – pokazano jej wyniki</div>}
      {main !== null && <div className="tooltip-main">{main}</div>}
      {stats !== null && resultsTable(data.meta, stats)}
      {stats === null && <div className="muted">brak danych</div>}
      <div className="tooltip-hint">kliknij, aby zobaczyć szczegóły</div>
    </div>
  );
}

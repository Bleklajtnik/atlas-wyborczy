// Panel boczny po kliknięciu jednostki: tabela wyników komitetów w wybranym roku i wykres liniowy (Recharts)
// poparcia ugrupowań w latach 2005–2023. Udziały liczone funkcjami z data/derive.js.

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { groupById, groupIndexFor, unitStats } from '../data/derive';
import { fmtInt, fmtPct, shortCommittee } from '../utils/format';
import { LEVEL_SINGULAR, TYPE_LABELS } from '../labels';

/**
 * Dane do wykresu: jeden wiersz na rok, np. { year: 2005, PIS: 27.0, PO: 24.1 } (udziały w %).
 * Na wykresie zostają tylko ugrupowania, które choć raz miały w tej jednostce co najmniej 5%.
 */
function supportOverTime(data, level, unitId) {
  const rows = [];
  const maxShare = {};
  for (const year of data.meta.years) {
    const stats = unitStats(data.results[level][year][unitId], groupIndexFor(data.meta, year));
    const row = { year: year };
    if (stats !== null) {
      for (const group in stats.shares) {
        if (group === 'INNE') {
          continue;
        }
        // procent z jednym miejscem po przecinku, np. 0.12345 -> 12.3
        row[group] = Math.round(stats.shares[group] * 1000) / 10;
        if (maxShare[group] === undefined || stats.shares[group] > maxShare[group]) {
          maxShare[group] = stats.shares[group];
        }
      }
    }
    rows.push(row);
  }
  const groups = [];
  for (const group in maxShare) {
    if (maxShare[group] >= 0.05) {
      groups.push(group);
    }
  }
  return { rows: rows, groups: groups };
}

/** Komitety, które dostały głosy w tej jednostce, od największej liczby głosów. */
function committeeRows(meta, year, rec) {
  const rows = [];
  const committees = meta.committees[year];
  for (let i = 0; i < committees.length; i++) {
    if (rec.k[i] > 0) {
      rows.push({ name: committees[i].n, group: committees[i].g, votes: rec.k[i] });
    }
  }
  rows.sort(function (a, b) {
    return b.votes - a.votes;
  });
  return rows;
}

function findUnit(units, unitId) {
  for (const unit of units) {
    if (unit.id === unitId) {
      return unit;
    }
  }
  return null;
}

function resultsTable(meta, year, rec, stats) {
  const rows = [];
  for (const row of committeeRows(meta, year, rec)) {
    rows.push(
      <tr key={row.name}>
        <td><span className="swatch" style={{ background: groupById(meta, row.group).color }} />{shortCommittee(row.name)}</td>
        <td className="num">{fmtInt(row.votes)}</td>
        <td className="num">{fmtPct(row.votes / stats.valid)}</td>
      </tr>,
    );
  }
  return (
    <table className="table">
      <thead><tr><th>komitet</th><th className="num">głosy</th><th className="num">%</th></tr></thead>
      <tbody>{rows}</tbody>
    </table>
  );
}

function supportChart(meta, chart) {
  const lines = [];
  for (const group of chart.groups) {
    const color = groupById(meta, group).color;
    lines.push(<Line key={group} dataKey={group} stroke={color} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />);
  }
  // w podpowiedzi i legendzie wykresu pokazujemy krótką nazwę ugrupowania zamiast jego id
  function tooltipText(value, group) {
    return [value + '%', groupById(meta, group).short];
  }
  function legendText(group) {
    return groupById(meta, group).short;
  }
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={chart.rows} margin={{ left: -16, right: 12, top: 8, bottom: 0 }}>
        <CartesianGrid stroke="#e8e8e8" vertical={false} />
        <XAxis dataKey="year" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} unit="%" />
        <Tooltip formatter={tooltipText} />
        <Legend wrapperStyle={{ fontSize: 11 }} formatter={legendText} />
        {lines}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DetailPanel({ data, level, year, unitId, onClose, onShow }) {
  const unit = findUnit(data.meta.units[level], unitId);
  if (unit === null) {
    return null;
  }
  const rec = data.results[level][year][unitId];
  const stats = unitStats(rec, groupIndexFor(data.meta, year));
  const chart = supportOverTime(data, level, unitId);

  let kicker = LEVEL_SINGULAR[level];
  if (unit.ty) {
    kicker = kicker + ' · ' + TYPE_LABELS[unit.ty];
  }
  let place = '';
  if (unit.p) {
    place = place + 'pow. ' + unit.p + ' · ';
  }
  if (unit.w) {
    place = place + 'woj. ' + unit.w + ' · ';
  }

  return (
    <div className="panel-body">
      <div className="panel-head">
        <div>
          <div className="panel-kicker">{kicker}</div>
          <h2>{unit.n}</h2>
          <div className="muted">{place}TERYT {unit.id}</div>
        </div>
        <div className="panel-actions">
          <button className="btn small" onClick={onShow}>Pokaż</button>
          <button className="btn small" onClick={onClose}>✕</button>
        </div>
      </div>

      {rec && rec.inh && <div className="note">W {year} r. obszar ten należał do innej gminy; pokazano jej wyniki.</div>}

      <h3>Wyniki {year}</h3>
      {stats !== null && (
        <p className="muted">
          Frekwencja {fmtPct(stats.turnout)} · uprawnionych {fmtInt(stats.eligible)} · głosów ważnych {fmtInt(stats.valid)}
        </p>
      )}
      {stats !== null && resultsTable(data.meta, year, rec, stats)}
      {stats === null && <p className="muted">Brak danych dla roku {year}.</p>}

      <h3>Poparcie ugrupowań 2005–2023 (%)</h3>
      <div className="chart">{supportChart(data.meta, chart)}</div>
    </div>
  );
}

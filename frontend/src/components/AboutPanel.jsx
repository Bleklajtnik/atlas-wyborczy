// Panel „O danych”: źródła danych, tabela weryfikacji sum z wynikami PKW (policzona w pipeline
// i zapisana w meta.json) oraz krótki opis metody.

import { fmtInt } from '../utils/format';

/** Wiersze tabeli weryfikacji: jeden rok = jeden wiersz. */
function verificationRows(meta) {
  const rows = [];
  for (const year of meta.years) {
    const report = meta.verification[year];
    let status = '✗ rozbieżności';
    if (report.all_ok) {
      status = '✓ ' + report.checks.length + '/' + report.checks.length;
    }
    rows.push(
      <tr key={year}>
        <td>{year}</td>
        <td className="num">{fmtInt(report.domestic_valid)}</td>
        <td className="num">{fmtInt(report.abroad_valid)}</td>
        <td className="num">{report.turnout_pct}%</td>
        <td>{status}</td>
      </tr>,
    );
  }
  return rows;
}

export function AboutPanel({ meta, onClose }) {
  return (
    <div className="panel-body">
      <div className="panel-head">
        <div>
          <div className="panel-kicker">O danych</div>
          <h2>Źródła, weryfikacja, metoda</h2>
        </div>
        <button className="btn small" onClick={onClose}>✕</button>
      </div>

      <h3>Źródła danych</h3>
      <ul>
        <li><b>Wyniki głosowania:</b> {meta.sources.results}, pliki z wynikami głosowania na listy w układzie gmin (Sejm 2005–2023).</li>
        <li><b>Granice:</b> {meta.sources.boundaries}, warstwy gmin, powiatów i województw.</li>
      </ul>

      <h3>Weryfikacja z wynikami PKW</h3>
      <p className="muted">
        Dla każdego roku suma głosów ze wszystkich gmin oraz obwodów zagranicznych i statków
        została porównana z oficjalnym wynikiem ogólnopolskim.
      </p>
      <table className="table">
        <thead>
          <tr><th>rok</th><th className="num">głosy ważne – kraj</th><th className="num">zagranica</th><th className="num">frekwencja</th><th>zgodność</th></tr>
        </thead>
        <tbody>{verificationRows(meta)}</tbody>
      </table>

      <h3>Metoda</h3>
      <ul>
        <li>Wyniki z różnych lat przypisano do dzisiejszych gmin po kodzie TERYT; zmiany granic opisuje jawna tabela wyjątków (liczba reguł: {meta.exceptions.length}).</li>
        <li>Warszawa jest jedną gminą; obwody zagraniczne i statki nie są na mapie, ale wchodzą do sum krajowych.</li>
        <li>Komitety z różnych lat połączono w spójne ugrupowania (np. PO → KO, PSL → Trzecia Droga).</li>
        <li>Frekwencja = karty wydane / uprawnieni.</li>
        <li>Klastry LISA i indeks Morana I policzono w pipeline (Python, PySAL), sąsiedztwo typu queen, 999 permutacji, poziom istotności 0,05.</li>
      </ul>
    </div>
  );
}

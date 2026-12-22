// Suwak lat wyborów (input type="range") z klikalnymi etykietami lat pod spodem.
// Rok jest w stanie App.jsx; komponent tylko go pokazuje i zgłasza zmianę przez onChange.

export function YearSlider({ years, year, onChange }) {
  // suwak działa na numerach pozycji (0, 1, 2, ...), a nie na samych latach, bo lata nie są co tyle samo
  const position = years.indexOf(year);

  function handleSliderChange(event) {
    const newPosition = Number(event.target.value);
    onChange(years[newPosition]);
  }

  // etykiety lat rozłożone równo pod suwakiem: pierwsza na 0%, ostatnia na 100% szerokości
  const ticks = [];
  for (let i = 0; i < years.length; i++) {
    const tickYear = years[i];
    let className = 'tick';
    if (tickYear === year) {
      className = 'tick on';
    }
    const left = (i / (years.length - 1)) * 100 + '%';
    ticks.push(
      <button key={tickYear} className={className} style={{ left: left }} onClick={() => onChange(tickYear)}>
        {tickYear}
      </button>,
    );
  }

  return (
    <div className="year-slider">
      <div className="slider-track">
        <input type="range" min={0} max={years.length - 1} value={position} onChange={handleSliderChange} aria-label="Rok wyborów" />
        <div className="ticks">{ticks}</div>
      </div>
      <div className="year-big">{year}</div>
    </div>
  );
}

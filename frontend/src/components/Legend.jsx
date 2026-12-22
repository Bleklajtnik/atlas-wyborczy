// Legenda mapy w lewym górnym rogu. Tytuł, opis i kolory bierze z obiektu paint
// policzonego w data/paint.js, a próbki nasycenia dla trybu „zwycięzca” z data/colors.js.

import { NO_DATA, WINNER_STEPS, mix } from '../data/colors';

/** Próbki nasycenia w trybie „zwycięzca” (od najsłabszego do najmocniejszego) – na szarym kolorze. */
function winnerSamples() {
  const samples = [];
  // WINNER_STEPS jest od ≥ 50% do < 30%, a w legendzie chcemy odwrotnie, więc idziemy od końca
  for (let i = WINNER_STEPS.length - 1; i >= 0; i--) {
    const step = WINNER_STEPS[i];
    samples.push(
      <div key={step.label} className="legend-item small">
        <span className="swatch" style={{ background: mix('#ffffff', '#555555', step.strength) }} />
        <span>{step.label}</span>
      </div>,
    );
  }
  return samples;
}

export function Legend({ paint, unitCount }) {
  // w trybie „zwycięzca” kolory to różne ugrupowania, w pozostałych – skala (węższe odstępy, szersze próbki)
  let itemsClass = 'legend-items ramp';
  if (paint.kind === 'winner') {
    itemsClass = 'legend-items';
  }

  return (
    <div className="legend">
      <div className="legend-title">{paint.title}</div>
      <div className="legend-sub">{paint.subtitle}</div>
      <div className={itemsClass}>
        {paint.legend.map((item) => (
          <div key={item.label} className="legend-item">
            <span className="swatch" style={{ background: item.color }} />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
      {paint.kind === 'winner' && <div className="legend-opacity">{winnerSamples()}</div>}
      <div className="legend-foot">
        {unitCount} jednostek · brak danych: <span className="swatch inline" style={{ background: NO_DATA }} />
      </div>
    </div>
  );
}

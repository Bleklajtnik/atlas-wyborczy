// Główny komponent aplikacji. Trzyma cały stan (rok, poziom, tryb mapy, ugrupowanie, zaznaczona jednostka, panel)
// w useState i przekazuje go propsami do komponentów. Dane wczytuje przez data/api.js, a kolory mapy liczy funkcją computePaint z data/paint.js.

import { useEffect, useMemo, useState } from 'react';
import { loadAllData } from './data/api';
import { computePaint } from './data/paint';
import { MapView } from './components/MapView';
import { TopBar } from './components/TopBar';
import { YearSlider } from './components/YearSlider';
import { Legend } from './components/Legend';
import { DetailPanel } from './components/DetailPanel';
import { AboutPanel } from './components/AboutPanel';

/** Ekran widoczny, zanim dane się wczytają (albo komunikat o błędzie). */
function LoadingScreen({ error }) {
  let messageClass = 'muted';
  let message = 'Wczytywanie danych…';
  if (error) {
    messageClass = 'error';
    message = 'Błąd wczytywania danych: ' + error;
  }
  return (
    <div className="splash">
      <div className="splash-card">
        <div className="brand-title">Atlas wyborczy · Sejm 2005–2023</div>
        <div className={messageClass}>{message}</div>
        {!error && <div className="spinner" />}
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const [year, setYear] = useState(2023);
  const [year2, setYear2] = useState(2019);
  const [level, setLevel] = useState('gminy');
  const [mode, setMode] = useState('winner');
  const [party, setParty] = useState('PIS');
  const [selectedId, setSelectedId] = useState(null);
  const [panel, setPanel] = useState(null);
  const [basemap, setBasemap] = useState(true);
  const [focus, setFocus] = useState(null);

  // wczytanie danych raz, przy starcie aplikacji
  // pusta tablica zależności [] = efekt wykona się tylko raz, po pierwszym wyświetleniu
  useEffect(() => {
    loadAllData()
      .then((loadedData) => setData(loadedData))
      .catch((loadError) => setError(loadError.message));
  }, []);

  // kolory jednostek i legenda – przeliczane tylko, gdy zmieni się któryś z parametrów
  const paint = useMemo(() => {
    if (data === null) {
      return null;
    }
    return computePaint(data, { level: level, year: year, year2: year2, mode: mode, party: party });
  }, [data, level, year, year2, mode, party]);

  function selectUnit(id, newLevel) {
    setSelectedId(id);
    if (newLevel) {
      setLevel(newLevel);
    }
    // kliknięcie jednostki otwiera jej panel; kliknięcie poza jednostkami zamyka panel szczegółów
    if (id) {
      setPanel('details');
    } else if (panel === 'details') {
      setPanel(null);
    }
  }

  // wybór z wyszukiwarki lub przycisk „Pokaż”: zaznacz jednostkę i przybliż do niej mapę
  function showUnit(id, newLevel) {
    selectUnit(id, newLevel);
    // nowy obiekt za każdym razem, żeby mapa przybliżyła się także do tej samej jednostki drugi raz
    setFocus({ id: id, level: newLevel });
  }

  function changeLevel(newLevel) {
    setLevel(newLevel);
    setSelectedId(null);
    if (panel === 'details') {
      setPanel(null);
    }
  }

  function changeMode(newMode) {
    setMode(newMode);
    // klastry LISA są tylko dla gmin
    if (newMode === 'lisa') {
      setLevel('gminy');
    }
    // „frekwencja” nie jest ugrupowaniem, więc w trybie poparcia wracamy do domyślnego ugrupowania
    if (newMode === 'party' && party === 'turnout') {
      setParty('PIS');
    }
  }

  if (error || data === null) {
    return <LoadingScreen error={error} />;
  }

  // gdy panel jest otwarty, siatka strony ma dodatkową kolumnę po prawej
  let appClass = 'app';
  if (panel) {
    appClass = 'app with-panel';
  }

  return (
    <div className={appClass}>
      <TopBar
        meta={data.meta}
        level={level} mode={mode} party={party} year2={year2} panel={panel} basemap={basemap}
        onLevelChange={changeLevel} onModeChange={changeMode} onPartyChange={setParty} onYear2Change={setYear2}
        onPanelChange={setPanel} onBasemapChange={setBasemap} onSearchPick={showUnit}
      />
      <main className="main">
        <MapView
          data={data} paint={paint} level={level} year={year}
          selectedId={selectedId} basemap={basemap} focus={focus} onSelect={selectUnit}
        />
        <div className="overlay-left">
          <Legend paint={paint} unitCount={data.meta.units[level].length} />
        </div>
        <div className="overlay-bottom">
          <YearSlider years={data.meta.years} year={year} onChange={setYear} />
        </div>
      </main>
      {panel && (
        <aside className="panel">
          {panel === 'details' && (
            <DetailPanel
              data={data} level={level} year={year} unitId={selectedId}
              onClose={() => selectUnit(null)} onShow={() => showUnit(selectedId, level)}
            />
          )}
          {panel === 'about' && <AboutPanel meta={data.meta} onClose={() => setPanel(null)} />}
        </aside>
      )}
    </div>
  );
}

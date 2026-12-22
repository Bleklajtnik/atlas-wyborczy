// Mapa MapLibre GL JS. Dla każdego poziomu (gminy, powiaty, województwa) jest jedno źródło GeoJSON z dwiema warstwami:
// wypełnienie i kontur. Kolory jednostek z obiektu paint (data/paint.js) ustawiamy przez feature-state, bez przebudowy warstw.

import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Tooltip } from './Tooltip';

const LEVELS = ['gminy', 'powiaty', 'wojewodztwa'];
const POLAND_BOUNDS = [
  [14.07, 48.99],
  [24.16, 54.85],
];
const BASEMAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';
// styl bez podkładu: samo jasne tło
const EMPTY_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f4f3ef' } }],
};
// grubość konturów przy zoomie 5 i 9 (pomiędzy MapLibre interpoluje liniowo)
const LINE_WIDTH = { gminy: [0.25, 0.8], powiaty: [0.6, 1.4], wojewodztwa: [1.1, 1.4] };

// fragmenty nazw warstw podkładu z granicami i nazwami państw/regionów – ukrywamy je, bo granice rysujemy sami
const HIDDEN_LAYER_WORDS = ['country', 'continent', 'state', 'region', 'boundary', 'admin'];

function isHiddenBasemapLayer(layerId) {
  const id = layerId.toLowerCase();
  for (const word of HIDDEN_LAYER_WORDS) {
    if (id.includes(word)) {
      return true;
    }
  }
  return false;
}

/** Podkład OpenFreeMap: polskie nazwy miejscowości i ukrycie granic/etykiet państw. */
function localizeBasemap(map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'background') {
      continue;
    }
    const hasText = layer.type === 'symbol' && layer.layout !== undefined && layer.layout['text-field'] !== undefined;
    if (isHiddenBasemapLayer(layer.id)) {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    } else if (hasText) {
      // nazwa polska (name:pl), a jeśli jej nie ma – nazwa oryginalna (name)
      map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:pl'], ['get', 'name']]);
    }
  }
}

/** Dodaje do mapy granice jednego poziomu (gminy, powiaty lub województwa) i dwie warstwy do ich rysowania. */
function addLevelLayers(map, level, geojson, beforeId) {
  // źródło danych: granice z pliku GeoJSON; pole „id” (kod TERYT) staje się identyfikatorem jednostki
  map.addSource(level, { type: 'geojson', data: geojson, promoteId: 'id' });

  // warstwa wypełnienia
  map.addLayer(
    {
      id: `${level}-fill`,
      type: 'fill',
      source: level,
      layout: { visibility: 'none' },
      paint: {
        // kolor jednostki odczytywany ze stanu obiektu (feature-state); szary, jeśli nie ustawiono koloru
        'fill-color': ['coalesce', ['feature-state', 'color'], '#ececec'],
        // jednostka pod kursorem (hover) jest lekko przezroczysta
        'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.72, 0.9],
      },
    },
    beforeId,
  );

  // warstwa konturów
  map.addLayer(
    {
      id: `${level}-line`,
      type: 'line',
      source: level,
      layout: { visibility: 'none' },
      paint: {
        // zaznaczona jednostka ma czarny kontur, pozostałe biały
        'line-color': ['case', ['boolean', ['feature-state', 'selected'], false], '#111111', '#ffffff'],
        // grubość konturu: zaznaczona > pod kursorem > zwykła (zależna od przybliżenia mapy)
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          2.5,
          ['boolean', ['feature-state', 'hover'], false],
          1.6,
          ['interpolate', ['linear'], ['zoom'], 5, LINE_WIDTH[level][0], 9, LINE_WIDTH[level][1]],
        ],
        'line-opacity': 0.9,
      },
    },
    beforeId,
  );
}

function addDataLayers(map, geo) {
  // nasze warstwy wstawiamy pod pierwszą warstwę z napisami, żeby nazwy miast były widoczne
  let beforeId = undefined;
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'symbol') {
      beforeId = layer.id;
      break;
    }
  }
  for (const level of LEVELS) addLevelLayers(map, level, geo[level], beforeId);
  // ciemniejsze kontury województw widoczne także na poziomie gmin i powiatów
  map.addLayer(
    {
      id: 'woj-outline',
      type: 'line',
      source: 'wojewodztwa',
      paint: {
        'line-color': '#3a3a3a',
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 9, 1.6],
        'line-opacity': 0.55,
      },
    },
    beforeId,
  );
}

function createMap(container) {
  // bez opcji „style” – styl ustawia funkcja loadStyle (z podkładem albo bez)
  const map = new maplibregl.Map({
    container,
    bounds: POLAND_BOUNDS,
    fitBoundsOptions: { padding: 24 },
    minZoom: 4,
    maxZoom: 13,
    attributionControl: false,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(
    new maplibregl.AttributionControl({ compact: false, customAttribution: 'Dane: PKW/KBW · Granice: PRG (GUGiK)' }),
    'bottom-right',
  );
  map.dragRotate.disable();
  map.touchZoomRotate.disableRotation();
  return map;
}

/** Ustawia styl z podkładem lub bez; po załadowaniu dodaje warstwy danych i woła onReady. Zwraca funkcję sprzątającą. */
function loadStyle(map, basemap, geo, onReady) {
  let loaded = false;
  function onStyleLoad() {
    loaded = true;
    localizeBasemap(map);
    addDataLayers(map, geo);
    onReady();
  }
  // bez internetu styl podkładu się nie wczyta – wtedy używamy samego tła
  function onError() {
    if (!loaded) map.setStyle(EMPTY_STYLE, { diff: false });
  }
  map.on('style.load', onStyleLoad);
  map.on('error', onError);
  // diff: false = zawsze pełna wymiana stylu; tylko wtedy MapLibre wysyła zdarzenie 'style.load'
  let style = EMPTY_STYLE;
  if (basemap) {
    style = BASEMAP_STYLE;
  }
  map.setStyle(style, { diff: false });
  return () => {
    map.off('style.load', onStyleLoad);
    map.off('error', onError);
  };
}

/** Pokazuje tylko warstwy wybranego poziomu i ustawia kolor każdej jednostki (feature-state). */
function showLevel(map, level, colors) {
  for (const l of LEVELS) {
    let visibility = 'none';
    if (l === level) {
      visibility = 'visible';
    }
    map.setLayoutProperty(`${l}-fill`, 'visibility', visibility);
    map.setLayoutProperty(`${l}-line`, 'visibility', visibility);
  }
  // na poziomie województw ciemniejszy kontur województw byłby zdublowany
  let outlineVisibility = 'visible';
  if (level === 'wojewodztwa') {
    outlineVisibility = 'none';
  }
  map.setLayoutProperty('woj-outline', 'visibility', outlineVisibility);
  // przypisanie każdej jednostce koloru obliczonego w computePaint (paint.js)
  for (const id in colors) {
    map.setFeatureState({ source: level, id }, { color: colors[id] });
  }
}

/** Mysz: podświetlenie i tooltip po najechaniu, wybór jednostki po kliknięciu. Zwraca funkcję sprzątającą. */
function listenToMouse(map, level, setTip, onSelect) {
  const fillLayer = `${level}-fill`;
  let hoveredId = null;
  function featureIdAt(point) {
    const feature = map.queryRenderedFeatures(point, { layers: [fillLayer] })[0];
    if (feature === undefined) {
      return null;
    }
    return String(feature.id);
  }
  function setHover(id) {
    if (hoveredId) map.setFeatureState({ source: level, id: hoveredId }, { hover: false });
    if (id) map.setFeatureState({ source: level, id }, { hover: true });
    hoveredId = id;
  }
  function onMove(e) {
    const id = featureIdAt(e.point);
    if (id !== hoveredId) setHover(id);
    if (id === null) {
      map.getCanvas().style.cursor = '';
      setTip(null);
    } else {
      map.getCanvas().style.cursor = 'pointer';
      setTip({ x: e.point.x, y: e.point.y, id: id });
    }
  }
  function onLeave() {
    setHover(null);
    setTip(null);
  }
  function onClick(e) {
    onSelect(featureIdAt(e.point));
  }
  map.on('mousemove', onMove);
  map.on('mouseout', onLeave);
  map.on('click', onClick);
  return () => {
    map.off('mousemove', onMove);
    map.off('mouseout', onLeave);
    map.off('click', onClick);
    setHover(null);
  };
}

export function MapView({ data, paint, level, year, selectedId, basemap, focus, onSelect }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const selectedRef = useRef(null);
  // rośnie po każdym załadowaniu stylu = warstwy istnieją i można je kolorować
  const [styleVersion, setStyleVersion] = useState(0);
  const [tip, setTip] = useState(null);

  // utworzenie mapy (raz) i dopasowanie jej rozmiaru, gdy otwiera się panel boczny
  useEffect(() => {
    const map = createMap(containerRef.current);
    mapRef.current = map;
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      map.remove();
    };
  }, []);

  // loadStyle zwraca funkcję sprzątającą, którą React wywoła przed kolejną zmianą podkładu
  useEffect(() => {
    function onStyleReady() {
      setStyleVersion((version) => version + 1);
    }
    return loadStyle(mapRef.current, basemap, data.geo, onStyleReady);
  }, [basemap, data.geo]);

  useEffect(() => {
    if (styleVersion) showLevel(mapRef.current, level, paint.colors);
  }, [paint, level, styleVersion]);

  // pogrubiony kontur zaznaczonej jednostki (najpierw zdejmujemy go z poprzedniej)
  useEffect(() => {
    const map = mapRef.current;
    if (!styleVersion) {
      return;
    }
    const previous = selectedRef.current;
    if (previous) map.setFeatureState({ source: previous.level, id: previous.id }, { selected: false });
    if (selectedId) map.setFeatureState({ source: level, id: selectedId }, { selected: true });
    selectedRef.current = null;
    if (selectedId) {
      selectedRef.current = { id: selectedId, level: level };
    }
  }, [selectedId, level, styleVersion]);

  useEffect(() => {
    if (!styleVersion) return undefined;
    return listenToMouse(mapRef.current, level, setTip, onSelect);
  }, [level, styleVersion, onSelect]);

  // przybliżenie do jednostki wybranej w wyszukiwarce lub przyciskiem „Pokaż”
  useEffect(() => {
    if (!focus) {
      return;
    }
    for (const unit of data.meta.units[focus.level]) {
      if (unit.id === focus.id) {
        // unit.b = prostokąt otaczający [minX, minY, maxX, maxY] policzony w pipeline
        const box = unit.b;
        mapRef.current.fitBounds(
          [
            [box[0], box[1]],
            [box[2], box[3]],
          ],
          { padding: 60, maxZoom: 10, duration: 900 },
        );
      }
    }
  }, [focus, data.meta.units]);

  return (
    <div className="map-wrap">
      <div ref={containerRef} className="map" />
      {tip && <Tooltip x={tip.x} y={tip.y} unitId={tip.id} data={data} level={level} year={year} paint={paint} />}
    </div>
  );
}

// Wczytywanie danych wygenerowanych przez pipeline z folderu public/data: meta.json, granice GeoJSON,
// wyniki dla każdego poziomu i roku oraz wyniki analizy LISA. Używa fetch; wywoływany raz z App.jsx.

// BASE_URL to './' (ustawione w vite.config.js), więc pliki są szukane obok index.html, w folderze data/
const BASE = import.meta.env.BASE_URL + 'data/';
const LEVELS = ['gminy', 'powiaty', 'wojewodztwa'];

async function getJson(path) {
  const response = await fetch(BASE + path);
  if (!response.ok) {
    throw new Error(`Nie udało się wczytać ${path} (${response.status})`);
  }
  return response.json();
}

/** Lista plików do pobrania po meta.json – w tej samej kolejności rozkładamy je potem do słowników. */
function dataFilePaths(years) {
  const paths = [];
  for (const level of LEVELS) {
    paths.push(`geo/${level}.geojson`);
  }
  for (const year of years) {
    for (const level of LEVELS) {
      paths.push(`results/${level}/${year}.json`);
    }
    paths.push(`spatial/${year}.json`);
  }
  return paths;
}

/** Wczytuje wszystkie dane: metadane, granice, wyniki i analizę przestrzenną dla wszystkich lat. */
export async function loadAllData() {
  // meta.json musi być pierwszy, bo dopiero z niego wiemy, które lata wczytać
  const meta = await getJson('meta.json');
  const paths = dataFilePaths(meta.years);

  // Pozostałe ok. 30 plików pobieramy równolegle: przeglądarka wysyła wszystkie żądania od razu,
  // a Promise.all czeka, aż skończą się wszystkie. Przy pobieraniu po kolei każde żądanie czekało
  // na poprzednie, więc opóźnienie sieci (np. 80 ms) sumowało się ok. 30 razy.
  const requests = [];
  for (const path of paths) {
    requests.push(getJson(path));
  }
  const files = await Promise.all(requests);

  // files[i] to zawartość pliku paths[i]; przechodzimy po tej samej kolejności co w dataFilePaths
  const geo = {};
  const results = { gminy: {}, powiaty: {}, wojewodztwa: {} };
  const spatial = {};
  let position = 0;
  for (const level of LEVELS) {
    geo[level] = files[position];
    position = position + 1;
  }
  for (const year of meta.years) {
    for (const level of LEVELS) {
      results[level][year] = files[position];
      position = position + 1;
    }
    spatial[year] = files[position];
    position = position + 1;
  }
  return { meta, geo, results, spatial };
}

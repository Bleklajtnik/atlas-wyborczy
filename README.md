# Atlas wyborczy – wybory do Sejmu RP 2005–2023 na poziomie gmin

Interaktywna mapa internetowa pokazująca, jak głosowano w Polsce w wyborach do Sejmu w latach
2005, 2007, 2011, 2015, 2019 i 2023 – na poziomie gmin, powiatów i województw.
Projekt do pracy inżynierskiej z informatyki geoprzestrzennej.

**Aplikacja online:** https://bleklajtnik.github.io/atlas-wyborczy/

* **Dane wyborcze:** Państwowa Komisja Wyborcza / Krajowe Biuro Wyborcze, serwis
  [Dane Wyborcze](https://danewyborcze.kbw.gov.pl) (pliki „wyniki głosowania na listy w układzie gmin”).
* **Granice:** Państwowy Rejestr Granic (GUGiK, [geoportal.gov.pl](https://www.geoportal.gov.pl/pl/dane/panstwowy-rejestr-granic-prg/)).
* **Technologie:** Python (pandas, GeoPandas, PySAL) → statyczne pliki JSON/GeoJSON →
  React 18 (JavaScript/JSX) + Vite + MapLibre GL JS + Recharts → GitHub Pages. Aplikacja nie ma backendu.


## Struktura repozytorium

```
pipeline/                pipeline danych (Python)
  download.py            pobieranie plików źródłowych do data/raw/
  run.py                 pełne przetwarzanie: parsowanie -> harmonizacja -> geometria -> weryfikacja -> eksport -> analiza przestrzenna
  config/                parties.json (ugrupowania i kolory), teryt_exceptions.csv (tabela wyjątków TERYT),
                         geometry_merges.csv, reference_national.json (oficjalne wyniki PKW do weryfikacji)
  wybory/                moduły: config, parsers, harmonize, geometry, spatial, verify, export
data/raw/                dane źródłowe (KBW + PRG) – pobierane skryptem, duże pliki PRG są w .gitignore
data/processed/          wyniki pośrednie: CSV, GeoPackage z gminami, verification.json
frontend/                aplikacja React
  index.html             strona, do której Vite wstrzykuje aplikację
  vite.config.js         konfiguracja Vite (ścieżki względne dla GitHub Pages)
  public/data/           dane wygenerowane przez pipeline (meta.json, geo/, results/, spatial/)
  src/main.jsx           punkt wejścia: montuje App w #root
  src/App.jsx            cały stan aplikacji (useState), wczytanie danych, układ strony
  src/components/        TopBar, SearchBox, YearSlider, Legend, MapView, Tooltip, DetailPanel, AboutPanel
  src/data/              api.js (wczytywanie), derive.js (obliczenia), colors.js (palety), paint.js (kolory mapy)
  src/labels.js          polskie nazwy poziomów, trybów i typów gmin
  src/utils/format.js    formatowanie liczb po polsku
  src/styles.css         style
docs/screenshots/        zrzuty ekranu aplikacji (do pracy)
.github/workflows/       deploy na GitHub Pages
```

## Uruchomienie pipeline'u

Wymagania: Python ≥ 3.11 (testowane na 3.13), ok. 1 GB miejsca na dane PRG.

```bash
python -m venv .venv
.venv/Scripts/activate            # Windows (Linux/macOS: source .venv/bin/activate)
pip install -r pipeline/requirements.txt

python pipeline/download.py       # pobiera pliki KBW (ok. 10 MB) i PRG (ok. 380 MB) do data/raw/
python pipeline/run.py            # ok. 1 min; dodaj --skip-spatial, aby pominąć Moran/LISA
```

Pipeline kończy się raportem weryfikacji – dla każdego roku suma głosów z gmin (plus obwody zagraniczne
i statki) musi dokładnie zgadzać się z obwieszczeniem PKW. Kod wyjścia ≠ 0 oznacza rozbieżność.
Obecnie: 6 lat, 52 kontrole, wszystkie zgodne co do głosu; tabela wyjątków TERYT ma 24 reguły.
Wyniki trafiają do `frontend/public/data/` (28 plików, razem ok. 17,6 MB):

```
meta.json                                  0,42 MB   lata, ugrupowania, komitety, sumy krajowe, lista jednostek, weryfikacja
geo/{gminy,powiaty,wojewodztwa}.geojson    14,9 MB   uproszczone granice (EPSG:4326), pole id = kod TERYT (gminy 9,9 MB)
results/<poziom>/<rok>.json                1,81 MB   { "<TERYT>": {e: uprawnieni, c: karty wydane, t: głosy oddane, v: ważne, i: nieważne, k: [głosy na komitety]} }
spatial/<rok>.json                         0,47 MB   Moran I i klastry LISA (gminy)
```

## Uruchomienie aplikacji

Wymagania: Node.js ≥ 20. Dane w `frontend/public/data/` są już w repozytorium, więc pipeline nie jest potrzebny.

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
npm run build          # wersja produkcyjna -> frontend/dist
npm run preview        # podgląd zbudowanej wersji na http://localhost:4173
```

Podkład mapowy (OpenFreeMap, OpenStreetMap) wymaga internetu; bez niego mapa działa na jasnym tle.

## Publikacja (GitHub Pages)

Aplikacja jest opublikowana pod adresem: https://bleklajtnik.github.io/atlas-wyborczy/

Każdy `git push` na gałąź `master` automatycznie publikuje nową wersję: workflow `.github/workflows/deploy.yml`
buduje `frontend/` (`npm ci` + `npm run build`) i publikuje `frontend/dist`.
Vite używa `base: './'`, więc aplikacja działa pod adresem z nazwą repozytorium.

## Funkcje

* mapa gmin, powiatów i województw; suwak lat 2005–2023,
* tryby mapy, każdy z legendą: zwycięskie ugrupowanie (nasycenie koloru = udział zwycięzcy),
  poparcie wybranego ugrupowania, frekwencja, zmiana poparcia lub frekwencji między dwoma latami,
  klastry LISA (tylko gminy),
* tooltip po najechaniu: trzy najsilniejsze ugrupowania, frekwencja, wartość z bieżącego trybu,
* panel jednostki po kliknięciu: tabela wyników komitetów i wykres poparcia ugrupowań 2005–2023,
* wyszukiwarka gmin, powiatów i województw (działa też bez polskich znaków), z przybliżeniem mapy,
* panel „O danych”: źródła, tabela weryfikacji z PKW, krótki opis metody,
* przełącznik podkładu mapowego.

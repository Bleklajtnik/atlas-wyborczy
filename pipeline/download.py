"""Pobiera wszystkie dane źródłowe do data/raw/: pliki z wynikami wyborów z serwisu KBW „Dane Wyborcze”
oraz paczkę granic jednostek administracyjnych z Państwowego Rejestru Granic (GUGiK).
Pliki, które już są na dysku, są pomijane. Korzysta z biblioteki requests.

    python pipeline/download.py [--skip-prg]
"""
import argparse
import sys
import zipfile
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
KBW = "https://danewyborcze.kbw.gov.pl/"

# rok -> lista par (ścieżka w serwisie KBW, nazwa pliku na dysku)
KBW_FILES = {
    2005: [("dane/2005/sejm/1456225675_36795.xls", "sejm2005-lis-gm.xls"),
           ("dane/2005/sejm/sejm2005-lis-okr.xls", "sejm2005-lis-okr.xls"),
           ("dane/2005/2005-parl-frekw-gm.xls", "2005-parl-frekw-gm.xls")],
    2007: [("dane/2007/sejm/sejm2007-gm-listy.xls", "sejm2007-gm-listy.xls"),
           ("dane/2007/sejm/sejm2007-pow-listy.xls", "sejm2007-pow-listy.xls")],
    2011: [("dane/2011/sejmsenat/2011-gl-lis-gm.xls", "2011-gl-lis-gm.xls"),
           ("dane/2011/sejmsenat/2011-sejm-pow-listy.xls", "2011-sejm-pow-listy.xls")],
    2015: [("dane/2015/sejm/2015-gl-lis-gm.zip", "2015-gl-lis-gm.zip"),
           ("dane/2015/sejm/2015-gl-lis-okr.zip", "2015-gl-lis-okr.zip")],
    2019: [("dane/2019/sejmsenat/wyniki_gl_na_listy_po_gminach_sejm_csv.zip", "wyniki_gl_na_listy_po_gminach_sejm_csv.zip"),
           ("dane/2019/sejmsenat/wyniki_gl_na_listy_po_okregach_sejm_csv.zip", "wyniki_gl_na_listy_po_okregach_sejm_csv.zip")],
    2023: [("dane/2023/sejmsenat/wyniki_gl_na_listy_po_gminach_sejm_csv.zip", "wyniki_gl_na_listy_po_gminach_sejm_csv.zip"),
           ("dane/2023/sejmsenat/wyniki_gl_na_listy_po_okregach_sejm_csv.zip", "wyniki_gl_na_listy_po_okregach_sejm_csv.zip"),
           ("dane/2023/sejmsenat/wyniki_gl_na_listy_po_obwodach_sejm_csv.zip", "wyniki_gl_na_listy_po_obwodach_sejm_csv.zip")],
}

PRG_URL = "https://opendata.geoportal.gov.pl/prg/granice/00_jednostki_administracyjne.zip"
# z paczki PRG rozpakowujemy tylko warstwy: państwo, województwa, powiaty, gminy
PRG_LAYERS = ("A00_Granice_panstwa", "A01_Granice_wojewodztw", "A02_Granice_powiatow", "A03_Granice_gmin")


def fetch(url, destination):
    """Pobiera plik, jeśli jeszcze go nie ma. Zapis najpierw do pliku .part, żeby przerwane pobieranie nie zostawiło uszkodzonego pliku."""
    if destination.exists() and destination.stat().st_size > 0:
        print(f"  [ok] {destination.name} już istnieje")
        return
    destination.parent.mkdir(parents=True, exist_ok=True)
    print(f"  [..] {url}")
    temporary = destination.with_suffix(destination.suffix + ".part")
    response = requests.get(url, stream=True, timeout=600)
    response.raise_for_status()
    with open(temporary, "wb") as f:
        # plik PRG ma ok. 380 MB, więc zapisujemy go kawałkami po 1 MB zamiast trzymać w pamięci
        for chunk in response.iter_content(1024 * 1024):
            f.write(chunk)
    temporary.rename(destination)
    print(f"  [ok] {destination.name} ({destination.stat().st_size / 1e6:.1f} MB)")


def download_kbw():
    for year, files in KBW_FILES.items():
        print(f"KBW {year}")
        for path_in_service, file_name in files:
            destination = RAW / "kbw" / str(year) / file_name
            fetch(KBW + path_in_service, destination)
            # archiwum ZIP rozpakowujemy do folderu o tej samej nazwie (bez .zip)
            if destination.suffix == ".zip":
                folder = destination.with_suffix("")
                if not folder.exists():
                    with zipfile.ZipFile(destination) as archive:
                        archive.extractall(folder)


def download_prg():
    print("PRG (GUGiK) – ok. 380 MB")
    destination = RAW / "prg" / "00_jednostki_administracyjne.zip"
    fetch(PRG_URL, destination)
    with zipfile.ZipFile(destination) as archive:
        for name in archive.namelist():
            if name.startswith(PRG_LAYERS) and not (RAW / "prg" / name).exists():
                archive.extract(name, RAW / "prg")
    print("  [ok] rozpakowano warstwy A00–A03")


def main():
    parser = argparse.ArgumentParser(description="Pobieranie danych źródłowych KBW i PRG")
    parser.add_argument("--skip-prg", action="store_true", help="nie pobieraj paczki granic PRG")
    args = parser.parse_args()
    download_kbw()
    if not args.skip_prg:
        download_prg()
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Uruchamia cały pipeline danych po kolei: geometria PRG -> wyniki KBW -> harmonizacja -> weryfikacja z PKW
-> zapis plików dla przeglądarki -> analiza przestrzenna. Na końcu wypisuje, czy sumy zgadzają się z PKW.

    python pipeline/run.py [--skip-spatial] [--skip-geometry] [--tolerance 75]

Wejście:  data/raw/kbw/<rok>/..., data/raw/prg/A0*_*.shp
Wyjście:  frontend/public/data/{meta.json, geo/*.geojson, results/<poziom>/<rok>.json, spatial/<rok>.json}
          data/processed/{wyniki_gminy_long.csv, wyniki_gminy_ugrupowania.csv, gminy_harmonized.gpkg, verification.json}
"""
import argparse
import json
import sys
import time

# Python dodaje folder uruchamianego skryptu (pipeline/) do ścieżki importów, więc pakiet wybory jest widoczny
from wybory.config import OUT_DIR, PROCESSED_DIR, YEARS, load_exceptions, load_parties, load_reference
from wybory.export import export_meta, export_processed_csv, export_results, export_spatial, type_statistics
from wybory.geometry import build_geometries, save_processed, unit_tables, write_geojson
from wybory.harmonize import harmonize_year
from wybory.parsers import parse_all
from wybory.spatial import analyze_year, build_weights
from wybory.verify import verify_year


def parse_arguments():
    parser = argparse.ArgumentParser(description="Pipeline danych Atlasu wyborczego")
    parser.add_argument("--skip-spatial", action="store_true", help="pomiń Moran I i LISA (szybciej)")
    parser.add_argument("--skip-geometry", action="store_true", help="nie zapisuj ponownie plików GeoJSON")
    parser.add_argument("--tolerance", type=float, default=75.0, help="tolerancja uproszczenia gmin w metrach")
    return parser.parse_args()


def print_harmonize_summary(year, h):
    inne = []
    for committee, group in h["committee_group"].items():
        if group == "INNE":
            inne.append(committee)
    print(f"[harmonize] {year}: {len(h['gminy'])} gmin, {len(h['powiaty'])} powiatów, {len(h['wojewodztwa'])} woj., "
          f"wyjątków użyto: {h['exceptions_used']}, dziedziczenia: {h['inherit']}")
    print(f"            ugrupowania: {sorted(set(h['committee_group'].values()))}")
    print(f"            -> INNE: {inne}")


def harmonize_all_years(geo, parties, exceptions):
    """Wyniki każdego roku przypisane do dzisiejszych gmin: słownik {rok: wynik harmonize_year}."""
    parsed = parse_all()
    prg_units = geo["gminy"][["teryt7", "name"]]
    hs = {}
    for year in YEARS:
        hs[year] = harmonize_year(parsed[year], prg_units, parties, exceptions)
        print_harmonize_summary(year, hs[year])
    return hs


def verify_all_years(hs):
    """Porównanie z PKW dla każdego roku; raport zapisujemy też do data/processed/verification.json."""
    reference = load_reference()
    verification = {}
    for year in YEARS:
        verification[str(year)] = verify_year(hs[year], reference[year])
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    with open(PROCESSED_DIR / "verification.json", "w", encoding="utf-8") as f:
        json.dump(verification, f, ensure_ascii=False, indent=2)
    return verification


def write_geometry_files(geo):
    write_geojson(geo["gminy"], "teryt7", OUT_DIR / "geo" / "gminy.geojson", ["name", "type", "pow_name", "woj_name"])
    write_geojson(geo["powiaty"], "teryt4", OUT_DIR / "geo" / "powiaty.geojson", ["name", "woj_name"])
    write_geojson(geo["wojewodztwa"], "teryt2", OUT_DIR / "geo" / "wojewodztwa.geojson", ["name"])
    save_processed(geo)


def run_spatial_analysis(geo, hs):
    weights = build_weights(geo["gminy_full"])
    results = {}
    for year in YEARS:
        results[year] = analyze_year(hs[year], weights)
    export_spatial(results)


def main():
    args = parse_arguments()
    start_time = time.time()

    geo = build_geometries(args.tolerance)
    units = unit_tables(geo)
    parties = load_parties()
    exceptions = load_exceptions()
    hs = harmonize_all_years(geo, parties, exceptions)
    verification = verify_all_years(hs)

    if not args.skip_geometry:
        write_geometry_files(geo)
    export_results(hs)
    type_stats = type_statistics(hs, units["gminy"])
    export_meta(hs, units, verification, geo["merges"], exceptions, type_stats, parties)
    export_processed_csv(hs, units["gminy"])
    if not args.skip_spatial:
        run_spatial_analysis(geo, hs)

    failed_years = []
    for year, report in verification.items():
        if not report["all_ok"]:
            failed_years.append(year)
    seconds = round(time.time() - start_time)
    if failed_years:
        print(f"\n[done] {seconds} s. Weryfikacja: ROZBIEŻNOŚCI w latach {', '.join(failed_years)}")
        return 1
    print(f"\n[done] {seconds} s. Weryfikacja: wszystkie lata OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())

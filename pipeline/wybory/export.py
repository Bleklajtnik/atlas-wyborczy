"""Zapisuje wyniki pipeline'u: pliki JSON dla przeglądarki (frontend/public/data) i tabele CSV do własnych analiz
(data/processed). Korzysta z pandas i ze słowników wyników zwracanych przez harmonize.py.

Format plików results/<poziom>/<rok>.json (krótkie nazwy pól = mniejsze pliki):
  { "<kod TERYT>": {"e": uprawnieni, "c": karty wydane, "t": głosy oddane, "v": ważne, "i": nieważne,
                    "k": [głosy na kolejne komitety, w kolejności z meta.json], "inh": kod gminy macierzystej (opcjonalnie)} }
"""
import json
from datetime import datetime, timezone

import pandas as pd

from .config import OUT_DIR, PROCESSED_DIR
from .harmonize import group_votes

NUMBER_COLUMNS = ["eligible", "cards", "cast", "valid", "invalid"]

SOURCES = {
    "results": "Państwowa Komisja Wyborcza / Krajowe Biuro Wyborcze – serwis Dane Wyborcze (https://danewyborcze.kbw.gov.pl)",
    "boundaries": "Państwowy Rejestr Granic i Powierzchni Jednostek Podziałów Terytorialnych Kraju (GUGiK, https://www.geoportal.gov.pl)",
}


def save_json(data, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        # ensure_ascii=False zostawia polskie litery; separators bez spacji = mniejszy plik
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def committee_votes(row, committees):
    votes = []
    for committee in committees:
        votes.append(int(row[committee]))
    return votes


def unit_record(row, committees):
    """Wyniki jednej jednostki w skróconym zapisie używanym przez przeglądarkę."""
    return {
        "e": int(row["eligible"]),
        "c": int(row["cards"]),
        "t": int(row["cast"]),
        "v": int(row["valid"]),
        "i": int(row["invalid"]),
        "k": committee_votes(row, committees),
    }


def table_records(table, committees):
    records = {}
    for code, row in table.iterrows():
        records[code] = unit_record(row, committees)
    return records


def export_results(hs):
    """Pliki results/<poziom>/<rok>.json dla gmin, powiatów i województw."""
    for year, h in hs.items():
        gminy = table_records(h["gminy"], h["committees"])
        # gmina, której w danym roku jeszcze nie było, dostaje kopię wyników gminy macierzystej i pole „inh”
        for child, parent in h["inherit"].items():
            record = dict(gminy[parent])
            record["inh"] = parent
            gminy[child] = record
        save_json(gminy, OUT_DIR / "results" / "gminy" / f"{year}.json")
        save_json(table_records(h["powiaty"], h["committees"]), OUT_DIR / "results" / "powiaty" / f"{year}.json")
        save_json(table_records(h["wojewodztwa"], h["committees"]), OUT_DIR / "results" / "wojewodztwa" / f"{year}.json")
    print(f"[export] wyniki: {len(hs)} lat x 3 poziomy -> {OUT_DIR / 'results'}")


def committees_meta(h):
    """Lista komitetów roku: nazwa (n), ugrupowanie (g) i głosy w kraju (v). Ta kolejność obowiązuje w tablicach k."""
    result = []
    for committee in h["committees"]:
        result.append({"n": committee, "g": h["committee_group"][committee], "v": int(h["national"][committee])})
    return result


def national_meta(h):
    """Sumy krajowe roku (gminy + zagranica) i osobno głosy ważne i uprawnieni za granicą."""
    national = h["national"]
    return {
        "e": int(national["eligible"]),
        "c": int(national["cards"]),
        "t": int(national["cast"]),
        "v": int(national["valid"]),
        "i": int(national["invalid"]),
        "abroad_v": int(h["abroad"]["valid"]),
        "abroad_e": int(h["abroad"]["eligible"]),
        "k": committee_votes(national, h["committees"]),
    }


def exceptions_meta(exceptions):
    records = []
    for record in exceptions.to_dict("records"):
        record["year_from"] = int(record["year_from"])
        record["year_to"] = int(record["year_to"])
        records.append(record)
    return records


def export_meta(hs, units, verification, geo_merges, exceptions, type_stats, parties):
    """Plik meta.json: lata, ugrupowania, komitety, sumy krajowe, lista jednostek, weryfikacja i wyjątki."""
    committees = {}
    national = {}
    for year, h in hs.items():
        committees[str(year)] = committees_meta(h)
        national[str(year)] = national_meta(h)
    meta = {
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "years": sorted(hs),
        "groups": parties["groups"],
        "committees": committees,
        "national": national,
        "units": units,
        "typeStats": type_stats,
        "verification": verification,
        "exceptions": exceptions_meta(exceptions),
        "geometryMerges": geo_merges,
        "sources": SOURCES,
    }
    save_json(meta, OUT_DIR / "meta.json")
    print(f"[export] meta.json ({(OUT_DIR / 'meta.json').stat().st_size / 1e3:.0f} kB)")


def export_spatial(results):
    for year, result in results.items():
        save_json(result, OUT_DIR / "spatial" / f"{year}.json")
    print(f"[export] analiza przestrzenna -> {OUT_DIR / 'spatial'}")


def type_statistics_year(h, gmina_types):
    """Sumy dla typów gmin w jednym roku: 1 = miejskie, 2 = wiejskie, 3 = miejsko-wiejskie."""
    numeric = NUMBER_COLUMNS + h["committees"]
    table = h["gminy"][numeric].copy()
    types = []
    counts = {}
    for code in table.index:
        gmina_type = gmina_types[code]
        types.append(gmina_type)
        counts[gmina_type] = counts.get(gmina_type, 0) + 1
    table["type"] = types
    sums = table.groupby("type")[numeric].sum()
    stats = {}
    for gmina_type, row in sums.iterrows():
        stats[gmina_type] = {
            "e": int(row["eligible"]), "c": int(row["cards"]), "t": int(row["cast"]),
            "v": int(row["valid"]), "i": int(row["invalid"]), "n": counts[gmina_type],
            "k": committee_votes(row, h["committees"]),
        }
    return stats


def type_statistics(hs, units_gminy):
    gmina_types = {}
    for unit in units_gminy:
        gmina_types[unit["id"]] = unit["ty"]
    result = {}
    for year, h in hs.items():
        result[str(year)] = type_statistics_year(h, gmina_types)
    return result


def csv_rows_for_year(year, h, units_by_id):
    """Wiersze tabel CSV dla jednego roku: „długa” (gmina × komitet) i „szeroka” (gmina z sumami ugrupowań)."""
    long_rows = []
    wide_rows = []
    group_table = group_votes(h, h["gminy"])
    for code, row in h["gminy"].iterrows():
        unit = units_by_id[code]
        base = {"rok": year, "teryt": code, "gmina": row["name"], "powiat": unit["p"], "wojewodztwo": unit["w"],
                "typ": unit["ty"], "uprawnieni": row["eligible"], "karty_wydane": row["cards"],
                "glosy_oddane": row["cast"], "glosy_wazne": row["valid"], "glosy_niewazne": row["invalid"]}
        wide = dict(base)
        for group in group_table.columns:
            wide["grp_" + group] = int(group_table.loc[code, group])
        wide_rows.append(wide)
        for committee in h["committees"]:
            if row[committee] > 0:
                long = dict(base)
                long["komitet"] = committee
                long["ugrupowanie"] = h["committee_group"][committee]
                long["glosy"] = int(row[committee])
                long_rows.append(long)
    return long_rows, wide_rows


def export_processed_csv(hs, units_gminy):
    """Tabele CSV w data/processed – do pracy pisemnej i analiz w innych programach."""
    units_by_id = {}
    for unit in units_gminy:
        units_by_id[unit["id"]] = unit
    all_long = []
    all_wide = []
    for year, h in hs.items():
        long_rows, wide_rows = csv_rows_for_year(year, h, units_by_id)
        all_long.extend(long_rows)
        all_wide.extend(wide_rows)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(all_long).to_csv(PROCESSED_DIR / "wyniki_gminy_long.csv", index=False, encoding="utf-8")
    pd.DataFrame(all_wide).to_csv(PROCESSED_DIR / "wyniki_gminy_ugrupowania.csv", index=False, encoding="utf-8")
    print(f"[export] CSV: {len(all_long):,} wierszy (long), {len(all_wide):,} wierszy (gmina-rok) -> {PROCESSED_DIR}")

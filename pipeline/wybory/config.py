"""Ścieżki do folderów z danymi i funkcje wczytujące pliki konfiguracyjne z pipeline/config:
ugrupowania (parties.json), wyjątki TERYT, scalenia geometrii i oficjalne wyniki PKW.
Z tego modułu korzystają wszystkie pozostałe moduły pipeline'u.
"""
import json
from pathlib import Path

import pandas as pd

# __file__ to ten plik; dwa poziomy wyżej jest folder pipeline/, trzy – katalog projektu
PIPELINE_DIR = Path(__file__).resolve().parent.parent
ROOT = PIPELINE_DIR.parent
CONFIG_DIR = PIPELINE_DIR / "config"
RAW_DIR = ROOT / "data" / "raw"
KBW_DIR = RAW_DIR / "kbw"
PRG_DIR = RAW_DIR / "prg"
PROCESSED_DIR = ROOT / "data" / "processed"
OUT_DIR = ROOT / "frontend" / "public" / "data"

YEARS = [2005, 2007, 2011, 2015, 2019, 2023]

# kolumny wspólnej tabeli wyników (po nich są kolumny z głosami na komitety)
META_COLS = ["teryt6", "name", "abroad", "eligible", "cards", "cast", "valid", "invalid"]

# Nazwa komitetu w pliku reference_national.json -> wzorzec, po którym szukamy go w wynikach danego roku.
# To wyrażenia regularne (re.search, bez rozróżniania wielkości liter); tylko „Samoobrona” potrzebuje
# prawdziwego wzorca: ^ i $ oznaczają, że cała nazwa ma być jedną z trzech wersji.
REFERENCE_LABEL_PATTERNS = {
    "SLD": "Sojusz Lewicy Demokratycznej",
    "LiD": "Lewica i Demokraci",
    "Zjednoczona Lewica": "Zjednoczona Lewica",
    "Nowa Lewica": "NOWA LEWICA",
    "PO": "Platforma Obywatelska",
    "KO": "KOALICJA OBYWATELSKA",
    "PiS": "Prawo i Sprawiedliwo",
    "PSL": "Polskie Stronnictwo Ludowe",
    "Trzecia Droga": "TRZECIA DROGA",
    "Samoobrona": "^Samoobrona( RP| Rzeczypospolitej Polskiej)?$",
    "LPR": "Liga Polskich Rodzin",
    "Nowoczesna": "Nowoczesna",
    "Ruch Palikota": "Ruch Palikota",
    "Kukiz'15": "Kukiz",
    "KORWiN": "Komitet Wyborczy KORWiN",
    "Konfederacja": "KONFEDERACJA",
    "Razem": "Partia Razem",
}


def load_parties():
    with open(CONFIG_DIR / "parties.json", encoding="utf-8") as f:
        return json.load(f)


def load_exceptions():
    table = pd.read_csv(CONFIG_DIR / "teryt_exceptions.csv", dtype=str, encoding="utf-8")
    table["year_from"] = table["year_from"].astype(int)
    table["year_to"] = table["year_to"].astype(int)
    # kody czytamy jako tekst, ale uzupełniamy zera z przodu (np. 26301 -> 026301)
    table["src_teryt6"] = table["src_teryt6"].str.zfill(6)
    table["dst_teryt7"] = table["dst_teryt7"].str.zfill(7)
    return table


def load_geometry_merges():
    table = pd.read_csv(CONFIG_DIR / "geometry_merges.csv", dtype=str, encoding="utf-8")
    table["child_teryt7"] = table["child_teryt7"].str.zfill(7)
    table["parent_teryt7"] = table["parent_teryt7"].str.zfill(7)
    return table


def load_reference():
    """Oficjalne wyniki PKW: słownik {rok: {...}}. Klucze zaczynające się od „_” to komentarze w pliku."""
    with open(CONFIG_DIR / "reference_national.json", encoding="utf-8") as f:
        data = json.load(f)
    reference = {}
    for key in data:
        if key.startswith("_"):
            continue
        reference[int(key)] = data[key]
    return reference

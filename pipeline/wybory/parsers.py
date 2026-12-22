"""Czyta pliki z wynikami KBW (w każdym roku inny format: XLS albo CSV) i sprowadza je do wspólnej tabeli.
Każdy rok ma własną funkcję parse_<rok>, bo nazwy kolumn w plikach są różne. Korzysta z pandas;
ścieżki do plików bierze z config.py.

Każdy parser zwraca słownik {"year", "table", "committees"}. Kolumny tabeli:
    teryt6   – 6-cyfrowy kod TERYT gminy (WWPPGG) albo None dla obwodów zagranicznych bez kodu
    name     – nazwa jednostki z pliku źródłowego
    abroad   – True dla obwodów zagranicznych i statków (nie ma ich na mapie, ale liczą się do sum krajowych)
    eligible – uprawnieni do głosowania
    cards    – karty wydane (podstawa frekwencji wg PKW)
    cast     – karty ważne wyjęte z urny (głosy oddane)
    valid    – głosy ważne
    invalid  – głosy nieważne
    + jedna kolumna na każdy komitet (liczba głosów; 0, jeśli komitet nie startował w danym okręgu)
"""
import warnings

import pandas as pd

from .config import KBW_DIR, META_COLS, YEARS

# biblioteka do starych plików .xls wypisuje ostrzeżenia, które nic nie zmieniają w wynikach
warnings.filterwarnings("ignore", category=FutureWarning)
warnings.filterwarnings("ignore", message=".*xlrd.*")
warnings.filterwarnings("ignore", message=".*calamine.*")

NUMBER_COLUMNS = ["eligible", "cards", "cast", "valid", "invalid"]
# w plikach 2019 i 2023 komitety są w kolumnach po tej kolumnie
VALID_VOTES_COLUMN = "Liczba głosów ważnych oddanych łącznie na wszystkie listy kandydatów"


def clean_teryt(value):
    """Kod TERYT jako tekst z 6 cyframi. Excel bywa zapisuje go jako liczbę (20101.0), CSV z 2023 gubi zero z przodu."""
    if pd.isna(value):
        return None
    text = str(value).strip()
    if text.endswith(".0"):
        text = text[:-2]
    if text == "" or text.lower() == "nan":
        return None
    return text.zfill(6)


def is_committee_column(column_name):
    """W plikach 2005–2015 kolumny komitetów mają postać „numer listy - nazwa”, np. „5 - Prawo i Sprawiedliwość”."""
    text = str(column_name)
    if "-" not in text:
        return False
    number = text.split("-", 1)[0].strip()
    return number.isdigit()


def clean_committee_name(name):
    """Usuwa numer listy z przodu i dopisek „ - ZPOW-...” (2019) oraz zbędne spacje i znaki nowej linii."""
    text = str(name)
    if is_committee_column(text):
        text = text.split("-", 1)[1]
    if " - ZPOW-" in text:
        text = text.split(" - ZPOW-")[0]
    # split() bez argumentu dzieli po dowolnych białych znakach, więc ten zapis zamienia je na pojedyncze spacje
    return " ".join(text.split())


def is_abroad(teryt6, name):
    """Obwody zagraniczne i statki: brak kodu, kod „powiatu” 98 lub 99 albo odpowiednia nazwa."""
    # pandas zapisuje brakujący kod jako pustą wartość (NaN), stąd pd.isna zamiast „is None”
    if pd.isna(teryt6):
        return True
    if teryt6[2:4] in ["98", "99"]:
        return True
    name_lower = str(name).lower()
    if "zagranic" in name_lower or "statk" in name_lower:
        return True
    return False


def to_integers(table, columns):
    """Puste komórki (komitet nie startował) -> 0, reszta -> liczba całkowita."""
    for column in columns:
        numbers = pd.to_numeric(table[column], errors="coerce")
        table[column] = numbers.fillna(0).round().astype("int64")
    return table


def finish_table(year, table, raw_committee_names):
    """Wspólny koniec każdego parsera: nazwy komitetów, liczby całkowite, znacznik zagranicy, kolejność kolumn."""
    new_names = {}
    committees = []
    for raw_name in raw_committee_names:
        clean_name = clean_committee_name(raw_name)
        new_names[raw_name] = clean_name
        committees.append(clean_name)
    table = table.rename(columns=new_names)
    table = to_integers(table, NUMBER_COLUMNS + committees)
    abroad_flags = []
    for teryt6, name in zip(table["teryt6"], table["name"]):
        abroad_flags.append(is_abroad(teryt6, name))
    table["abroad"] = abroad_flags
    table = table[META_COLS + committees].reset_index(drop=True)
    return {"year": year, "table": table, "committees": committees}


def build_table(raw, teryt_column, column_names):
    """Nowa tabela z kolumnami: teryt6, name i kolumny liczbowe wskazane w słowniku column_names."""
    teryt_codes = []
    for value in raw[teryt_column]:
        teryt_codes.append(clean_teryt(value))
    table = pd.DataFrame({"teryt6": teryt_codes, "name": raw["Gmina"]})
    for our_name, file_name in column_names.items():
        table[our_name] = raw[file_name]
    return table


def committee_columns_2005_2015(raw):
    columns = []
    for column in raw.columns:
        if is_committee_column(column):
            columns.append(column)
    return columns


def copy_committees(table, raw, committees):
    for column in committees:
        table[column] = raw[column]
    return table


def parse_2005():
    raw = pd.read_excel(KBW_DIR / "2005" / "sejm2005-lis-gm.xls", dtype={"TERYT": str})
    table = build_table(raw, "TERYT", {
        "eligible": "Uprawnieni do głosowania",
        "cards": "Karty wydane (frekwencja)",
        "cast": "Karty ważne (głosy oddane)",
        "valid": "Głosy ważne",
        "invalid": "Głosy nieważne",
    })
    committees = committee_columns_2005_2015(raw)
    table = copy_committees(table, raw, committees)
    return finish_table(2005, table, committees)


def parse_2007():
    raw = pd.read_excel(KBW_DIR / "2007" / "sejm2007-gm-listy.xls", dtype={"Kod gm.": str, "Kod pow.": str})
    table = build_table(raw, "Kod gm.", {"eligible": "Upr.", "cards": "Frekw.", "cast": "Odd.", "valid": "Ważne"})
    table["invalid"] = pd.to_numeric(table["cast"]) - pd.to_numeric(table["valid"])
    committees = committee_columns_2005_2015(raw)
    table = copy_committees(table, raw, committees)
    return finish_table(2007, table, committees)


def parse_2011():
    raw = pd.read_excel(KBW_DIR / "2011" / "2011-gl-lis-gm.xls", dtype={"TERYT": str})
    table = build_table(raw, "TERYT", {
        "eligible": "Liczba uprawnionych do głosowania",
        "cards": "Liczba kart wydanych",
        "cast": "Karty ważne",
        "valid": "Głosy ważne",
        "invalid": "Głosy nieważne",
    })
    committees = committee_columns_2005_2015(raw)
    table = copy_committees(table, raw, committees)
    return finish_table(2011, table, committees)


def parse_2015():
    raw = pd.read_excel(KBW_DIR / "2015" / "2015-gl-lis-gm" / "2015-gl-lis-gm.xls", dtype={"TERYT": str})
    table = build_table(raw, "TERYT", {
        "eligible": "Liczba wyborców",
        "cards": "Wydane karty",
        "cast": "Karty ważne",
        "valid": "Głosy ważne",
        "invalid": "Głosy nieważne",
    })
    committees = committee_columns_2005_2015(raw)
    table = copy_committees(table, raw, committees)
    return finish_table(2015, table, committees)


def read_csv_2019_2023(path, encoding):
    raw = pd.read_csv(path, sep=";", dtype=str, encoding=encoding)
    stripped_names = []
    for column in raw.columns:
        stripped_names.append(str(column).strip())
    raw.columns = stripped_names
    return raw


def committee_columns_2019_2023(raw):
    # komitety to wszystkie kolumny po kolumnie z sumą głosów ważnych
    all_columns = list(raw.columns)
    position = all_columns.index(VALID_VOTES_COLUMN)
    return all_columns[position + 1:]


def columns_2019_2023():
    return {
        "eligible": "Liczba wyborców uprawnionych do głosowania",
        "cards": "Liczba wyborców, którym wydano karty do głosowania",
        "cast": "Liczba kart ważnych",
        "valid": VALID_VOTES_COLUMN,
        "invalid": "Liczba głosów nieważnych",
    }


def parse_2019():
    path = KBW_DIR / "2019" / "wyniki_gl_na_listy_po_gminach_sejm_csv" / "wyniki_gl_na_listy_po_gminach_sejm.csv"
    raw = read_csv_2019_2023(path, "utf-8")
    table = build_table(raw, "Kod TERYT", columns_2019_2023())
    committees = committee_columns_2019_2023(raw)
    table = copy_committees(table, raw, committees)
    return finish_table(2019, table, committees)


def abroad_row_2023(gminy_raw, okregi_raw, committees):
    """Zagranica i statki w 2023 r. = oficjalny wynik okręgu nr 19 minus 18 dzielnic Warszawy.

    Plik gminny KBW z 2023 r. pomija 8 obwodów na statkach, a dla zagranicy podaje liczby niezgodne
    z obwieszczeniem PKW. Okręg 19 to Warszawa + zagranica + statki, a dane Warszawy w pliku
    gminnym są poprawne, więc odejmując je dostajemy dokładnie zagranicę i statki.
    """
    district_19 = okregi_raw[okregi_raw["Nr okręgu"].str.strip() == "19"]
    warsaw = gminy_raw[gminy_raw["Powiat"] == "Warszawa"]
    row = {"teryt6": None, "name": "Zagranica i statki (obwieszczenie PKW: okręg 19 − Warszawa)", "abroad": True}
    for our_name, file_name in columns_2019_2023().items():
        row[our_name] = int(pd.to_numeric(district_19[file_name]).sum() - pd.to_numeric(warsaw[file_name]).sum())
    for column in committees:
        district_votes = pd.to_numeric(district_19[column], errors="coerce").fillna(0).sum()
        warsaw_votes = pd.to_numeric(warsaw[column], errors="coerce").fillna(0).sum()
        row[clean_committee_name(column)] = int(district_votes - warsaw_votes)
    return row


def parse_2023():
    folder = KBW_DIR / "2023"
    gminy_path = folder / "wyniki_gl_na_listy_po_gminach_sejm_csv" / "wyniki_gl_na_listy_po_gminach_sejm_utf8.csv"
    okregi_path = folder / "wyniki_gl_na_listy_po_okregach_sejm_csv" / "wyniki_gl_na_listy_po_okregach_sejm_utf8.csv"
    # utf-8-sig: pliki z 2023 mają na początku znak BOM, który trzeba pominąć
    raw = read_csv_2019_2023(gminy_path, "utf-8-sig")
    okregi_raw = read_csv_2019_2023(okregi_path, "utf-8-sig")
    table = build_table(raw, "TERYT Gminy", columns_2019_2023())
    committees = committee_columns_2019_2023(raw)
    table = copy_committees(table, raw, committees)
    result = finish_table(2023, table, committees)

    # wiersze zagranicy z pliku gminnego zastępujemy jednym wierszem policzonym z pliku po okręgach
    table = result["table"]
    domestic = table[table["abroad"] == False]
    abroad_row = abroad_row_2023(raw, okregi_raw, committees)
    table = pd.concat([domestic, pd.DataFrame([abroad_row])], ignore_index=True)
    result["table"] = to_integers(table, NUMBER_COLUMNS + result["committees"])
    print(f"[parse] 2023: zagranica+statki wyliczone z pliku po okręgach (okręg 19 − Warszawa): {abroad_row['valid']} głosów ważnych")
    return result


PARSERS = {2005: parse_2005, 2007: parse_2007, 2011: parse_2011,
           2015: parse_2015, 2019: parse_2019, 2023: parse_2023}


def parse_all():
    """Wyniki wszystkich lat: słownik {rok: wynik parsera}."""
    parsed = {}
    for year in YEARS:
        result = PARSERS[year]()
        table = result["table"]
        abroad_count = int(table["abroad"].sum())
        print(f"[parse] {year}: {len(table)} wierszy, {len(result['committees'])} komitetów, {abroad_count} wierszy zagranica/statki")
        parsed[year] = result
    return parsed

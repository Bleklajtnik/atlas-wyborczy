"""Przypisuje wyniki z każdego roku do dzisiejszych gmin PRG po kodzie TERYT i sumuje je do powiatów,
województw i całego kraju. Korzysta z pandas oraz z plików konfiguracyjnych teryt_exceptions.csv
(zmiany kodów gmin) i parties.json (które komitety należą do którego ugrupowania).

Kroki dla jednego roku:
1. kod 6-cyfrowy z pliku KBW -> kod 7-cyfrowy z PRG (po pierwszych 6 cyfrach; w PRG są one unikalne),
2. wyjątki z teryt_exceptions.csv: zmiany kodów, reforma powiatów 2002, Warszawa, gminy połączone,
3. sumowanie wierszy z tym samym kodem docelowym (np. 18 dzielnic Warszawy -> jedna gmina),
4. przypisanie komitetów do ugrupowań,
5. sumy dla powiatów (4 cyfry kodu), województw (2 cyfry) i całego kraju (razem z zagranicą).
"""
import pandas as pd

NUMBER_COLUMNS = ["eligible", "cards", "cast", "valid", "invalid"]


def committee_matches(name, pattern):
    """Czy nazwa komitetu pasuje do wzorca z parties.json (wielkość liter nie ma znaczenia).

    Wzorzec zaczynający się od „^” musi pasować do początku nazwy, każdy inny – do dowolnego fragmentu.
    """
    name_lower = name.lower()
    pattern_lower = pattern.lower()
    if pattern_lower.startswith("^"):
        return name_lower.startswith(pattern_lower[1:])
    return pattern_lower in name_lower


def map_committees(year, committees, parties):
    """Słownik {nazwa komitetu: id ugrupowania}. Wygrywa pierwsza pasująca reguła; brak pasującej = „INNE”."""
    rules = parties["mapping"][str(year)]
    groups = {}
    for name in committees:
        group = "INNE"
        for pattern, group_id in rules:
            if committee_matches(name, pattern):
                group = group_id
                break
        groups[name] = group
    return groups


def find_prg_code(code7, prefix_to_code7, prg_names, year):
    """Kod docelowy z tabeli wyjątków szukamy po 6 cyfrach, bo 7. cyfra (typ gminy) mogła się zmienić."""
    if code7 in prg_names:
        return code7
    if code7[:6] in prefix_to_code7:
        return prefix_to_code7[code7[:6]]
    raise ValueError(f"[{year}] kod docelowy {code7} z teryt_exceptions.csv nie istnieje w PRG")


def exception_rules(exceptions, year, prefix_to_code7, prg_names):
    """Reguły z teryt_exceptions.csv obowiązujące w danym roku.

    recode  = {stary kod 6-cyfrowy: kod gminy w PRG} – wyniki trafiają do innej gminy,
    inherit = {kod gminy: kod gminy macierzystej} – gminy jeszcze nie było, pokazujemy wyniki macierzystej.
    """
    recode = {}
    inherit = {}
    for _, row in exceptions.iterrows():
        if row["year_from"] > year or row["year_to"] < year:
            continue
        target = find_prg_code(row["dst_teryt7"], prefix_to_code7, prg_names, year)
        if row["kind"] == "recode":
            recode[row["src_teryt6"]] = target
        if row["kind"] == "inherit":
            parent = prefix_to_code7.get(row["src_teryt6"], row["src_teryt6"])
            inherit[target] = parent
    return recode, inherit


def assign_prg_codes(domestic, recode, prefix_to_code7, year):
    """Kod PRG dla każdego wiersza wyników. Jeśli jakiegoś kodu nie da się dopasować, pipeline się zatrzymuje."""
    codes = []
    used_exceptions = 0
    unmatched = []
    for code6, name in zip(domestic["teryt6"], domestic["name"]):
        if code6 in recode:
            codes.append(recode[code6])
            used_exceptions = used_exceptions + 1
        elif code6 in prefix_to_code7:
            codes.append(prefix_to_code7[code6])
        else:
            codes.append(None)
            unmatched.append((code6, name))
    if unmatched:
        raise ValueError(f"[{year}] niedopasowane kody TERYT (dodaj je do teryt_exceptions.csv): {unmatched}")
    return codes, used_exceptions


def check_all_gminy_have_results(prg_units, gminy, inherit, year):
    """Każda gmina z PRG musi mieć wyniki (albo dziedziczyć je po gminie macierzystej)."""
    missing = []
    for code7, name in zip(prg_units["teryt7"], prg_units["name"]):
        if code7 not in gminy.index and code7 not in inherit:
            missing.append((code7, name))
    if missing:
        raise ValueError(f"[{year}] gminy PRG bez wyników: {missing}")


def sum_by_prefix(gminy, numeric, length, index_name):
    """Sumy dla powiatów (pierwsze 4 cyfry kodu) albo województw (pierwsze 2 cyfry)."""
    table = gminy[numeric].copy()
    prefixes = []
    for code7 in table.index:
        prefixes.append(code7[:length])
    table[index_name] = prefixes
    return table.groupby(index_name)[numeric].sum()


def harmonize_year(parsed, prg_units, parties, exceptions):
    """Wyniki jednego roku na siatce dzisiejszych gmin; zwraca słownik z tabelami gmin, powiatów i województw."""
    year = parsed["year"]
    committees = parsed["committees"]
    table = parsed["table"]
    numeric = NUMBER_COLUMNS + committees

    prefix_to_code7 = {}
    prg_names = {}
    for code7, name in zip(prg_units["teryt7"], prg_units["name"]):
        prefix_to_code7[code7[:6]] = code7
        prg_names[code7] = name
    recode, inherit = exception_rules(exceptions, year, prefix_to_code7, prg_names)

    domestic = table[table["abroad"] == False].copy()
    abroad = table[table["abroad"] == True]
    codes, used_exceptions = assign_prg_codes(domestic, recode, prefix_to_code7, year)
    domestic["teryt7"] = codes

    # groupby + sum: wiersze z tym samym kodem (np. dzielnice Warszawy) sumują się w jedną gminę
    gminy = domestic.groupby("teryt7")[numeric].sum()
    names = []
    for code7 in gminy.index:
        names.append(prg_names[code7])
    gminy.insert(0, "name", names)
    check_all_gminy_have_results(prg_units, gminy, inherit, year)

    abroad_sum = abroad[numeric].sum()
    return {
        "year": year,
        "committees": committees,
        "committee_group": map_committees(year, committees, parties),
        "gminy": gminy,
        "powiaty": sum_by_prefix(gminy, numeric, 4, "teryt4"),
        "wojewodztwa": sum_by_prefix(gminy, numeric, 2, "teryt2"),
        "national": gminy[numeric].sum() + abroad_sum,
        "abroad": abroad_sum,
        "inherit": inherit,
        "exceptions_used": used_exceptions,
    }


def group_votes(harmonized, table):
    """Tabela z sumą głosów każdego ugrupowania (kolumny = id ugrupowań) dla każdego wiersza podanej tabeli."""
    result = pd.DataFrame(index=table.index)
    for committee in harmonized["committees"]:
        group = harmonized["committee_group"][committee]
        if group in result.columns:
            result[group] = result[group] + table[committee]
        else:
            result[group] = table[committee].copy()
    return result

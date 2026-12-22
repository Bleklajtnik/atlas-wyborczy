"""Sprawdza, czy suma głosów z gmin, obwodów zagranicznych i statków zgadza się z oficjalnym wynikiem ogólnopolskim PKW.
Wartości wzorcowe pochodzą z pipeline/config/reference_national.json (przez config.py); raport trafia do meta.json
i data/processed/verification.json. Jeśli coś się nie zgadza, run.py kończy się kodem błędu.
"""
import re

from .config import REFERENCE_LABEL_PATTERNS


def make_check(name, ours, expected):
    """Jedna kontrola: nasza suma, liczba z PKW, różnica i czy są równe."""
    ours = int(ours)
    expected = int(expected)
    return {"check": name, "pipeline": ours, "pkw": expected, "diff": ours - expected, "ok": ours == expected}


def find_committee(committees, label, year):
    """Komitet z wyników, który odpowiada nazwie z pliku referencyjnego (musi być dokładnie jeden)."""
    pattern = REFERENCE_LABEL_PATTERNS[label]
    matched = []
    for name in committees:
        # re.search szuka wzorca w dowolnym miejscu nazwy; IGNORECASE – wielkość liter nie ma znaczenia
        if re.search(pattern, name, re.IGNORECASE):
            matched.append(name)
    if len(matched) != 1:
        raise ValueError(f"[{year}] etykieta referencyjna {label!r} pasuje do {matched} (oczekiwano dokładnie jednego komitetu)")
    return matched[0]


def build_checks(h, ref):
    """Lista kontroli: głosy ważne, karty, głosy oddane, uprawnieni (jeśli PKW je podaje) i główne komitety."""
    national = h["national"]
    checks = [make_check("głosy ważne (kraj + zagranica)", national["valid"], ref["valid"])]
    if "cards_issued" in ref:
        checks.append(make_check("karty wydane", national["cards"], ref["cards_issued"]))
    if "votes_cast" in ref:
        checks.append(make_check("głosy oddane (karty ważne z urn)", national["cast"], ref["votes_cast"]))
    if "eligible" in ref:
        checks.append(make_check("uprawnieni", national["eligible"], ref["eligible"]))
    for label, votes in ref["parties"].items():
        committee = find_committee(h["committees"], label, h["year"])
        checks.append(make_check(f"{label} = {committee}", national[committee], votes))
    return checks


def verify_year(h, ref):
    """Raport weryfikacji jednego roku (słownik zapisywany potem do JSON)."""
    national = h["national"]
    checks = build_checks(h, ref)
    all_ok = True
    for check in checks:
        if not check["ok"]:
            all_ok = False
    turnout = national["cards"] / national["eligible"] * 100
    report = {
        "year": h["year"],
        "domestic_valid": int(h["gminy"]["valid"].sum()),
        "abroad_valid": int(h["abroad"]["valid"]),
        "turnout_pct": round(float(turnout), 2),
        "turnout_pct_pkw": ref["turnout_pct"],
        "checks": checks,
        "all_ok": all_ok,
        "source": ref["source"],
    }
    status = "OK"
    if not all_ok:
        status = "ROZBIEŻNOŚCI"
    print(f"[verify] {h['year']}: {status}; głosy ważne kraj={report['domestic_valid']:,} "
          f"zagranica={report['abroad_valid']:,} frekwencja={report['turnout_pct']}% (PKW {ref['turnout_pct']}%)")
    for check in checks:
        if not check["ok"]:
            print(f"         !! {check['check']}: pipeline={check['pipeline']:,} PKW={check['pkw']:,} diff={check['diff']:+,}")
    return report

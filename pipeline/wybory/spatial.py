"""Liczy autokorelację przestrzenną wyników na poziomie gmin: globalny indeks Morana I i lokalne klastry LISA
(Anselin 1995). Korzysta z libpysal (macierz sąsiedztwa) i esda (statystyki Morana); wynik zapisuje export.py.

Zmienne: frekwencja oraz udział każdego ugrupowania, które w danym roku miało w kraju co najmniej 3% głosów.
Sąsiedztwo: typu queen (wspólny bok albo wierzchołek) na pełnych, nieuproszczonych granicach gmin.
LISA: 999 permutacji, poziom istotności 0,05; kody klastrów jak w esda: 1 = HH, 2 = LH, 3 = LL, 4 = HL.
"""
import numpy as np
import pandas as pd
from esda.moran import Moran, Moran_Local
from libpysal.weights import Queen

from .harmonize import group_votes

MIN_SHARE = 0.03
PERMUTATIONS = 999
ALPHA = 0.05
SEED = 20240101


def build_weights(gminy_full):
    """Macierz sąsiedztwa queen; transform „r” = wagi w wierszu sumują się do 1 (średnia z sąsiadów)."""
    weights = Queen.from_dataframe(gminy_full, ids=list(gminy_full["teryt7"]), use_index=False, silence_warnings=True)
    weights.transform = "r"
    print(f"[spatial] wagi Queen: n={weights.n}, średnia liczba sąsiadów={weights.mean_neighbors:.2f}, wyspy={len(weights.islands)}")
    return weights


def national_group_shares(h):
    """Udział każdego ugrupowania w głosach ważnych w całym kraju (0..1)."""
    votes = {}
    for committee in h["committees"]:
        group = h["committee_group"][committee]
        votes[group] = votes.get(group, 0) + h["national"][committee]
    shares = {}
    for group in votes:
        shares[group] = votes[group] / h["national"]["valid"]
    return shares


def variables_for_year(h):
    """Tabela zmiennych (wiersze = gminy): frekwencja i udziały ugrupowań z wynikiem krajowym >= 3%."""
    gminy = h["gminy"]
    group_table = group_votes(h, gminy)
    national_shares = national_group_shares(h)
    variables = pd.DataFrame(index=gminy.index)
    variables["turnout"] = gminy["cards"] / gminy["eligible"]
    for group in group_table.columns:
        if group != "INNE" and national_shares[group] >= MIN_SHARE:
            variables[group] = group_table[group] / gminy["valid"]
    return variables


def analyze_variable(values, weights, year, name):
    """Moran I i klastry LISA dla jednej zmiennej. Zwraca statystyki Morana i słownik {kod gminy: kod klastra}."""
    # Moran w esda nie ma parametru seed, losuje przez numpy – ustalamy ziarno, żeby wynik był powtarzalny
    np.random.seed(SEED)
    global_moran = Moran(values, weights, permutations=PERMUTATIONS)
    local_moran = Moran_Local(values, weights, permutations=PERMUTATIONS, seed=SEED)
    moran = {
        "I": round(float(global_moran.I), 4),
        "EI": round(float(global_moran.EI), 4),
        "z": round(float(global_moran.z_sim), 2),
        "p": round(float(global_moran.p_sim), 4),
    }
    # zapisujemy tylko gminy z istotnym klastrem (p < 0,05); q to numer ćwiartki wykresu Morana
    clusters = {}
    counts = {1: 0, 2: 0, 3: 0, 4: 0}
    for code7, quadrant, p_value in zip(weights.id_order, local_moran.q, local_moran.p_sim):
        if p_value < ALPHA:
            clusters[code7] = int(quadrant)
            counts[int(quadrant)] = counts[int(quadrant)] + 1
    print(f"[spatial] {year} {name:8s} I={global_moran.I:.3f} p={global_moran.p_sim:.3f}  "
          f"LISA: HH={counts[1]} LL={counts[3]} HL={counts[4]} LH={counts[2]}")
    return moran, clusters


def analyze_year(h, weights):
    """Moran I i LISA dla wszystkich zmiennych jednego roku (słownik zapisywany do spatial/<rok>.json)."""
    # kolejność wierszy musi być taka sama jak w macierzy sąsiedztwa
    variables = variables_for_year(h).reindex(weights.id_order)
    # gminy „dziedziczące” (np. Jaśliska przed 2010 r.) dostają wartości gminy macierzystej, żeby nie było dziur
    for child, parent in h["inherit"].items():
        variables.loc[child] = variables.loc[parent]
    variables = variables.fillna(0)
    moran = {}
    lisa = {}
    for name in variables.columns:
        values = variables[name].to_numpy(dtype=float)
        moran[name], lisa[name] = analyze_variable(values, weights, h["year"], name)
    params = {"weights": "queen", "permutations": PERMUTATIONS, "alpha": ALPHA, "min_share": MIN_SHARE}
    return {"year": h["year"], "moran": moran, "lisa": lisa, "params": params}

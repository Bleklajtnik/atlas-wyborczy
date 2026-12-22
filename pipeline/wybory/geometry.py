"""Przygotowuje granice z Państwowego Rejestru Granic (PRG) dla trzech poziomów: gmin, powiatów i województw.
Scala gminy utworzone po ostatnich wyborach z gminami macierzystymi, upraszcza granice i zapisuje GeoJSON
dla przeglądarki. Korzysta z GeoPandas i shapely; scalenia gmin czyta z pipeline/config/geometry_merges.csv.

Kolejność: warstwy A01/A02/A03 z PRG -> scalenie gmin z 2025 r. -> opisy (typ, powiat, województwo)
-> uproszczenie gmin -> powiaty i województwa jako połączenie (dissolve) uproszczonych gmin -> EPSG:4326.
"""
import json

import geopandas as gpd
import shapely
from shapely.geometry import mapping

from .config import PRG_DIR, PROCESSED_DIR, load_geometry_merges

CRS_METRIC = "EPSG:2180"  # układ PL-1992 w metrach – w nim liczymy powierzchnię i upraszczamy granice
CRS_OUT = "EPSG:4326"     # długość i szerokość geograficzna – tego oczekuje MapLibre


def read_prg_layer(file_name, columns, new_names):
    layer = gpd.read_file(PRG_DIR / f"{file_name}.shp", columns=columns)
    return layer.rename(columns=new_names)


def clean_powiat_name(name):
    """„powiat krakowski” -> „krakowski” (miasta na prawach powiatu nie mają tego słowa)."""
    text = str(name)
    if text.startswith("powiat "):
        return text[len("powiat "):]
    return text


def read_merges(gminy):
    """Z geometry_merges.csv: {kod nowej gminy: kod gminy macierzystej} i {kod macierzystej: jej nazwa}.

    Kody szukamy po 6 cyfrach, bo 7. cyfra (typ gminy) w pliku mogła być inna niż w PRG.
    """
    merges = load_geometry_merges()
    by_prefix = {}
    for code7 in gminy["teryt7"]:
        by_prefix[code7[:6]] = code7
    merge_map = {}
    parent_names = {}
    for _, row in merges.iterrows():
        child = by_prefix[row["child_teryt7"][:6]]
        parent = by_prefix[row["parent_teryt7"][:6]]
        merge_map[child] = parent
        parent_names[parent] = row["parent_name"]
    return merges, merge_map, parent_names


def merge_new_gminy(gminy):
    """Gminy utworzone w 2025 r. (bez wyników wyborów) łączymy z gminami, z których powstały."""
    merges, merge_map, parent_names = read_merges(gminy)
    new_codes = []
    for code7 in gminy["teryt7"]:
        new_codes.append(merge_map.get(code7, code7))
    gminy["teryt7"] = new_codes
    gminy = gminy.to_crs(CRS_METRIC)
    # dissolve łączy poligony o tym samym kodzie: nazwa – pierwsza z grupy, powierzchnia – suma
    gminy = gminy.dissolve(by="teryt7", aggfunc={"name": "first", "area_ha": "sum"}).reset_index()
    names = []
    for code7, name in zip(gminy["teryt7"], gminy["name"]):
        names.append(parent_names.get(code7, name))
    gminy["name"] = names
    gminy["geometry"] = shapely.make_valid(gminy.geometry.values)
    print(f"[geometry] po scaleniu ({len(merges)} scaleń): {len(gminy)} gmin")
    return gminy, merges


def add_descriptions(gminy, pow_names, woj_names):
    """Typ gminy (7. cyfra kodu), nazwa powiatu i województwa, powierzchnia w km²."""
    types = []
    powiat_names = []
    woj_names_list = []
    for code7 in gminy["teryt7"]:
        types.append(code7[6])
        powiat_names.append(pow_names[code7[:4]])
        woj_names_list.append(woj_names[code7[:2]])
    gminy["type"] = types
    gminy["pow_name"] = powiat_names
    gminy["woj_name"] = woj_names_list
    gminy["area_km2"] = (gminy.geometry.area / 1e6).round(2)
    return gminy.sort_values("teryt7").reset_index(drop=True)


def simplify_gminy(gminy, tolerance_m):
    """Upraszcza granice gmin o tolerancji w metrach.

    simplify_coverage upraszcza każdą wspólną granicę dwóch gmin tylko raz, więc między sąsiadami
    nie powstają szczeliny ani nakładki (zwykłe simplify robiłoby to osobno dla każdej gminy).
    """
    simplified = gminy.copy()
    new_geometry = gminy.geometry.simplify_coverage(tolerance_m, simplify_boundary=True)
    simplified["geometry"] = shapely.make_valid(new_geometry.values)
    before = sum(shapely.get_num_coordinates(gminy.geometry.values))
    after = sum(shapely.get_num_coordinates(simplified.geometry.values))
    print(f"[geometry] simplify_coverage({tolerance_m} m): wierzchołki {before:,} -> {after:,}")
    return simplified


def dissolve_by_prefix(gminy, length, code_column, names):
    """Powiaty (pierwsze 4 cyfry kodu) albo województwa (2 cyfry) jako połączenie poligonów gmin."""
    table = gminy.copy()
    prefixes = []
    for code7 in table["teryt7"]:
        prefixes.append(code7[:length])
    table[code_column] = prefixes
    dissolved = table.dissolve(by=code_column, aggfunc={"woj_name": "first"}).reset_index()
    unit_names = []
    for code in dissolved[code_column]:
        unit_names.append(names[code])
    dissolved["name"] = unit_names
    dissolved["geometry"] = shapely.make_valid(dissolved.geometry.values)
    return dissolved


def build_geometries(tolerance_m):
    """Wszystkie geometrie: słownik z uproszczonymi gminami, powiatami i województwami (EPSG:4326)
    oraz pełnymi granicami gmin (EPSG:2180) do analizy przestrzennej."""
    columns = ["JPT_KOD_JE", "JPT_NAZWA_"]
    gminy = read_prg_layer("A03_Granice_gmin", columns + ["JPT_POWIER"],
                           {"JPT_KOD_JE": "teryt7", "JPT_NAZWA_": "name", "JPT_POWIER": "area_ha"})
    powiaty = read_prg_layer("A02_Granice_powiatow", columns, {"JPT_KOD_JE": "teryt4", "JPT_NAZWA_": "name"})
    wojewodztwa = read_prg_layer("A01_Granice_wojewodztw", columns, {"JPT_KOD_JE": "teryt2", "JPT_NAZWA_": "name"})
    print(f"[geometry] PRG: {len(gminy)} gmin, {len(powiaty)} powiatów, {len(wojewodztwa)} województw, CRS={gminy.crs}")

    pow_names = {}
    for code4, name in zip(powiaty["teryt4"], powiaty["name"]):
        pow_names[code4] = clean_powiat_name(name)
    woj_names = {}
    for code2, name in zip(wojewodztwa["teryt2"], wojewodztwa["name"]):
        woj_names[code2] = name

    gminy, merges = merge_new_gminy(gminy)
    gminy_full = add_descriptions(gminy, pow_names, woj_names)
    gminy_simple = simplify_gminy(gminy_full, tolerance_m)
    powiaty_simple = dissolve_by_prefix(gminy_simple, 4, "teryt4", pow_names)
    woj_simple = dissolve_by_prefix(gminy_simple, 2, "teryt2", woj_names)
    print(f"[geometry] dissolve: {len(powiaty_simple)} powiatów, {len(woj_simple)} województw")

    gmina_columns = ["teryt7", "name", "type", "pow_name", "woj_name", "area_km2", "geometry"]
    return {
        "gminy": gminy_simple[gmina_columns].to_crs(CRS_OUT),
        "powiaty": powiaty_simple[["teryt4", "name", "woj_name", "geometry"]].to_crs(CRS_OUT),
        "wojewodztwa": woj_simple[["teryt2", "name", "geometry"]].to_crs(CRS_OUT),
        "gminy_full": gminy_full,
        "merges": merges.to_dict("records"),
    }


def write_geojson(gdf, id_column, path, property_names):
    """Zapisuje warstwę jako GeoJSON; współrzędne zaokrąglone do 5 miejsc po przecinku (ok. 1 m)."""
    features = []
    for _, row in gdf.iterrows():
        geometry = shapely.set_precision(row.geometry, 1e-5, mode="pointwise")
        properties = {"id": row[id_column]}
        for name in property_names:
            properties[name] = row[name]
        features.append({"type": "Feature", "id": row[id_column], "properties": properties, "geometry": mapping(geometry)})
    collection = {"type": "FeatureCollection", "features": features}
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        # separators bez spacji = mniejszy plik
        json.dump(collection, f, ensure_ascii=False, separators=(",", ":"))
    print(f"[geometry] zapisano {path.name}: {len(features)} obiektów, {path.stat().st_size / 1e6:.2f} MB")


def unit_rows(gdf, id_column, extra_columns):
    """Lista jednostek do meta.json: id, nazwa, dodatkowe pola, punkt na etykietę (c) i prostokąt otaczający (b)."""
    points = gdf.geometry.representative_point()
    bounds = gdf.geometry.bounds
    rows = []
    for i, row in gdf.iterrows():
        unit = {"id": row[id_column], "n": row["name"]}
        for short_name, column in extra_columns.items():
            unit[short_name] = row[column]
        unit["c"] = [round(points[i].x, 4), round(points[i].y, 4)]
        unit["b"] = [round(bounds.loc[i, "minx"], 3), round(bounds.loc[i, "miny"], 3),
                     round(bounds.loc[i, "maxx"], 3), round(bounds.loc[i, "maxy"], 3)]
        rows.append(unit)
    return rows


def unit_tables(geo):
    """Jednostki wszystkich poziomów dla wyszukiwarki i przybliżania mapy (skrócone nazwy pól = mniejszy plik)."""
    return {
        "gminy": unit_rows(geo["gminy"], "teryt7", {"ty": "type", "p": "pow_name", "w": "woj_name", "a": "area_km2"}),
        "powiaty": unit_rows(geo["powiaty"], "teryt4", {"w": "woj_name"}),
        "wojewodztwa": unit_rows(geo["wojewodztwa"], "teryt2", {}),
    }


def save_processed(geo):
    """Pełne (nieuproszczone) granice gmin po harmonizacji – plik GeoPackage do własnych analiz, np. w QGIS."""
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    geo["gminy_full"].to_file(PROCESSED_DIR / "gminy_harmonized.gpkg", layer="gminy", driver="GPKG")
    print(f"[geometry] zapisano {PROCESSED_DIR / 'gminy_harmonized.gpkg'}")

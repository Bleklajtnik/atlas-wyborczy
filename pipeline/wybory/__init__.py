"""Pakiet z modułami pipeline'u danych wyborczych (wyniki Sejmu 2005–2023 na poziomie gmin).
Uruchamia go skrypt pipeline/run.py; moduły korzystają z pandas, GeoPandas, shapely oraz libpysal i esda.

Moduły w kolejności przetwarzania:
- config    – ścieżki do danych i wczytywanie plików konfiguracyjnych,
- geometry  – granice PRG: scalenie, uproszczenie, zapis GeoJSON,
- parsers   – osobny parser plików KBW dla każdego roku -> wspólna tabela,
- harmonize – przypisanie wyników do dzisiejszych gmin po TERYT, sumy powiatów, województw i kraju,
- verify    – porównanie sum z oficjalnymi wynikami PKW,
- export    – zapis plików JSON dla przeglądarki i tabel CSV,
- spatial   – autokorelacja przestrzenna (Moran I, LISA).
"""

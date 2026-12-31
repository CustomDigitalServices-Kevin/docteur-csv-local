# Historique / Changelog

## 1.0.0 (2026-12-31)

- Diagnostic d'un fichier CSV : encodage, double encodage, séparateur, guillemets, fins de ligne, lignes
  irrégulières, nombres régionaux, codes qu'Excel abîmerait.
- Lignes entières entre guillemets, décimales coupées par le séparateur et texte au-dessus du tableau.
- Codes qu'Excel change en date ou a déjà arrondis ; montants avec unité écrits comme des nombres.
- Lecture de `1,234` demandée quand la colonne ne tranche pas ; valeurs absentes (`-`, `N/A`) acceptées dans
  une colonne de nombres ; zéros finaux gardés à l'affichage.
- Signalement des lignes avalées par un guillemet mal placé.
- Corrections visibles avant et après, désactivables, sans suppression de données sans accord.
- Choix de trois options ou moins présentés en boutons.
- Export CSV en UTF-8 avec BOM et classeur XLSX avec identifiants en texte.

## English

- Diagnosis of a CSV file: encoding, double encoding, separator, quotes, line endings, irregular lines,
  regional numbers, codes Excel would damage.
- Whole lines between quotes, decimals cut by the separator and text above the table.
- Codes that Excel turns into dates or has already rounded; amounts with a unit written as numbers.
- The tool asks how to read `1,234` when its column does not tell; missing values (`-`, `N/A`) accepted in a
  column of numbers; last zeros kept on screen.
- Lines swallowed by a misplaced quote are reported.
- Fixes shown before and after, each optional, with no data removed without consent.
- Choices of three options or fewer shown as buttons.
- Export to CSV in UTF-8 with BOM and to an XLSX workbook with identifiers as text.

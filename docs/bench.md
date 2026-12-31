# Ouverture des copies dans Excel / Opening the copies in Excel

Contrôle du 23 décembre 2026 : Excel 16.0.20625 sous Windows, réglages régionaux français (séparateur de
liste `;`, virgule décimale). `scripts/check-excel.mjs` charge un fichier fictif de 5 lignes dans l'outil
compilé, télécharge trois copies (XLSX, CSV protégé, CSV sans protection), les ouvre dans Excel et relit
les cellules. Les valeurs attendues sont écrites dans le script.

**37 contrôles sur 37 conformes à ce que l'outil promet. 10 dégâts sur 11 conformes à ce qui était attendu
pour un CSV.**

| Cas                                         | XLSX                         | CSV avec `;` et BOM                                                                               |
| ------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------- |
| Accents, `œ`, `€`                           | Intacts                      | Intacts                                                                                           |
| Séparateur et guillemets : `Pain; "bio"`    | Une seule cellule, intacte   | Une seule cellule, intacte                                                                        |
| Zéros initiaux : `00127`                    | Texte `00127`                | **Échec : nombre 127**                                                                            |
| Nombre de 19 chiffres `1234567890123456789` | Texte intact                 | **Échec : 1234567890123450000, affiché `1,2346E+18`**                                             |
| Nombre de 16 chiffres `1234567890123456`    | Texte intact                 | **Échec : 1234567890123450, le dernier chiffre est perdu**                                        |
| Nombre de 12 chiffres `123456789012`        | Texte intact                 | Valeur gardée, **affichée `1,2346E+11`**                                                          |
| Téléphone `+33639980001`                    | Texte intact                 | **Échec : nombre 33639980001, sans le +**                                                         |
| Dates `25/12/2025` et `2025-12-25`          | Texte intact, pas une date   | Converties en date, toutes deux affichées `25/12/2025`                                            |
| Montant `1234,50`                           | Nombre 1234,5                | Nombre 1234,5                                                                                     |
| `=1+1`, `+1+1`, `-2+3`                      | Texte intact, aucune formule | Avec protection : texte, apostrophe visible. **Sans protection : formules calculées (2, 2 et 1)** |
| `@SUM(1)`                                   | Texte intact, aucune formule | Avec protection : texte, apostrophe visible. Sans protection : reste du texte (écart ci-dessous)  |

Les échecs du CSV viennent d'Excel : un CSV ne porte pas de types. L'outil les annonce et conseille le XLSX.

Écart : une formule était attendue pour `@SUM(1)` dans le CSV sans protection, Excel l'a gardé en texte. Un
seul essai, avec un nom de fonction anglais dans un Excel réglé en français : il ne prouve pas que `@` est
sans danger, la protection reste donc en place.

## Valeurs qu'Excel change en date, 31 décembre 2026

Une centaine de valeurs ouvertes dans le même Excel français, par `Workbooks.Open` avec `Local` à vrai.

| Lecture d'Excel | Valeurs                                                                                                                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date            | `10-12` `1/2` `3/4` `31/12` `1-2` `12-14` `01-02` `1/32` `2-30` `1/2025` `MAR1` `SEPT2` `mars-1` `1-mars` `1mars` `JAN1` `oct-04` `AVR1` `MAI5` `JUIN3` `JUIL4` `NOV12` `12NOV` `5 mai` `janvier1` `AVRIL1` `JUILLET4` `août5` `FÉVR3` `DÉC5` `décembre5` `janvier-2024` `5 janvier` `mars 24` |
| Heure           | `10:30` `1:2` `1:2:3`                                                                                                                                                                                                                                                                          |
| Nombre          | `1E5` `1,5E3` `+5,2` `+33` `(12)` `12%` `12 %` `1 234,50 €` `€ 5` `- 5`, et ` 007` avec une espace devant                                                                                                                                                                                      |
| Texte gardé     | `MARCH1` `JULY4` `FEB1` `fevr3` `-` `32/12` `13/13` `30-2` `29/2` `2025-12` `1.2` `10.12` `100-200` `DEC-5` `APR1` `AOUT5` `3D` `12,50-` `1.234,56-` `$5` `12,50 EUR` `25:61`                                                                                                                  |

L'outil signale aussi les mois anglais (`DEC5`, `APR1`), par la même règle : aucun Excel anglais n'a été essayé.

## Ce qui n'a pas été contrôlé

- Le double-clic sur le fichier. Le script appelle `Workbooks.Open` avec `Local` à vrai, qui applique les
  réglages régionaux ([documentation](https://learn.microsoft.com/en-us/office/vba/api/excel.workbooks.open)).
- Un Excel réglé en anglais, Excel pour Mac, Excel pour le web, LibreOffice.
- Les copies CSV séparées par une virgule, une tabulation ou une barre verticale.
- L'enregistrement du fichier depuis Excel.

## Refaire le contrôle / Run it again

Windows avec Excel, sans aucun Excel ouvert : le script refuse sinon, et n'arrête que l'instance qu'il a
créée.

```sh
npm run build
node scripts/check-excel.mjs
```

## English

Checked on December 23, 2026 with Excel 16.0.20625 on Windows, French regional settings. All 37 checks of
what the tool promises passed. The XLSX keeps accents, leading zeros, long numbers, dates and formula-like
cells as text. In the CSV, accents, separators and quotes are intact, but Excel drops leading zeros and the
`+` of phone numbers, keeps 15 digits only and converts dates. Without protection it runs `=1+1`, `+1+1`
and `-2+3`; `@SUM(1)` stayed text, against our expectation. Not checked: a double-click on the file, an
English Excel, other platforms, other separators, saving from Excel.

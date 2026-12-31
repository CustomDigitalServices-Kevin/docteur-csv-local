# Docteur CSV

[Version française](#docteur-csv) · [English version](#csv-doctor)

Réparez dans votre navigateur un fichier CSV qui s'ouvre mal dans Excel. L'outil est gratuit et
distribué sous [licence MIT](LICENSE).

1. Déposez un fichier `.csv`, `.txt` ou `.tsv`, ou essayez l'exemple fictif.
2. Vérifiez l'encodage et le séparateur, puis lisez l'ordonnance. Chaque problème montre la ligne du
   fichier, l'avant et l'après. Chaque correction se désactive ou se règle.
3. Téléchargez le classeur XLSX (conseillé) ou un CSV en UTF-8 avec BOM.

| Problème                  | Ce que fait l'outil                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| Encodage                  | Reconnaît UTF-8, UTF-16 et Windows-1252, écrit de l'UTF-8 avec BOM. CP850 et Mac Roman au choix        |
| Accents encodés deux fois | Propose la réparation avec un aperçu, ne l'applique jamais seul                                        |
| Séparateur, ligne `sep=`  | Trouve `;` `,` tabulation ou barre verticale, vous pouvez en changer                                   |
| Guillemets                | Referme ceux qui restent ouverts, double ceux qui ne le sont pas                                       |
| Lignes entre guillemets   | Ouvre les lignes écrites comme une seule cellule, ou le propose en cas de doute                        |
| Décimales non protégées   | Recolle `12,50` coupé en deux dans un CSV à virgules, si une seule lecture est possible                |
| Texte avant le tableau    | Trouve les titres de colonnes sous un « Export du… », retire ce texte sur demande                      |
| Lignes irrégulières       | Complète, recolle ou regroupe. Une case n'est supprimée que si vous le demandez                        |
| Fins de ligne mélangées   | CRLF entre les lignes, LF dans les cellules                                                            |
| Nombres régionaux         | Compte virgules et points, convertit sur demande, ne touche pas à une lecture incertaine (1,234)       |
| Codes et nombres longs    | Les garde en texte dans le XLSX, signale ceux qu'Excel change en date (10-12, MAR1) ou a déjà arrondis |
| Montants                  | `1 234,50 €`, `12 %` et `12,50-` deviennent des nombres dans le XLSX                                   |

Pour convertir les dates, supprimer les doublons ou obtenir un script Power Query, continuez avec le
[Nettoyeur de tableaux](https://www.custom-digital-services.com/outils/nettoyeur-tableaux/?utm_source=github&utm_medium=readme&utm_campaign=docteur-csv-local).

### Confidentialité

Le fichier est lu et réparé dans un worker du navigateur. La politique de sécurité de la page interdit
les connexions réseau. Seule la langue de l'interface est mémorisée, dans `localStorage`.

### Limites connues

- 32 Mio et 2 millions de cellules. Mesure du 23 décembre 2026 dans Chromium, 8 colonnes :

  | Lignes  | Taille  | Diagnostic | CSV   | XLSX  | Plus long blocage de la page |
  | ------- | ------- | ---------- | ----- | ----- | ---------------------------- |
  | 50 000  | 4,0 Mo  | 0,9 s      | 0,2 s | 1,4 s | 75 ms                        |
  | 100 000 | 8,0 Mo  | 1,4 s      | 0,3 s | 2,7 s | 84 ms                        |
  | 249 000 | 20,0 Mo | 2,9 s      | 0,7 s | 7,6 s | 95 ms                        |

- Un CSV ne porte pas de types : par défaut, Excel y retire les zéros de tête. Utilisez le XLSX.
- La protection contre les formules ajoute une apostrophe visible. Elle vient du Nettoyeur de tableaux,
  avec la même limite : une formule coupée entre deux cellules voisines n'est pas détectée.
- Une cellule entre guillemets qui contient un séparateur puis un guillemet non doublé peut être prise
  pour un guillemet jamais refermé. Désactivez alors cette correction.
- Une ligne coupée se recolle seulement si les morceaux redonnent le nombre exact de colonnes. Un retour
  à la ligne dans la dernière colonne n'est pas reconnu.
- La réparation des accents couvre le français et les autres langues latines, la ponctuation et les
  emojis. Un « à » dont l'espace insécable a été remplacé par une espace simple est perdu.
- Un ancien fichier DOS (CP850) ou Mac (Mac Roman) n'est pas reconnu : si les accents sont faux dans
  l'aperçu, choisissez son encodage.
- Les montants coupés par une virgule sont proposés à la réparation si une seule répartition des colonnes
  convient à toutes les lignes trop longues. Sinon, l'outil propose seulement de regrouper des cases.
- `1,234` ou `1.234` peut valoir 1234 ou 1 et 234 millièmes. Si la colonne ne tranche pas, il reste en
  texte et l'outil demande comment le lire.
- Une colonne de nombres garde ce type si ses exceptions sont des valeurs absentes (`-`, `N/A`), laissées en
  texte. Un autre mot met la colonne en texte : choisissez Nombre pour convertir le reste.
- Des lignes entre guillemets sous un titre peuvent être de simples valeurs (`"Dupont,Jean"`) : l'outil
  demande avant de les ouvrir.
- Un montant suivi de lettres (`12,50 EUR`) ou entre parenthèses reste en texte.
- Dans le XLSX, les dates restent en texte. Une colonne de versions ou d'articles (1.1, 1.10) ressemble à des nombres :
  1.10 garde ses deux décimales à l'écran mais vaut 1.1 pour une recherche, et la conversion des nombres le
  change en 1,10 dans le CSV. Choisissez Texte. Un nombre de plus
  de 15 chiffres reste en texte.

### Installation

Node.js 22.12 ou plus récent. `npm ci --ignore-scripts`, `npm run build`, puis `npm run serve:dist` et
ouvrez `http://127.0.0.1:4182/outils/docteur-csv/app/`. Le dossier `dist/` est statique.
`npm run verify` lance les types, l'analyse, les tests et la compilation, `npm run test:e2e` les tests
dans le navigateur, `node scripts/measure.mjs` les mesures, `node scripts/check-excel.mjs`
l'ouverture des copies dans Excel (résultats dans [docs/bench.md](docs/bench.md)). Les règles externes et leurs sources sont
dans [docs/sources.md](docs/sources.md). SheetJS 0.20.3 est fourni dans `vendor/` et reste hors des mises
à jour npm automatiques.

## CSV Doctor

Repair in your browser a CSV file that opens badly in Excel. Free, under the [MIT license](LICENSE).

1. Drop a `.csv`, `.txt` or `.tsv` file, or try the fictional example.
2. Check the encoding and the separator, then read the prescription. Each problem shows the line of the
   file, before and after. Each fix can be switched off or adjusted.
3. Download the XLSX workbook (recommended) or a CSV in UTF-8 with BOM.

It handles the encoding (UTF-8, UTF-16, Windows-1252, and CP850 or Mac Roman when you choose them), accents
encoded twice (proposed with a preview, never applied on its own), the separator and the `sep=` line, quotes
that are not closed or not doubled, whole lines written as one quoted cell, amounts cut in two by their
decimal comma, text above the table, irregular lines, mixed line endings, regional numbers, and codes that
Excel would damage or turn into dates (10-12, MAR1). In the XLSX, `$1,234.50`, `12 %` and `12.50-` become
numbers. A cell is deleted only if you ask for it. To convert dates, remove duplicates or get a
Power Query script, continue with the
[Spreadsheet cleaner](https://www.custom-digital-services.com/en-us/outils/nettoyeur-tableaux/?utm_source=github&utm_medium=readme&utm_campaign=docteur-csv-local).

### Privacy

A browser worker reads and repairs the file. The page's security policy forbids network connections. Only
the interface language is stored, in `localStorage`.

### Known limits

- 32 MiB and 2 million cells. A file of 249,000 lines and 20 MB is read in about 4 s and saved as
  XLSX in about 6 s (Chromium, December 31, 2026, details in the French table).
- A CSV carries no types: by default Excel drops leading zeros from it. Use the XLSX.
- Formula protection adds a visible apostrophe. It comes from the Spreadsheet cleaner, with the same
  limit: a formula split across two neighbouring cells is not detected.
- A quoted cell that holds a separator followed by an undoubled quote can be taken for a quote that never
  closes. Switch that fix off.
- A broken line is joined only if the pieces add up to the exact number of columns. A line break in the
  last column is not recognised.
- The accent repair covers Latin languages, punctuation and emoji. An "à" whose non-breaking space became
  a plain space is lost.
- An old DOS (CP850) or Mac (Mac Roman) file is not recognised: if the accents are wrong in the preview,
  choose its encoding.
- A repair of the amounts cut by a comma is proposed when a single set of columns fits every line that is
  too long. Otherwise, the tool only offers to group cells.
- `1,234` or `1.234` can be 1234 or 1 and 234 thousandths. When its column does not settle it, it stays as
  text and the tool asks how to read it.
- A column of numbers keeps its type when the exceptions are missing values (`-`, `N/A`), left as text. Any
  other word turns the column into text: choose Number to convert the rest.
- Lines between quotes below a title may be plain values (`"Smith,John"`): the tool asks before it opens
  them.
- An amount followed by letters (`12.50 EUR`) or between parentheses stays as text.
- Dates stay as text in the XLSX. A column of versions or item numbers (1.1, 1.10) looks like numbers: 1.10 keeps its two
  decimals on screen but equals 1.1 in a lookup, and the conversion of numbers turns it into 1,10 in the CSV.
  Choose Text. A number of more than 15 digits stays as text.

### Installation

Node.js 22.12 or later. Run `npm ci --ignore-scripts`, `npm run build`, then `npm run serve:dist` and open
`http://127.0.0.1:4182/outils/docteur-csv/app/`. The `dist/` folder is static.
`node scripts/check-excel.mjs` opens the copies in the installed Excel, results in
[docs/bench.md](docs/bench.md).

## À propos / About

Outil conçu et maintenu par
[Kevin Tomas](https://www.custom-digital-services.com/?utm_source=github&utm_medium=readme&utm_campaign=docteur-csv-local),
freelance Power Platform et IA Microsoft (Custom Digital Services). Version en ligne :
[www.custom-digital-services.com/outils/docteur-csv](https://www.custom-digital-services.com/outils/docteur-csv/?utm_source=github&utm_medium=readme&utm_campaign=docteur-csv-local).

Built and maintained by Kevin Tomas, freelance Power Platform and Microsoft AI consultant (Custom Digital
Services). Try it online:
[www.custom-digital-services.com/en-us/outils/docteur-csv](https://www.custom-digital-services.com/en-us/outils/docteur-csv/?utm_source=github&utm_medium=readme&utm_campaign=docteur-csv-local).

Microsoft, Excel et Power Query sont des marques du groupe Microsoft. Outil indépendant, sans lien avec
Microsoft. / Microsoft, Excel and Power Query are trademarks of the Microsoft group of companies. This
independent tool is unaffiliated with Microsoft.

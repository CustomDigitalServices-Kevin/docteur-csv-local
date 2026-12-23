# Sources des règles externes

Consultées le 23 décembre 2026.

| Règle utilisée                                                                                   | Source                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Guillemets, guillemets doublés, retours à la ligne dans un champ, CRLF entre les enregistrements | [RFC 4180, section 2](https://www.rfc-editor.org/rfc/rfc4180.txt)                                                                                                  |
| Signatures EF BB BF, FE FF et FF FE, décodage strict (`fatal`)                                   | [WHATWG Encoding](https://encoding.spec.whatwg.org/)                                                                                                               |
| Table Windows-1252 (construite par le navigateur, comparée à l'index)                            | [index-windows-1252](https://encoding.spec.whatwg.org/index-windows-1252.txt)                                                                                      |
| Tables CP850 et Mac Roman, octets 128 à 255, écrites dans `src/core/read/tables.ts`              | [CP850.TXT](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/PC/CP850.TXT), [ROMAN.TXT](https://www.unicode.org/Public/MAPPINGS/VENDORS/APPLE/ROMAN.TXT)     |
| Excel ouvre normalement un CSV UTF-8 enregistré avec un BOM                                      | [Opening CSV UTF-8 files correctly in Excel](https://support.microsoft.com/en-us/excel/opening-csv-utf-8-files-correctly-in-excel)                                 |
| Excel retire les zéros de tête et ne garde que 15 chiffres significatifs                         | [Keeping leading zeros and large numbers](https://support.microsoft.com/en-us/office/keeping-leading-zeros-and-large-numbers-1bf7b935-36e1-4985-842f-5dfa51f85fe7) |
| Le format Général passe en notation scientifique à partir de 12 chiffres                         | [Available number formats in Excel](https://support.microsoft.com/en-us/office/available-number-formats-in-excel-0afe8f52-97db-41f1-b972-4b46e9f1e8d2)             |
| 32 767 caractères par cellule, 1 048 576 lignes, 16 384 colonnes                                 | [Excel specifications and limits](https://support.microsoft.com/en-us/excel/excel-specifications-and-limits)                                                       |
| Caractères de tête dangereux, limites de la protection par préfixe                               | [OWASP, CSV Injection](https://community.owasp.org/attacks/CSV_Injection)                                                                                          |

Ces conversions se désactivent dans les options d'Excel (zéros de tête, nombres de 16 chiffres ou plus,
chiffres autour de la lettre E) :
[Advanced options](https://support.microsoft.com/en-gb/office/advanced-options-33244b32-fe79-4579-91a6-48b3be0377c4).
La page parle de conversions « par défaut ». L'interface écrit donc « par défaut ».

La lecture de `+33...` comme un nombre a été mesurée dans Excel, voir [bench.md](bench.md).

## Non prouvé

- `sep=` : aucune page officielle trouvée, seulement des réponses de forum Microsoft Q&A, qui signalent
  aussi un conflit entre cette ligne et le BOM. L'outil lit la ligne `sep=` mais n'en écrit jamais.

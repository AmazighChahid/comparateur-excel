# Jeu d'essai du Comparateur Excel

Classeurs fictifs (projet « ATLAS », montants en k€, personnes inventées), enregistrés par Excel. Générateur : `essais\jeu-essai.ps1` (modèle `jeu-essai.donnees.mjs`, contrôle `jeu-essai.controle.mjs`) ; relancé, il refait le même jeu (aléa à graine fixe).

## Classeurs

| Fichier | Contenu | Sert à éprouver |
|---|---|---|
| `Suivi coûts projet ATLAS - 2026-08.xlsx` | Version d'août ; mêmes tableaux et colonnes qu'en septembre | Troisième point de tendance et d'historique |
| `Suivi coûts projet ATLAS - 2026-09.xlsx` | Version de septembre | Table comparée des démonstrations |
| `Suivi coûts projet ATLAS - 2026-10.xlsx` | Version d'octobre | Table principale des démonstrations |
| `attendu.json` | Écarts voulus 09 → 10 et 08 → 10, par tableau ; bilan du volume | Résultat de référence des essais de comparaison |
| `Volume\Volume A.xlsx`, `Volume\Volume B.xlsx` | `T_Volume`, 5 000 lignes × 25 colonnes, à A1 | Durée de lecture et de comparaison |
| `Complet\Classeur complet.xlsm` | `T_Ventes` (Données), TCD `TCD_Ventes` (TCD), requête Power Query `Synthese_Regions` chargée en `T_Synthese` (Requête), graphique (Graphique), module VBA `Outils` | Ajout des onglets de revue sans casser TCD, requête, graphique ni macro |

Dates de modification des trois suivis posées dans l'ordre des mois : 04/09, 05/10, 04/11/2026 (sélection « le plus récent »).

## Tableaux des suivis

| Tableau (feuille) | Place | Lignes 08 / 09 / 10 | Pivot | Particularités |
|---|---|---|---|---|
| `T_CAT` (CAT) | A4, bandeau lignes 1 à 3 | 44 / 44 / 45 | Code WBS | Lots, sous-lots, lots de travail : plan sur deux niveaux, synthèse au-dessus, sous-lot ATL-1.1 replié ; colonnes Engagé et Dépensé groupées ; volets figés après B4 ; titre fusionné, période, familles fusionnées Budget / Réalisé / Prévision ; SOUS.TOTAL sur les lignes de synthèse, colonnes calculées (reste à engager, écart, marge) ; ligne de total ; MFC barre de données (avancement), feux tricolores (écart), règle de valeur (statut « En retard », « Terminé »), échelle 3 couleurs (CAT) ; lignes de lot en couleur de thème teintée (Accent 1, 60 %), sous-lots en fond direct ; commentaires renvoyés à la ligne |
| `T_Risques` (Risques) ; `TableauRisques` en 08 et 09 | B3, bandeau lignes 1 et 2 | 28 / 31 / 32 | ID risque | Criticité calculée ; échelle de couleurs ; liens sur 4 libellés ; note sur l'impact de R-018 ; Actif Oui / Non |
| `T_Provisions` (Provisions) | A4, bandeau lignes 1 et 2 | 60 | Poste + Mois (composé) | Mois au format `mmm-yy` ; Solde et Taux calculés |
| `T_Chronique` (Chronique) | A3, bandeau lignes 1 et 2 | 24 | Mois | Cumuls en formules ; indice de qualité en % ; délai au format `[h]:mm` ; mois futurs vides |

## Écarts posés entre 09 et 10

| Règle de comparaison | Exemple |
|---|---|
| Nombre | CAT en hausse (ATL-3.1.1 +38, ATL-4.2.1 +25,5), en baisse (ATL-2.1.1 −12,3, ATL-6.1.2 −8) ; arrondi : ATL-1.1.1 +0,004 (même affichage) ; engagé, dépensé, reste à engager de tous les lots en cours |
| Taux | Avancement physique qui progresse ; indice de qualité de sept. 2026 de 96,3 % à 93,3 % |
| Date | Fins prévues qui glissent (ATL-2.2.1 +21 j, ATL-3.2.2 +45 j, ATL-4.2.2 +14 j), une qui avance (ATL-1.2.3 −10 j) ; échéance de R-009 +30 j |
| Durée | Délai moyen de sept. 2026 : 32:45 → 38:45 |
| Catégorie | R-003 et R-010 Ouvert → Clos, R-015 Ouvert → En traitement, R-021 Clos → Ouvert ; statuts de lots En cours → En retard, → Terminé |
| Oui / non | Actif de R-003, R-010, R-021 ; vrais booléens (VRAI / FAUX) dans la colonne Actif du volume |
| Texte court | Pilote du lot de ATL-3.2.1, pilote de R-014 |
| Texte long | Commentaire de ATL-2.2.1 réécrit en partie ; ceux de ATL-3.1.1 et ATL-1.2.3 remplacés |
| Vide, renseigné | Commentaire de ATL-4.1.2 vidé, de ATL-5.2.1 renseigné ; provision de R-006 ; consommés et réalisé d'octobre |
| Erreur | `#DIV/0!` qui apparaît (Pénalités, nov-26 : provision ramenée à 0) ; `#VALUE!` qui disparaît (Garantie, sept-26 : Solde et Taux) |
| Changement de type | Consommé de Garantie, sept-26 : « n.c. » (texte) en 09, nombre en 10 |
| Lien | Libellé de R-008 : cible `…/R-008` → `…/R-008-rev2` |
| Formule | Toutes les colonnes calculées et les SOUS.TOTAL ; résultats enregistrés par Excel |
| Mise en forme seule | Libellé de ATL-6.2.1 en rouge gras en 10 : aucun écart attendu |
| Lignes | T_CAT : ATL-3.2.3, ATL-4.1.3, ATL-5.2.2 ajoutés, ATL-2.2.3, ATL-6.1.3 supprimés ; T_Risques : R-031 à R-034 ajoutés, R-002, R-011, R-019 supprimés |
| Pivot en double | R-017 deux fois dans 09 : la seconde occurrence n'a pas de pendant (supprimée par rang) |
| Pivot vide | Risque sans ID en 10 (rang 28) : ligne non rapprochée |
| Colonnes | `Responsable` → `Pilote du lot`, `Reste à engager` → `Reste à engager (k€)` ; `Marge` en 10 seulement ; `Observations` en 09 seulement |
| Tableau renommé | `TableauRisques` (09) face à `T_Risques` (10) : pas de tableau du même nom |
| Pivot composé | `T_Provisions` : ni Poste ni Mois n'est unique seul |

Entre 08 et 10 : mêmes structures qu'entre 09 et 10, valeurs antérieures (R-029 et R-030 absents en 08, réalisé et consommés jusqu'en août).

## `attendu.json`

| Clé | Contenu |
|---|---|
| `conventions` | Sens (avant = comparée, après = principale), format des valeurs (`Valeur` de `types.ts`, dates en numéro de série), clés, liens, tolérance |
| `comparaisons[]` | `principal`, `compare`, puis par tableau : `pivot`, `colonnes` (renommées, ajoutées, retirées), `lignes` (ajoutées, supprimées, non rapprochées, doublons), `cellules` (clé, occurrence, colonne, type, cas, avant, après) |
| `volume` | `Volume B` (principale) face à `Volume A` : lignes ajoutées et supprimées, nombre de cellules modifiées par cas (sans le détail) |

Les lignes de synthèse de `T_CAT` portent des SOUS.TOTAL : leurs écarts découlent de ceux des lots de travail et figurent dans `cellules`. Résultats de formule comparés à 1e-9 près.

## Piège connu

ExcelJS 4.4 perd le résultat `0` d'une formule (`<v>0</v>` présent dans la feuille, `result` absent à la lecture) : le reste à engager des lots soldés, les taux à 0 % en sont des exemples.

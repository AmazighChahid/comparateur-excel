# Journal des versions

Versions du Comparateur Excel, de la plus récente à la plus ancienne. Ce fichier est aussi celui que montre « À propos du Comparateur Excel », dans le menu Aide.

## 2.0.0 — 22/11/2026

- L’application est reconstruite. L’accueil liste les revues du dossier des classeurs, ouvert par son chemin, choisi ou rouvert depuis les dossiers récents. Des classeurs peuvent aussi être déposés sur la page, et « Essayer avec l’exemple » ouvre une revue de démonstration.
- Le montage tient sur un seul écran. La référence et la version comparée s’affichent l’une sous l’autre, le pivot proposé est surligné dans les extraits avec son taux de lignes retrouvées, et le bilan se recalcule à chaque choix. Les colonnes se rapprochent par leur en-tête, à la main ou s’ignorent.
- Le tableau s’affiche en vue lisible ou en vue fidèle au classeur. Les écarts sont colorés selon leur sens, et des filtres de lignes, un tri et un filtre par colonne selon son type, des segments et une barre d’état facilitent la lecture.
- Chaque écart se justifie depuis sa mini-carte ou le volet des écarts : commentaire, cause, statut, « À suivre » et historique de la cellule à travers les versions. Une jauge suit l’avancement de la revue et des annotations peuvent être posées sur le tableau.
- Une page de synthèse réunit des widgets : indicateurs, graphiques, pont entre deux versions, tendance, principaux écarts, textes et images. La présentation déroule les écarts un par un, selon les écarts, les lignes et l’ordre de lecture choisis.
- La revue s’enregistre dans le classeur principal, dans un onglet « Revue » lisible dans Excel et un onglet masqué, après une copie de repli datée. Ce qui est saisi dans l’onglet « Revue » revient dans l’outil par Actualiser.
- Les exports comprennent une page figée, un classeur des écarts, un compte rendu et une image de la vue. Une palette de commandes, des raccourcis clavier, l’annulation, une visite guidée et un habillage clair ou sombre complètent l’interface.

## 1.5.0 — 04/10/2026

- La revue s’enregistre dans le classeur principal, dans deux onglets ajoutés sans toucher au reste du classeur. Une copie datée et numérotée du classeur est faite avant chaque écriture.

## 1.4.1 — 30/08/2026

- Amélioration des performances de lecture et de comparaison sur les tableaux de plusieurs milliers de lignes.

## 1.4.0 — 19/07/2026

- Un mode présentation déroule les écarts un par un, en plein écran, avec leur commentaire en grand.
- Les écarts et leurs commentaires peuvent être exportés dans un classeur à part.

## 1.3.0 — 07/06/2026

- La vue fidèle affiche le tableau tel qu’Excel le montre : polices, fonds, bordures, formats et mises en forme conditionnelles. Les volets figés et les groupes du classeur sont repris.

## 1.2.1 — 26/04/2026

- Correction de la lecture des tableaux précédés de lignes de titre et des cellules fusionnées.

## 1.2.0 — 29/03/2026

- Plusieurs versions peuvent être comparées à la même référence. L’historique d’une cellule donne sa valeur dans chaque version.
- Un seuil de matérialité, en valeur et en pourcentage, écarte les écarts non significatifs.

## 1.1.0 — 15/02/2026

- Chaque écart peut recevoir un commentaire. Les commentaires sont gardés dans un fichier « .revue.json » à côté du classeur et repris à la réouverture.
- Les écarts justifiés peuvent être exportés en compte rendu au format Markdown.

## 1.0.1 — 11/01/2026

- Correction de la comparaison des dates et des nombres écrits en texte.

## 1.0.0 — 07/12/2025

- Première version du Comparateur Excel. Deux tableaux structurés, pris dans deux classeurs, sont rapprochés ligne à ligne par une colonne clé. Les cellules modifiées et les lignes ajoutées ou supprimées sont colorées.
- L’outil tient dans une page HTML autonome, sans installation ni serveur : les classeurs sont lus dans le navigateur et rien ne quitte le poste.
- La rubrique « À propos » regroupe le numéro de version, les mentions légales et les informations de licence.

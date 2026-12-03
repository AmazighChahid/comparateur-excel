# Comparateur Excel

**[Télécharger l’application pour Windows](https://github.com/AmazighChahid/comparateur-excel/releases/latest/download/comparateur-excel-windows.zip)**

Extraire le ZIP puis ouvrir le lanceur. Aucune compilation nécessaire.

Préparer une revue de projet à partir de classeurs Excel : afficher un tableau structuré, le comparer à ses versions précédentes, justifier chaque écart, puis le présenter.

L'outil tient dans une seule page HTML, sans installation ni serveur. Les classeurs sont lus dans le navigateur et rien ne quitte le poste.

## Fonctions

- **Accueil** : dossier des classeurs ouvert par son chemin, choisi ou rouvert depuis les dossiers récents ; classeurs déposés sur la page ; revues du dossier listées ; « Essayer avec l'exemple ».
- **Montage** sur un seul écran : référence et version comparée l'une sous l'autre, pivot proposé et surligné, correspondance des colonnes, bilan recalculé à chaque choix.
- **Lecture** : vue lisible ou fidèle au classeur (mises en forme, volets figés, plan), écarts colorés selon leur sens, filtres de lignes, tri et filtre par colonne selon son type, segments, barre d'état.
- **Justification** : mini-carte d'un écart (Ctrl tenu ou clic), commentaire, cause, statut, « À suivre », historique de la cellule à travers les versions ; volet des écarts, seuil de matérialité, jauge ; annotations posées sur le tableau.
- **Synthèse et présentation** : page de widgets (indicateurs, graphiques, pont, tendance, principaux écarts, textes, images) ; présentation écart par écart.
- **Mémoire de la revue** : onglet `Revue` lisible et saisissable dans Excel et onglet masqué `Revue_Param`, écrits dans le classeur principal après une copie de repli datée dans `_backup\` ; ce qui est saisi dans Excel revient par Actualiser.
- **Exports** : page figée, classeur des écarts, compte rendu Markdown, image de la vue.
- Palette de commandes (Ctrl+K), raccourcis clavier (?), annulation, visite guidée, préférences, habillage clair ou sombre.

## Utiliser l'outil

Prérequis : Windows, Microsoft Edge ou Google Chrome récent.

1. Construire la page (voir plus bas) et la placer, sous le nom `Comparateur Excel.html`, dans un dossier avec `Lancer Comparateur Excel.vbs`, `installer-raccourci.ps1` et `icone.ico`.
2. Double-cliquer sur `Lancer Comparateur Excel.vbs` : la page s'ouvre dans une fenêtre d'application Edge, avec un profil réservé à l'outil (`%LOCALAPPDATA%\ComparateurExcel\profil`) qui peut lire un dossier par son chemin.
3. Facultatif, l'outil ouvert : `installer-raccourci.ps1` pose un raccourci « Comparateur Excel » sur le Bureau.

La page s'ouvre aussi d'un double-clic dans le navigateur ; le dossier se choisit alors à chaque session, ou les classeurs se déposent sur la page.

« Essayer avec l'exemple » ouvre la revue de `Exemple\Démonstration\`, à côté de la page : y copier le contenu de `essais\jeu-essai\Démonstration\`.

## Construire

Prérequis : Node.js (construit avec la version 26) et Windows PowerShell 5.1. `construire.ps1` cherche Node dans `%LOCALAPPDATA%\Programs\nodejs`, puis dans le `PATH`.

La construction se fait dans un atelier hors du dépôt, `%LOCALAPPDATA%\Temp\<atelier>`, où `source\` est recopié et `node_modules` installé.

```powershell
.\construire.ps1                 # contrôle des types, puis page d'essai dans l'atelier (dist\index.html)
.\construire.ps1 -Essais .       # essais unitaires (vitest) ; -Essais lecture : ceux dont le chemin contient « lecture »
.\construire.ps1 -SansControle   # construction sans contrôle des types
.\construire.ps1 -Banc grille    # page d'essai d'un seul composant (src\grille\banc.tsx)
.\construire.ps1 -Livrer         # contrôle, essais, construction, puis livraison
```

`-Livrer` remplace `Comparateur Excel.html` dans le dossier de livraison et y recopie le lanceur, le script du raccourci et l'icône. Le dossier se définit dans un fichier `construire.local.ps1`, à côté de `construire.ps1`, propre au poste et hors dépôt :

```powershell
$livraison = "C:\Outils\Comparateur Excel"
```

La version de l'outil se tient dans `source\package.json` ; le journal des versions dans `CHANGELOG.md`. La page embarque `LICENSE` et `CHANGELOG.md` (fenêtre « À propos », menu Aide).

## Essais

- **Essais unitaires** : `.\construire.ps1 -Essais .`, sous Node, sur le jeu d'essai `essais\jeu-essai\`. Les essais qui font ouvrir les classeurs par Excel ne tournent qu'avec la variable `COMPARATEUR_EXCEL=1`.
- **Scénarios dans Edge piloté** (`essais\*.mjs`) : `.\essais\tout.ps1` enchaîne les essais unitaires, puis chaque scénario sur la page construite dans son atelier, et rend le tableau des constats.
- **Jeu d'essai** : classeurs fictifs décrits dans `essais\jeu-essai\LISEZ-MOI.md`, fabriqués par `essais\jeu-essai.ps1` (Excel requis).

## Structure

| Chemin | Contenu |
|---|---|
| `source\` | Application React / TypeScript construite par Vite en une page autonome ; contrats dans `source\src\types.ts` |
| `essais\` | Scénarios Edge, outils d'essai, jeu d'essai |
| `construire.ps1` | Construction, essais, livraison |
| `Lancer Comparateur Excel.vbs`, `installer-raccourci.ps1`, `icone.ico` | Lanceur, raccourci et icône |

## Historique

Dépôt transféré depuis GitLab : commits, dates et étiquettes de version d'origine repris.

## Licence

Copyright 2025-2026 ABII (Artificial and Business Intelligence Industry), SAS, SIREN 849 614 557. Auteur : Jonathan Benabdallah.

Distribué sous la licence Apache, version 2.0 : voir [LICENSE](LICENSE) et [NOTICE](NOTICE). Les composants tiers embarqués gardent leur licence (MIT), listée dans `NOTICE` et dans la fenêtre « À propos ».

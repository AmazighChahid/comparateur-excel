// Contrats partagés par les modules : lecture d'un classeur, comparaison, revue, accès aux fichiers. Un module n'importe d'un autre que son index et ce fichier.

/* ───────── Lecture d'un classeur ───────── */

/** Valeur d'une cellule. Dates, heures et durées : nombre de jours d'Excel (série) ; leur nature se lit dans `CelluleLue.nature`. */
export type Valeur = { t: "vide" } | { t: "nombre"; v: number } | { t: "texte"; v: string } | { t: "bool"; v: boolean } | { t: "erreur"; v: string };

/** Nature d'une cellule, tirée de sa valeur et de son format Excel. */
export type Nature = "vide" | "nombre" | "taux" | "date" | "heure" | "duree" | "texte" | "bool" | "erreur";

export interface Bordure { trait: "fin" | "moyen" | "epais" | "pointille" | "tirets" | "double"; couleur: string }

/** Mise en forme effective d'une cellule : style de tableau, puis mise en forme directe. Couleurs en #RRGGBB, thème et teinte résolus ; null = automatique, la couleur suit l'habillage. */
export interface StyleCellule {
  police: string | null; taille: number | null; gras: boolean; italique: boolean; souligne: boolean; barre: boolean; couleur: string | null;
  fond: string | null;
  bordures: { haut: Bordure | null; droite: Bordure | null; bas: Bordure | null; gauche: Bordure | null };
  /** « auto » : nombres à droite, textes à gauche, booléens et erreurs au centre. */
  alignH: "auto" | "gauche" | "centre" | "droite"; alignV: "haut" | "milieu" | "bas"; renvoi: boolean; retrait: number;
}

/** Effet de la mise en forme conditionnelle sur une cellule, déjà évalué ; il s'applique par-dessus `style`. */
export interface RenduMfc {
  fond?: string; couleur?: string; gras?: boolean; italique?: boolean; souligne?: boolean; barre?: boolean;
  /** Barre de données : `part` de la largeur de la cellule, de 0 à 1. */
  barreDonnees?: { part: number; couleur: string; negatif: boolean; degrade: boolean };
  /** Jeu d'icônes d'Excel (« 3Arrows », « 3TrafficLights1 »…) ; `rang` 0 = la plus basse, sur `sur` icônes. */
  icone?: { jeu: string; rang: number; sur: number };
  /** « Icône seule » ou « barre seule » : la valeur n'est pas affichée. */
  valeurMasquee?: boolean;
}

export interface CelluleLue {
  valeur: Valeur; nature: Nature;
  /** Texte tel qu'Excel l'affiche : format appliqué, en français. */
  texte: string;
  /** Code de format d'Excel : « General », « #,##0.00 € », « dd/mm/yyyy ». */
  format: string;
  formule: string | null; lien: string | null; note: string | null;
  style: StyleCellule; mfc: RenduMfc | null;
}

/** Colonne d'un tableau, avec sa cellule d'en-tête et sa cellule de total. Largeur en pixels. */
export interface ColonneLue { nom: string; lettre: string; largeur: number; masquee: boolean; niveau: number; entete: CelluleLue; total: CelluleLue | null }

/** Ligne de données d'un tableau. `numero` : ligne de la feuille ; `niveau` : niveau de plan (0 = hors groupe). Un groupe dont les lignes sont masquées s'ouvre replié. */
export interface LigneLue { numero: number; hauteur: number; masquee: boolean; niveau: number; cellules: CelluleLue[] }

/** Cellule du bandeau de titres : `etendue` colonnes et `lignes` lignes couvertes par sa fusion (1 = cellule simple). */
export type CelluleBandeau = CelluleLue & { etendue: number; lignes: number };

/** Ligne de titres au-dessus du tableau, bornée aux colonnes du tableau : une case par colonne, null quand une fusion voisine la couvre. */
export interface LigneBandeau { hauteur: number; cellules: (CelluleBandeau | null)[] }

export interface TableauLu {
  classeur: string; nom: string; feuille: string;
  /** Plage du tableau dans la feuille, en-tête comprise : « B4:K38 ». */
  plage: string;
  colonnes: ColonneLue[];
  /** Lignes de données, sans l'en-tête ni la ligne de total. */
  lignes: LigneLue[];
  bandeau: LigneBandeau[];
  hauteurEntete: number; hauteurTotal: number | null;
  /** Fonds des lignes à bandes du style de tableau, hors de `style` des cellules : Excel compte les bandes sur les lignes visibles, la grille les repose donc à l'affichage (1re ligne visible = `impaire`), sous les cellules sans fond propre. null = pas de bandes. */
  bandes: { impaire: string | null; paire: string | null } | null;
  /** Nombre de colonnes du tableau figées à gauche par le volet d'Excel. */
  colonnesFigees: number;
  /** Position des lignes et colonnes de synthèse des groupes : sous le détail et à droite, comme Excel par défaut. */
  syntheseDessous: boolean; syntheseDroite: boolean;
  /** Écarts de rendu connus avec Excel, affichés à l'utilisateur. */
  avertissements: string[];
}

/** Tableau structuré d'un classeur, pour le navigateur. */
export interface ResumeTableau { nom: string; feuille: string; plage: string; lignes: number; colonnes: string[] }

/** Classeur ouvert. `interne` appartient au module lecture. */
export interface ClasseurOuvert { nom: string; octets: Uint8Array; tableaux: ResumeTableau[]; interne: unknown }

/* ───────── Comparaison ───────── */

export type TypeDonnee = "nombre" | "taux" | "date" | "duree" | "texte" | "texteLong" | "categorie" | "booleen" | "identifiant";

/** Sens favorable d'une colonne. Pour une date, hausse = plus tard, baisse = plus tôt. */
export type Sens = "hausseFavorable" | "baisseFavorable" | "neutre";

export interface ReglageColonne {
  type: TypeDonnee;
  /** Afficher l'écart relatif, en %. */
  relatif: boolean;
  /** Matérialité : écart absolu minimal (valeur, points d'un taux, jours d'une date) et écart relatif minimal (0,05 = 5 %) ; null = sans seuil. Un écart est significatif s'il atteint l'un des seuils posés. */
  seuilValeur: number | null; seuilRelatif: number | null;
  /** Écart d'arrondi ignoré : en deçà, les deux valeurs sont égales. */
  tolerance: number;
  sens: Sens;
  /** Dates : unité du glissement, jours ouvrés (lundi à vendredi) ou calendaires. */
  unite: "jour" | "semaine" | "mois"; ouvres: boolean;
  /** Textes : la casse et les espaces de bord comptent. */
  casse: boolean;
  /** Une cellule vide vaut zéro. */
  videZero: boolean;
  /** Catégories, de la moins avancée à la plus avancée ; vide = sans ordre. */
  ordre: string[];
}

/** Colonne de la principale et son pendant dans la comparée ; `confiance` dit comment le lien a été trouvé. */
export interface LienColonne { principale: string; comparee: string | null; ignoree: boolean; confiance: "exacte" | "proche" | "manuelle" | "aucune" }

/** `orphelines` : colonnes de la comparée sans pendant dans la principale. */
export interface Correspondance { liens: LienColonne[]; orphelines: string[] }

/** Pivot possible : parts de valeurs uniques dans chaque table (valeurs distinctes / cellules non vides) et part des clés de la principale retrouvées dans la comparée, de 0 à 1. */
export interface CandidatPivot { colonnes: string[]; unicitePrincipale: number; uniciteComparee: number; recouvrement: number }

export type EtatLigne = "commune" | "ajoutee" | "supprimee" | "nonRapprochee";
export type CasEcart = "modifie" | "renseigne" | "vide" | "erreurApparue" | "erreurDisparue" | "typeChange" | "lienModifie";
export type Tendance = "hausse" | "baisse" | "egal" | "change";
export type Lecture = "favorable" | "defavorable" | "neutre";
export interface SegmentDiff { texte: string; sorte: "commun" | "ajout" | "retrait" }

export interface Ecart {
  /** Ancre du commentaire : clé de pivot de la ligne et colonne de la principale. */
  cle: string; colonne: string;
  /** Rang de la ligne dans `ResultatComparaison.lignes`. */
  rang: number;
  type: TypeDonnee; cas: CasEcart;
  /** Principale − comparée : valeur d'un nombre, points d'un taux (0,07 = 7 pts), jours d'une date ou d'une durée ; null pour un texte. */
  delta: number | null;
  /** delta / |comparée| ; null si la comparée est nulle ou si le type ne s'y prête pas. */
  relatif: number | null;
  tendance: Tendance; lecture: Lecture;
  /** Au-dessus du seuil de matérialité de la colonne ; toujours vrai sans seuil. */
  significatif: boolean;
  /** Textes affichés des deux cellules : comparée, puis principale. */
  avant: string; apres: string;
  /** Écart lisible : « +12 400 € », « +7 pts », « +12 j », « Ouvert → Clos », « Renseigné ». */
  libelle: string;
  /** « +8,3 % » ; null si sans objet. */
  libelleRelatif: string | null;
  /** Textes longs : passages communs, ajoutés et retirés. */
  diff: SegmentDiff[] | null;
}

/** Ligne de l'affichage : celles de la principale dans leur ordre, les supprimées replacées après la ligne qui les précédait dans la comparée. */
export interface LigneComparee {
  /** Clé de pivot ; « ¦ » sépare les colonnes d'un pivot composé, « #2 » marque un doublon (un « # » du texte est doublé), « ∅3 » un pivot vide à la 3e ligne de la principale, « ∅c3 » de la comparée. */
  cle: string;
  /** `nonRapprochee` : pivot vide, dans la principale (`comparee` null) ou dans la comparée (`principale` null). */
  etat: EtatLigne;
  /** Rangs dans `TableauLu.lignes` de la principale et de la comparée ; null si la ligne y est absente. */
  principale: number | null; comparee: number | null;
  /** Cellules de la comparée, rangées selon les colonnes de la principale ; null = colonne sans pendant ou ligne absente. */
  avant: (CelluleLue | null)[];
  /** Écart de chaque colonne de la principale ; null = cellules égales, colonne ignorée ou ligne non commune. */
  ecarts: (Ecart | null)[];
}

/** Total d'une colonne numérique dans les deux tables, lignes communes ou non. `origine` : ligne de total d'Excel quand les deux tables en portent une, sinon somme des lignes sommables (les lignes de détail d'un tableau hiérarchique, toutes les lignes sinon). */
export interface EcartTotal { origine: "ligneTotal" | "somme"; colonne: string; principale: number; comparee: number; delta: number; relatif: number | null; tendance: Tendance; lecture: Lecture; libelle: string; libelleRelatif: string | null }

export interface Avertissement { sorte: "pivotDouble" | "pivotVide" | "typeChange" | "colonneSansPendant"; message: string; cle: string | null; colonne: string | null }

export interface ResultatComparaison {
  lignes: LigneComparee[];
  /** Tous les écarts de cellule, ligne après ligne puis colonne après colonne. */
  ecarts: Ecart[];
  /** Par colonne numérique de la principale. */
  totaux: Record<string, EcartTotal>;
  avertissements: Avertissement[];
  bilan: { communes: number; ajoutees: number; supprimees: number; lignesModifiees: number; ecarts: number; significatifs: number };
}

/* ───────── Revue ───────── */

export type Cause = "perimetre" | "prix" | "planning" | "risque" | "correction" | "autre";
/** Justification d'un écart : justifié par un commentaire au texte non vide, ou par le clic « Accepter » (`Commentaire.accepte`). « À suivre » est un drapeau à part (`Commentaire.suivi`). */
export type Statut = "aJustifier" | "justifie";

/** Règle de sélection d'un classeur dans le dossier : celui de rang `rang` (0 = le plus récent) parmi ceux dont le nom contient `contient`. */
export interface RegleSelection { contient: string; rang: number }

/** Version : un classeur du dossier et son libellé (« Octobre », « V3 »). */
export interface VersionRef { id: string; classeur: string; libelle: string; regle: RegleSelection | null }

export interface Commentaire {
  id: string;
  /** Identifiant de la `Comparaison`. */
  comparaison: string;
  /** Ancre : clé de pivot et colonne de la principale ; colonne null = commentaire de ligne (ajoutée, supprimée). */
  cle: string; colonne: string | null;
  /** Identifiant de la version principale à la saisie : le commentaire est courant s'il vaut `Revue.principal.id`, antérieur sinon. */
  periode: string;
  /** Identifiant de la version comparée dont l'écart est commenté ; null = cellule sans écart. */
  version: string | null;
  /** Libellés des versions à la saisie : ils situent le commentaire dans l'historique une fois les versions passées. */
  libellePrincipal: string; libelleVersion: string | null;
  /** Valeurs affichées à la saisie : comparée, principale, écart. */
  avant: string | null; apres: string | null; ecart: string | null;
  texte: string; cause: Cause | null; statut: Statut; auteur: string;
  /** À suivre : drapeau indépendant de la justification (important, à surveiller). */
  suivi: boolean;
  /** La justification vient du clic « Accepter » (écart accepté dans l'état), non d'un texte. */
  accepte: boolean;
  /** Date de saisie, ISO 8601. */
  date: string;
}

/** Réglages de vue d'une comparaison. `groupes` null = état du classeur ; sinon numéros de feuille des premières lignes des groupes repliés et noms des premières colonnes des groupes repliés. */
export interface Affichage {
  zoom: number; ecartsSeuls: boolean; supprimeesMasquees: boolean; fidele: boolean; groupes: { lignes: number[]; colonnes: string[] } | null;
  /** Vue de tableur gardée avec la revue ; absents dans une revue enregistrée avant leur ajout. Filtres : textes affichés retenus, par colonne. `figees` : colonnes figées à gauche en plus du volet d'Excel. */
  tri?: { colonne: string; sens: "croissant" | "decroissant" } | null; filtres?: Record<string, string[]>; masquees?: string[]; figees?: string[];
  /** Filtres de lignes combinés (vide ou absent : toutes les lignes) et couleurs des écarts affichées (absent : oui) ; absents dans une revue enregistrée avant leur ajout. */
  filtresLignes?: ("modifiees" | "ajoutees" | "supprimees" | "nonRapprochees")[]; couleursEcarts?: boolean;
  /** Colonnes de la principale dont la valeur s'affiche sous chaque élément du volet (choisies par l'utilisateur) ; absent : aucune. */
  colonnesVolet?: string[];
  /** Alignement choisi par l'utilisateur pour une colonne dans la vue lisible ; absent : selon le contenu. */
  alignements?: Record<string, "gauche" | "centre" | "droite">;
  /** Filtre par condition d'une colonne, recalculé à chaque lecture ; une colonne porte une règle ou des textes retenus (`filtres`), jamais les deux. Absent dans une revue d'avant leur ajout. */
  regles?: Record<string, RegleFiltre>;
  /** Segments du bandeau au-dessus du tableau, dans leur ordre ; `segmentsReplies` : bandeau replié sur une ligne. Absents : aucun segment, bandeau ouvert. */
  segments?: SegmentColonne[]; segmentsReplies?: boolean;
}

export type UnitePeriode = "jour" | "semaine" | "mois" | "trimestre" | "annee";
/** Condition d'un filtre de colonne. Dates ISO « AAAA-MM-JJ » ; une période se lit autour de la date du jour, semaine du lundi au dimanche ; « avant » et « après » excluent la date, « entre » inclut ses bornes. */
export type RegleFiltre =
  | { op: "periode"; unite: UnitePeriode; decalage: -1 | 0 | 1 }
  | { op: "avant" | "apres"; date: string }
  | { op: "entreDates"; de: string; a: string }
  | { op: "egal" | "superieur" | "inferieur"; valeur: number }
  | { op: "entre"; de: number; a: number }
  | { op: "premiers" | "derniers"; n: number }
  | { op: "auDessus" | "auDessous" }
  | { op: "contient" | "sansContenir" | "commence" | "termine"; texte: string };

/** Segment d'une colonne ; `niveau` : regroupement des dates (absent : mois), sans effet sur une autre colonne. */
export interface SegmentColonne { colonne: string; niveau?: "annee" | "trimestre" | "mois" }

/** Forme, flèche ou zone de texte posée sur le tableau : ancrée au coin haut gauche d'une cellule, décalée de (dx, dy) pixels. */
export interface Annotation { id: string; sorte: "texte" | "rectangle" | "ellipse" | "fleche"; cle: string; colonne: string; dx: number; dy: number; largeur: number; hauteur: number; texte: string; couleur: string }

/** Comparaison d'un tableau du classeur principal avec son pendant dans chaque version comparée. */
export interface Comparaison {
  id: string;
  /** Tableau du classeur principal. */
  tableau: string;
  /** Colonnes de la principale qui forment le pivot : une, ou deux pour un pivot composé. */
  pivot: string[];
  /** Par identifiant de version comparée : tableau retenu dans son classeur et correspondance des colonnes. */
  parVersion: Record<string, { tableau: string; correspondance: Correspondance }>;
  /** Par colonne de la principale. */
  reglages: Record<string, ReglageColonne>;
  affichage: Affichage;
  annotations: Annotation[];
}

export type SorteWidget = "indicateur" | "barres" | "pont" | "tendance" | "principaux" | "jauge" | "tableau" | "texte" | "image" | "forme";

/** Widget d'une page de synthèse : position et taille en pixels du canevas ; l'ordre dans la page fait l'empilement. */
export interface Widget { id: string; sorte: SorteWidget; x: number; y: number; largeur: number; hauteur: number; reglages: Record<string, string | number | boolean | null> }
export interface PageSynthese { id: string; nom: string; widgets: Widget[] }

/** Revue : tout ce que l'outil garde. Elle porte sur un classeur principal ; ses comparaisons sont des tableaux de ce classeur. */
export interface Revue {
  format: 1;
  titre: string; auteur: string;
  /** Date du dernier enregistrement, ISO 8601 ; null = jamais enregistrée. */
  enregistree: string | null;
  principal: VersionRef;
  /** Versions comparées, la plus proche de la principale d'abord. */
  versions: VersionRef[];
  comparaisons: Comparaison[];
  commentaires: Commentaire[];
  pages: PageSynthese[];
}

/** Résultats par identifiant de comparaison, puis par identifiant de version comparée. */
export type Resultats = Record<string, Record<string, ResultatComparaison>>;

/** Ligne du tableau `T_Revue` de l'onglet `Revue`, et des exports : un écart ou un commentaire, lisible sans l'outil. */
export interface LigneRevue {
  tableau: string; pivot: string; colonne: string;
  /** Libellés de la version principale et de la version comparée. */
  principal: string; version: string;
  /** Codes de la nature et du statut, pour les traitements : un libellé ne se compare pas. `etat` null = ligne sans statut (commentaire antérieur). */
  sorte: "ecart" | "ajoutee" | "supprimee" | "commentaire" | "anterieur"; etat: Statut | null;
  /** « Écart », « Ligne ajoutée », « Ligne supprimée », « Commentaire », « Commentaire antérieur ». */
  nature: string;
  /** Valeurs affichées : comparée, principale. */
  avant: string; apres: string;
  ecart: string; delta: number | null; relatif: number | null;
  lecture: string; significatif: boolean;
  /** `statut` : « À justifier », « Justifié », « Justifié (accepté) » quand la justification vient du clic. */
  cause: string; statut: string; commentaire: string; auteur: string;
  /** Drapeau « à suivre » du commentaire. */
  suivi: boolean;
  /** Date du commentaire, ISO 8601 ; vide sans commentaire. */
  date: string;
  /** Ancre de la ligne, colonne technique « Réf. » de `T_Revue` : retrouve la ligne quand l'onglet est repris d'Excel, même trié ou filtré. */
  ref: string;
}

/* ───────── Accès aux fichiers ───────── */

/** Fichier d'un dossier ; `modifie` en millisecondes depuis 1970. */
export interface EntreeDossier { nom: string; taille: number; modifie: number }

/** Dossier des classeurs, quel que soit le moyen d'accès : chemin (option d'Edge), dossier choisi, fichiers déposés. */
export interface Dossier {
  /** Chemin ou nom du dossier, affiché. */
  libelle: string;
  mode: "chemin" | "choix" | "fichiers";
  /** Classeurs .xlsx et .xlsm et fichiers .revue.json, les plus récents d'abord ; fichiers temporaires « ~$ » écartés. */
  lister(): Promise<EntreeDossier[]>;
  lire(nom: string): Promise<Uint8Array>;
  /** Écrit un fichier après avoir copié celui qu'il remplace dans `_backup\` ; null = pas de droit d'écriture. */
  ecrire: ((nom: string, octets: Uint8Array) => Promise<void>) | null;
}

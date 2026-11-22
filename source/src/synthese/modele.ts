// Widgets de la synthèse : page 16:9, grille, réglages de chaque sorte (clés de `Widget.reglages`), tailles et libellés.
import type { NomIcone } from "../ui";
import type { SorteWidget, Widget } from "../types";

/** Page de synthèse : 1 280 × 720 px, une diapositive 16:9. */
export const PAGE = { largeur: 1280, hauteur: 720 } as const;
/** Pas de la grille d'aimantation, en px de la page. */
export const GRILLE = 8;

export type Plat = Widget["reglages"];

/** « colonne » : format Excel de la colonne ; « abrege » : 12,4 k. */
export type FormatNombre = "colonne" | "abrege";
/** Couleurs du thème offertes aux textes et aux formes. */
export type Couleur = "encre" | "encre-2" | "accent" | "marque" | "favorable" | "defavorable" | "neutre" | "info";

/** Source d'un widget de données : tableau (identifiant de la comparaison), version comparée (identifiant), colonne de la principale ; `titre` vide = titre déduit. Totaux : ceux de la comparaison (`ResultatComparaison.totaux`) ; sommes et regroupements : sur les lignes sommables (`lignesSommables`). */
export type Source = { titre: string; comparaison: string; version: string; colonne: string; format: FormatNombre };
/** Total de la colonne, écart et écart relatif face à la version, tendance, courbe miniature sur les versions. */
export type ReglagesIndicateur = Source;
/** Colonne additionnée par `regroupement` (colonne de catégorie) : principale contre comparée, ou écarts ; `nombre` catégories au plus, le reste en « Autres ». */
export type ReglagesBarres = Source & { regroupement: string; mode: "comparaison" | "ecarts"; horizontal: boolean; nombre: number };
/** Pont du total comparé au total principal : `nombre` contributions au plus, par ligne (`regroupement` vide) ou par catégorie ; échelle de zéro, resserrée, ou au choix de l'outil. */
export type ReglagesPont = Source & { regroupement: string; nombre: number; echelle: "auto" | "zero" | "resserree" };
/** Total de la colonne (`cle` vide) ou valeur d'une ligne (clé de pivot) sur toutes les versions ; `aire` sous la courbe. */
export type ReglagesTendance = Source & { cle: string; aire: boolean };
/** Les `nombre` plus grands écarts d'une colonne (`colonne` vide = tout le tableau), significatifs seulement ou non. */
export type ReglagesPrincipaux = Source & { nombre: number; significatifs: boolean };
/** Écarts justifiés sur écarts significatifs, d'un tableau (`comparaison`) ou de toute la revue (`comparaison` vide). */
export type ReglagesJauge = Source;
/** Extrait : colonnes choisies (liste JSON de noms, vide = les premières), lignes en écart ou toutes, `nombre` lignes au plus. */
export type ReglagesTableau = Source & { colonnes: string; filtre: "ecarts" | "toutes"; nombre: number };
export type ReglagesTexte = { texte: string; taille: number; graisse: "normale" | "forte"; alignement: "gauche" | "centre" | "droite"; couleur: Couleur };
export type ReglagesForme = { forme: "rectangle" | "ellipse" | "trait" | "fleche"; couleur: Couleur; epaisseur: number; remplie: boolean };
/** Image gardée dans la revue en adresse `data:` (1 600 px de large, 400 Ko au plus) ; `description` : texte de remplacement. */
export type ReglagesImage = { donnees: string; description: string; ajustement: "contenir" | "couvrir" };

export interface ReglagesParSorte {
  indicateur: ReglagesIndicateur; barres: ReglagesBarres; pont: ReglagesPont; tendance: ReglagesTendance; principaux: ReglagesPrincipaux;
  jauge: ReglagesJauge; tableau: ReglagesTableau; texte: ReglagesTexte; forme: ReglagesForme; image: ReglagesImage;
}

const source: Source = { titre: "", comparaison: "", version: "", colonne: "", format: "colonne" };

export const DEFAUTS: ReglagesParSorte = {
  indicateur: source,
  barres: { ...source, regroupement: "", mode: "comparaison", horizontal: false, nombre: 8 },
  pont: { ...source, regroupement: "", nombre: 6, echelle: "auto" },
  tendance: { ...source, cle: "", aire: true },
  principaux: { ...source, nombre: 5, significatifs: true },
  jauge: source,
  tableau: { ...source, colonnes: "", filtre: "ecarts", nombre: 8 },
  texte: { texte: "Titre", taille: 28, graisse: "forte", alignement: "gauche", couleur: "encre" },
  forme: { forme: "rectangle", couleur: "accent", epaisseur: 2, remplie: true },
  image: { donnees: "", description: "", ajustement: "contenir" },
};

/** Valeurs permises des réglages à choix, par clé : une valeur hors liste reprend le défaut. */
const CHOIX: Record<string, readonly string[]> = {
  format: ["colonne", "abrege"], mode: ["comparaison", "ecarts"], echelle: ["auto", "zero", "resserree"], filtre: ["ecarts", "toutes"],
  graisse: ["normale", "forte"], alignement: ["gauche", "centre", "droite"], forme: ["rectangle", "ellipse", "trait", "fleche"], ajustement: ["contenir", "couvrir"],
  couleur: ["encre", "encre-2", "accent", "marque", "favorable", "defavorable", "neutre", "info"],
};

const accepte = <V,>(modele: V, cle: string, valeur: unknown): valeur is V => typeof valeur === typeof modele && (typeof valeur !== "string" || !CHOIX[cle] || CHOIX[cle].includes(valeur));

/** Réglages d'une sorte lus dans `Widget.reglages` : chaque clé absente ou d'un type inattendu reprend son défaut. */
export function reglagesDe<S extends SorteWidget>(sorte: S, plat: Plat): ReglagesParSorte[S] {
  const defauts = DEFAUTS[sorte];
  const lus = { ...defauts };
  for (const cle in defauts) {
    const valeur = plat[cle];
    if (accepte(defauts[cle], cle, valeur)) lus[cle] = valeur;
  }
  return lus;
}

export interface Fiche { libelle: string; icone: NomIcone; detail: string; largeur: number; hauteur: number; min: [number, number]; donnees: boolean }

/** Ce que la palette montre de chaque sorte, sa taille à la création et sa taille minimale. */
export const FICHES: Record<SorteWidget, Fiche> = {
  indicateur: { libelle: "Indicateur", icone: "indicateur", detail: "Total, écart et tendance d'une colonne", largeur: 256, hauteur: 160, min: [160, 96], donnees: true },
  barres: { libelle: "Barres", icone: "graphiqueBarres", detail: "Une colonne par catégorie, face à la version", largeur: 480, hauteur: 296, min: [240, 160], donnees: true },
  pont: { libelle: "Pont", icone: "pont", detail: "D'un total à l'autre, contribution par contribution", largeur: 520, hauteur: 296, min: [280, 160], donnees: true },
  tendance: { libelle: "Tendance", icone: "courbe", detail: "Un total ou une ligne sur toutes les versions", largeur: 416, hauteur: 256, min: [240, 144], donnees: true },
  principaux: { libelle: "Principaux écarts", icone: "classement", detail: "Les plus grands écarts, un clic mène à la cellule", largeur: 416, hauteur: 312, min: [256, 160], donnees: true },
  jauge: { libelle: "Jauge", icone: "coche", detail: "Écarts justifiés sur écarts significatifs", largeur: 272, hauteur: 224, min: [176, 144], donnees: true },
  tableau: { libelle: "Extrait", icone: "tableau", detail: "Lignes et colonnes choisies, écarts marqués", largeur: 560, hauteur: 296, min: [240, 128], donnees: true },
  texte: { libelle: "Texte", icone: "zoneTexte", detail: "Titre ou paragraphe, modifié sur place", largeur: 416, hauteur: 56, min: [48, 24], donnees: false },
  forme: { libelle: "Forme", icone: "rectangle", detail: "Rectangle, ellipse, trait, flèche", largeur: 192, hauteur: 120, min: [16, 16], donnees: false },
  image: { libelle: "Image", icone: "image", detail: "Image déposée ou collée", largeur: 320, hauteur: 200, min: [48, 48], donnees: false },
};

export const SORTES = Object.keys(FICHES).filter((s): s is SorteWidget => s in FICHES);

/** Taille minimale d'un widget (largeur, hauteur) : celle de sa fiche ; un trait ou une flèche descend jusqu'à son épaisseur. */
export function tailleMin(sorte: SorteWidget, plat: Plat): [number, number] {
  if (sorte !== "forme") return FICHES[sorte].min;
  const f = reglagesDe("forme", plat);
  return f.forme === "trait" || f.forme === "fleche" ? [Math.max(1, f.epaisseur), Math.max(1, f.epaisseur)] : FICHES.forme.min;
}

/** Un widget de données sans tableau, sans colonne ou sans regroupement ne montre rien : à sa pose, ses réglages s'ouvrent d'eux-mêmes. */
export function aBesoinDeSource(w: Widget): boolean {
  if (!FICHES[w.sorte].donnees) return false;
  const r = reglagesDe("barres", w.reglages);
  if (!r.comparaison && w.sorte !== "jauge") return true;
  if (!r.colonne && (w.sorte === "indicateur" || w.sorte === "barres" || w.sorte === "pont" || w.sorte === "tendance")) return true;
  return w.sorte === "barres" && !r.regroupement;
}

/** Arrondi à la grille. */
export const surGrille = (n: number) => Math.round(n / GRILLE) * GRILLE;

/** Rectangle borné à la page : il y tient en entier. */
export function borner(r: { x: number; y: number; largeur: number; hauteur: number }) {
  const largeur = Math.min(r.largeur, PAGE.largeur), hauteur = Math.min(r.hauteur, PAGE.hauteur);
  return { x: Math.min(Math.max(0, r.x), PAGE.largeur - largeur), y: Math.min(Math.max(0, r.y), PAGE.hauteur - hauteur), largeur, hauteur };
}

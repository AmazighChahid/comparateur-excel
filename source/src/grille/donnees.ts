// Données de la grille de revue, sans React : lignes affichées d'une comparaison, commentaires montrés, historique d'une cellule sur les versions.
import type { AncreCommentaire, ComparaisonChargee } from "../etat";
import type { Affichage, CelluleLue, Commentaire, Ecart, EtatLigne, Lecture, LigneComparee, ResultatComparaison, Revue } from "../types";
import type { LigneAffichee } from "./tableau";
// Modules purs importés directement : l'index de tableau\ charge les composants et leurs feuilles de style.
import { filtrer } from "./tableau/modele";
import { testeur, type Testeur } from "./tableau/regles";

export type VersionChargee = ComparaisonChargee["versions"][number];

/** Clé d'une ancre de commentaire : cellule, ou ligne (colonne null). */
export const cleAncre = (cle: string, colonne: string | null) => `${cle}\u0001${colonne ?? ""}`;

/** États d'une ligne, en toutes lettres. */
export const ETATS_LIGNE: Record<EtatLigne, string> = { ajoutee: "Ligne ajoutée", supprimee: "Ligne supprimée", nonRapprochee: "Ligne non rapprochée (pivot vide)", commune: "Ligne commune" };

/** Ancre commentée montrée face à une version : justifiée, acceptée (justifiée par le clic) et à suivre, lus sur son commentaire courant (saisi sous le principal actuel pour cette version). */
export interface EtatAncre { justifiee: boolean; acceptee: boolean; suivie: boolean }

/** Ancres commentées de la comparaison montrées face à la version, par `cleAncre`. */
export function ancresCommentees(revue: Revue | null, comparaison: string, version: string): Map<string, EtatAncre> {
  const ancres = new Map<string, EtatAncre>();
  for (const c of revue?.commentaires ?? []) {
    if (!revue || c.comparaison !== comparaison || !visible(c, revue.principal.id, version)) continue;
    const k = cleAncre(c.cle, c.colonne), courant = c.periode === revue.principal.id && c.version === (c.colonne === null || c.version !== null ? version : null);
    const avant = ancres.get(k) ?? { justifiee: false, acceptee: false, suivie: false };
    ancres.set(k, courant ? { justifiee: avant.justifiee || c.statut === "justifie", acceptee: avant.acceptee || c.accepte, suivie: avant.suivie || c.suivi } : avant);
  }
  return ancres;
}

/** Ancre du commentaire d'une cellule (`colonne`) ou d'une ligne (null) face à une version : valeurs et écart tels qu'affichés, version null pour une cellule sans écart (hors ligne propre à la comparée). */
export function ancreDe(chargee: ComparaisonChargee, version: string, ligne: LigneComparee | undefined, cle: string, colonne: string | null): AncreCommentaire {
  const j = colonne === null ? -1 : chargee.principale.colonnes.findIndex((c) => c.nom === colonne);
  const e = j >= 0 ? ligne?.ecarts[j] ?? null : null;
  const principale = ligne && ligne.principale !== null && j >= 0 ? chargee.principale.lignes[ligne.principale].cellules[j] : null;
  const avecVersion = j < 0 || !!e || cle.startsWith(PIVOT_VIDE_COMPAREE);
  return { comparaison: chargee.comparaison.id, cle, colonne, version: avecVersion ? version : null, avant: e?.avant ?? (j >= 0 ? ligne?.avant[j]?.texte ?? null : null), apres: e?.apres ?? principale?.texte ?? null, ecart: e?.libelle ?? (j < 0 && ligne ? ETATS_LIGNE[ligne.etat] : null) };
}

/** Désignation d'une ligne : texte de la première colonne de texte hors pivot du tableau, où qu'elle soit ; à défaut, premier texte renseigné hors pivot de la ligne ; null sans texte. */
export function designationDe(chargee: ComparaisonChargee, ligne: LigneComparee): string | null {
  const { principale, comparaison } = chargee;
  const cellules = ligne.principale !== null ? principale.lignes[ligne.principale].cellules : ligne.avant;
  const pivot = comparaison.pivot.map((nom) => principale.colonnes.findIndex((c) => c.nom === nom));
  const libre = (j: number) => !pivot.includes(j);
  // Colonne de texte : celle dont la plupart des cellules renseignées de la principale sont du texte.
  const colonne = principale.colonnes.findIndex((_, j) => libre(j) && estColonneTexte(principale.lignes.map((l) => l.cellules[j] ?? null)));
  const texte = colonne >= 0 ? cellules[colonne]?.texte.trim() : "";
  return texte || (cellules.find((c, j) => c && libre(j) && c.nature === "texte" && c.texte.trim())?.texte.trim() ?? null);
}

/** Colonne de texte : plus de la moitié de ses cellules renseignées sont du texte. */
function estColonneTexte(cellules: (CelluleLue | null)[]): boolean {
  const pleines = cellules.filter((c) => c && c.texte.trim());
  return pleines.length > 0 && pleines.filter((c) => c?.nature === "texte").length * 2 > pleines.length;
}

const TONS: Record<LigneComparee["etat"], LigneAffichee["ton"]> = { commune: "normale", ajoutee: "ajoutee", supprimee: "supprimee", nonRapprochee: "nonRapprochee" };

export type FiltreLignes = NonNullable<Affichage["filtresLignes"]>[number];

/** Filtres de lignes en vigueur : ceux de l'affichage ; une revue d'avant leur ajout avec « Écarts seulement » vaut « Modifiées ». */
export const filtresDe = (a: Affichage): FiltreLignes[] => a.filtresLignes ?? (a.ecartsSeuls ? ["modifiees"] : []);

/** Une ligne du résultat répond-elle à ce filtre ? « Modifiées » : ligne commune portant au moins un écart de cellule. */
const repond: Record<FiltreLignes, (l: LigneComparee) => boolean> = { modifiees: (l) => l.etat === "commune" && l.ecarts.some((e) => e !== null), ajoutees: (l) => l.etat === "ajoutee", supprimees: (l) => l.etat === "supprimee", nonRapprochees: (l) => l.etat === "nonRapprochee" };

/** Lignes de chaque filtre, pour les compteurs de « Affichage ». */
export const comptesFiltres = (resultat: ResultatComparaison): Record<FiltreLignes, number> => ({ modifiees: resultat.lignes.filter(repond.modifiees).length, ajoutees: resultat.lignes.filter(repond.ajoutees).length, supprimees: resultat.lignes.filter(repond.supprimees).length, nonRapprochees: resultat.lignes.filter(repond.nonRapprochees).length });

/** Cellules en écart par lecture, pour la légende-filtre. */
export const comptesLectures = (resultat: ResultatComparaison): Record<Lecture, number> => {
  const comptes: Record<Lecture, number> = { favorable: 0, defavorable: 0, neutre: 0 };
  for (const l of resultat.lignes) for (const e of l.ecarts) if (e) comptes[e.lecture]++;
  return comptes;
};

/** Lignes de la grille : celles du résultat, la principale dans son ordre, les supprimées à leur place, lues dans la comparée. Filtres combinés (aucun : toutes) et lecture d'écart retenue (null : toutes) ; les lignes de synthèse parentes d'une ligne retenue restent, pour le contexte. */
export function lignesAffichees(chargee: ComparaisonChargee, version: VersionChargee, filtres: readonly FiltreLignes[], lecture: Lecture | null): LigneAffichee[] {
  const { principale } = chargee;
  const toutes = version.resultat.lignes.map((l): [LigneComparee, LigneAffichee] => {
    if (l.principale !== null) {
      const p = principale.lignes[l.principale];
      return [l, { cle: l.cle, numero: p.numero, hauteur: p.hauteur, niveau: p.niveau, masquee: p.masquee, ton: TONS[l.etat], cellules: p.cellules }];
    }
    // Ligne venue de la comparée : son niveau de plan la garde dans son groupe ; jamais masquée par le classeur.
    const c = l.comparee === null ? null : version.tableau.lignes[l.comparee];
    return [l, { cle: l.cle, numero: null, hauteur: c?.hauteur ?? 19, niveau: c?.niveau ?? 0, masquee: false, ton: TONS[l.etat], cellules: l.avant }];
  });
  if (!filtres.length && !lecture) return toutes.map(([, a]) => a);
  const retenue = (l: LigneComparee) => (!lecture || (l.etat === "commune" && l.ecarts.some((e) => e?.lecture === lecture))) && (!filtres.length || filtres.some((f) => repond[f](l)));
  // Pile des lignes ouvertes au-dessus (niveaux croissants) : une ligne retenue garde toutes ses synthèses parentes.
  const gardees = new Set<number>(), pile: number[] = [];
  toutes.forEach(([l, a], i) => {
    while (pile.length && toutes[pile[pile.length - 1]][1].niveau >= a.niveau) pile.pop();
    if (retenue(l)) {
      pile.forEach((p) => gardees.add(p));
      gardees.add(i);
    }
    pile.push(i);
  });
  return toutes.flatMap(([, a], i) => (gardees.has(i) ? [a] : []));
}

/** Clés des lignes qui passent les filtres de colonne de l'affichage (textes retenus et règles ; un segment est un filtre de textes) : même règle que la grille, reprise par la présentation. null : aucun filtre de colonne. */
export function clesFiltrees(chargee: ComparaisonChargee, version: VersionChargee, affichage: Affichage, jour = new Date()): Set<string> | null {
  const index = new Map(chargee.principale.colonnes.map((c, j) => [c.nom, j]));
  const lignes = lignesAffichees(chargee, version, [], null);
  const textes = new Map<number, Set<string>>(), regles = new Map<number, Testeur>();
  for (const [nom, retenus] of Object.entries(affichage.filtres ?? {})) { const j = index.get(nom); if (j !== undefined) textes.set(j, new Set(retenus)); }
  for (const [nom, regle] of Object.entries(affichage.regles ?? {})) { const j = index.get(nom); if (j !== undefined) regles.set(j, testeur(regle, lignes.map((l) => l.cellules[j]), jour)); }
  if (!textes.size && !regles.size) return null;
  return new Set(filtrer(lignes.map((_, r) => r), lignes, textes, regles).map((r) => lignes[r].cle));
}

/** Début de la clé d'une ligne au pivot vide : « ∅3 » rang dans la principale, « ∅c3 » dans la comparée. */
export const PIVOT_VIDE = "∅";
export const PIVOT_VIDE_COMPAREE = "∅c";

/** Commentaire montré par la grille : une ligne au pivot vide n'a de sens que sous sa période, et pour « ∅c » que face à sa version. */
export const visible = (c: Commentaire, principal: string, version: string): boolean => !c.cle.startsWith(PIVOT_VIDE) || (c.periode === principal && (!c.cle.startsWith(PIVOT_VIDE_COMPAREE) || c.version === version));

/** Lignes du résultat par clé. */
export const parCle = (resultat: ResultatComparaison): Map<string, LigneComparee> => new Map(resultat.lignes.map((l) => [l.cle, l]));

/** Ce qu'une version dit d'une cellule : sa valeur (cellule de la comparée) et l'écart avec la principale. */
export interface Etape { version: VersionChargee; avant: CelluleLue | null; ecart: Ecart | null; ligne: LigneComparee | undefined }

/** Historique d'une cellule sur toutes les versions comparées, la plus proche d'abord ; `index` : lignes par clé de chaque version. */
export function historique(versions: VersionChargee[], index: Map<string, LigneComparee>[], cle: string, j: number): Etape[] {
  return versions.map((version, k) => {
    const ligne = index[k].get(cle);
    return { version, avant: ligne?.avant[j] ?? null, ecart: ligne?.ecarts[j] ?? null, ligne };
  });
}

/** Valeurs numériques d'une cellule de la plus ancienne version à la principale, pour la courbe miniature ; null pour une valeur absente ou non numérique. */
export function serie(etapes: Etape[], principale: CelluleLue | null): (number | null)[] {
  const nombre = (c: CelluleLue | null) => (c?.valeur.t === "nombre" ? c.valeur.v : null);
  return [...etapes.map((e) => nombre(e.avant)).reverse(), nombre(principale)];
}

/** Catégorie de couleur de la légende-filtre : lecture d'un écart de cellule, ligne ajoutée ou supprimée. */
export type CategorieCouleur = Lecture | "ajoutee" | "supprimee";

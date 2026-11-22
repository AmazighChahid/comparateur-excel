// Données d'essai du module revue, partagées par ses essais vitest : trois versions, une comparaison, des écarts et des commentaires.
import type { Annotation, Commentaire, Comparaison, Ecart, LigneComparee, PageSynthese, Resultats, ResultatComparaison, Revue, VersionRef } from "../types";

export const OCTOBRE: VersionRef = { id: "v10", classeur: "Suivi 2026-10.xlsx", libelle: "Octobre", regle: { contient: "Suivi", rang: 0 } };
export const SEPTEMBRE: VersionRef = { id: "v09", classeur: "Suivi 2026-09.xlsx", libelle: "Septembre", regle: null };
export const AOUT: VersionRef = { id: "v08", classeur: "Suivi 2026-08.xlsx", libelle: "Août", regle: null };
export const NOVEMBRE: VersionRef = { id: "v11", classeur: "Suivi 2026-11.xlsx", libelle: "Novembre", regle: null };

export function ecart(cle: string, colonne: string, delta: number | null, libelle: string): Ecart {
  return { cle, colonne, rang: 0, type: delta === null ? "categorie" : "nombre", cas: "modifie", delta, relatif: delta === null ? null : delta / 100, tendance: "hausse", lecture: delta === null ? "neutre" : "defavorable", significatif: true, avant: "100,0 k€", apres: "112,0 k€", libelle, libelleRelatif: null, diff: null };
}

const ligne = (cle: string, etat: LigneComparee["etat"], ecarts: (Ecart | null)[] = []): LigneComparee => ({ cle, etat, principale: null, comparee: null, avant: [], ecarts });

const resultat = (lignes: LigneComparee[]): ResultatComparaison => ({ lignes, ecarts: lignes.flatMap((l) => l.ecarts.filter((e): e is Ecart => e !== null)), totaux: {}, avertissements: [], bilan: { communes: 0, ajoutees: 0, supprimees: 0, lignesModifiees: 0, ecarts: 0, significatifs: 0 } });

export function commentaire(id: string, cle: string, colonne: string | null, periode: VersionRef, version: VersionRef | null, date: string, texte: string): Commentaire {
  return { id, comparaison: "c1", cle, colonne, periode: periode.id, version: version?.id ?? null, libellePrincipal: periode.libelle, libelleVersion: version?.libelle ?? null, avant: "100,0 k€", apres: "112,0 k€", ecart: "+12,0 k€", texte, cause: "prix", statut: "justifie", suivi: false, accepte: false, auteur: "J. Benabdallah", date };
}

const CORRESPONDANCE: Comparaison["parVersion"] = { v09: { tableau: "T_CAT", correspondance: { liens: [{ principale: "CAT", comparee: "CAT", ignoree: false, confiance: "exacte" }], orphelines: [] } } };
const REGLAGES: Comparaison["reglages"] = { CAT: { type: "nombre", relatif: true, seuilValeur: 5, seuilRelatif: null, tolerance: 0.01, sens: "baisseFavorable", unite: "jour", ouvres: false, casse: false, videZero: false, ordre: [] } };
const ANNOTATION: Annotation = { id: "a1", sorte: "fleche", cle: "1.1", colonne: "CAT", dx: 4, dy: 2, largeur: 80, hauteur: 20, texte: "", couleur: "#E05050" };
export const COMPARAISON: Comparaison = { id: "c1", tableau: "T_CAT", pivot: ["Code WBS"], parVersion: CORRESPONDANCE, reglages: REGLAGES, affichage: { zoom: 1.25, ecartsSeuls: true, supprimeesMasquees: false, fidele: false, groupes: { lignes: [12], colonnes: ["Engagé"] } }, annotations: [ANNOTATION] };

/** Revue d'octobre comparée à septembre et août ; k1 est remplacé par k2 sur la même ancre, k5 est antérieur. */
export function revueEssai(): Revue {
  const k1 = commentaire("k1", "1.1", "CAT", OCTOBRE, SEPTEMBRE, "2026-11-10T10:00:00", "Hausse du prix de l'acier");
  const k2: Commentaire = { ...commentaire("k2", "1.1", "CAT", OCTOBRE, SEPTEMBRE, "2026-11-12T09:30:00", "Hausse confirmée, à suivre"), suivi: true };
  const k3: Commentaire = { ...commentaire("k3", "1.4", null, OCTOBRE, SEPTEMBRE, "2026-11-11T08:00:00", "Lot ajouté au périmètre"), cause: "perimetre" };
  const k4: Commentaire = { ...commentaire("k4", "2.1", "Responsable", OCTOBRE, null, "2026-11-11T09:00:00", "Valeur à confirmer"), cause: null, avant: null, ecart: null };
  const k5 = commentaire("k5", "1.1", "CAT", SEPTEMBRE, AOUT, "2026-10-08T14:05:00", "Révision du devis");
  const page: PageSynthese = { id: "synthese", nom: "Synthèse", widgets: [{ id: "w1", sorte: "jauge", x: 10, y: 20, largeur: 200, hauteur: 120, reglages: { comparaison: "c1", seuil: true } }] };
  return { format: 1, titre: "Revue ATLAS", auteur: "J. Benabdallah", enregistree: "2026-11-12T18:00:00", principal: OCTOBRE, versions: [SEPTEMBRE, AOUT], comparaisons: [COMPARAISON], commentaires: [k1, k2, k3, k4, k5], pages: [page] };
}

const CONTRE_SEPTEMBRE = resultat([ligne("1.1", "commune", [null, ecart("1.1", "CAT", 12, "+12,0 k€")]), ligne("1.4", "ajoutee"), ligne("1.3", "supprimee"), ligne("1.2", "commune", [ecart("1.2", "Statut", null, "Ouvert → Clos"), null])]);
const CONTRE_AOUT = resultat([ligne("1.1", "commune", [null, ecart("1.1", "CAT", 20, "+20,0 k€")])]);
export const RESULTATS: Resultats = { c1: { v09: CONTRE_SEPTEMBRE, v08: CONTRE_AOUT } };

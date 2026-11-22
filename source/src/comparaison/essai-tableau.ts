// Montage d'un TableauLu à partir de valeurs, pour les essais du module comparaison.
import { formater, natureDuFormat } from "../formats";
import type { CelluleLue, StyleCellule, TableauLu, Valeur } from "../types";

/** Cellule d'un essai : valeur nue, ou valeur avec format, lien, renvoi à la ligne ; `erreur` pour une erreur d'Excel. */
export type Saisie = Detail["v"] | Detail | { erreur: string };
interface Detail { v: number | string | boolean | null; f?: string; lien?: string; renvoi?: boolean }

const STYLE: StyleCellule = { police: null, taille: null, gras: false, italique: false, souligne: false, barre: false, couleur: null, fond: null, bordures: { haut: null, droite: null, bas: null, gauche: null }, alignH: "auto", alignV: "bas", renvoi: false, retrait: 0 };

export function cellule(saisie: Saisie): CelluleLue {
  const vierge = { formule: null, note: null, mfc: null };
  if (saisie !== null && typeof saisie === "object" && "erreur" in saisie) return { ...vierge, valeur: { t: "erreur", v: saisie.erreur }, nature: "erreur", texte: saisie.erreur, format: "General", lien: null, style: STYLE };
  const detail: Detail = saisie !== null && typeof saisie === "object" ? saisie : { v: saisie };
  const format = detail.f ?? "General";
  const v = detail.v;
  const valeur: Valeur = v === null ? { t: "vide" } : typeof v === "number" ? { t: "nombre", v } : typeof v === "string" ? { t: "texte", v } : { t: "bool", v };
  const texte = v === null ? "" : typeof v === "number" ? formater(v, format) : typeof v === "boolean" ? (v ? "VRAI" : "FAUX") : v;
  return { ...vierge, valeur, nature: valeur.t === "nombre" ? natureDuFormat(format) : valeur.t, texte, format, lien: detail.lien ?? null, style: detail.renvoi ? { ...STYLE, renvoi: true } : STYLE };
}

/** Tableau d'en-têtes et de lignes de saisies. */
export function tableau(entetes: string[], lignes: Saisie[][], nom = "T_Essai"): TableauLu {
  const lettre = (i: number) => String.fromCharCode(65 + i);
  const colonnes = entetes.map((entete, i) => ({ nom: entete, lettre: lettre(i), largeur: 64, masquee: false, niveau: 0, entete: cellule(entete), total: null }));
  const lignesLues = lignes.map((valeurs, i) => ({ numero: i + 2, hauteur: 20, masquee: false, niveau: 0, cellules: valeurs.map(cellule) }));
  return { classeur: "essai.xlsx", nom, feuille: "Feuil1", plage: `A1:${lettre(entetes.length - 1)}${lignes.length + 1}`, colonnes, lignes: lignesLues, bandeau: [], hauteurEntete: 20, hauteurTotal: null, bandes: null, colonnesFigees: 0, syntheseDessous: true, syntheseDroite: true, avertissements: [] };
}

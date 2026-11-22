// Repères communs aux exports : titres des colonnes de T_Revue (repris du module revue), valeurs des cellules, lignes d'écart, dates.
import { COLONNES_REVUE } from "../revue";
import type { LigneRevue } from "../types";

/** Colonnes du classeur des écarts : celles de T_Revue sans la Réf., colonne technique de la reprise d'un onglet modifié dans Excel, sans objet pour un destinataire. */
export const COLONNES_EXPORT = COLONNES_REVUE.filter((c) => c.champ !== "ref");

/** Une ligne d'écart : de cellule, ou ligne ajoutée ou supprimée ; les commentaires seuls n'en sont pas. */
export const estEcart = (l: LigneRevue): boolean => l.sorte === "ecart" || l.sorte === "ajoutee" || l.sorte === "supprimee";

const deux = (n: number) => String(n).padStart(2, "0");

/** Date d'un commentaire ; une date illisible lève une erreur plutôt que d'écrire « NaN ». */
export function lireDate(iso: string): Date {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`Date de commentaire illisible : « ${iso} » (attendu : ISO 8601).`);
  return d;
}

/** Date ISO → « AAAA-MM-JJ HH:MM », heure locale ; vide sans date. */
export function dateCourte(iso: string): string {
  if (!iso) return "";
  const d = lireDate(iso);
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())} ${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

/** Titre de la colonne de T_Revue qui porte ce champ : les exports ne réécrivent aucun titre. */
export function titre(champ: keyof LigneRevue): string {
  const colonne = COLONNES_REVUE.find((c) => c.champ === champ);
  if (!colonne) throw new Error(`Champ « ${champ} » absent des colonnes de T_Revue (COLONNES_REVUE).`);
  return colonne.titre;
}

/** Valeur d'une cellule du classeur des écarts : nombres gardés, « Oui » / « Non » (« À suivre » : « Oui » ou vide, comme dans T_Revue), date courte, le reste en texte. */
export function valeurDe(l: LigneRevue, champ: keyof LigneRevue): string | number | null {
  const v = l[champ];
  if (typeof v === "boolean") return v ? "Oui" : champ === "suivi" ? null : "Non";
  return champ === "date" ? dateCourte(l.date) : v;
}

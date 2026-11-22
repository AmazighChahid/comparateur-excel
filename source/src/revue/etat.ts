// État de la revue : création, passage à la version suivante, fil et statut d'une ancre, JSON.
import type { Commentaire, Revue, Statut, VersionRef } from "../types";
import { normaliserColonnes } from "./noms";

export function nouvelleRevue(principal: VersionRef, auteur: string): Revue {
  return { format: 1, titre: principal.libelle, auteur, enregistree: null, principal, versions: [], comparaisons: [], commentaires: [], pages: [{ id: "synthese", nom: "Synthèse", widgets: [] }] };
}

/** L'ancien principal devient la première version comparée ; correspondances, groupes repliés et annotations sont à refaire sur le nouveau principal. Un titre resté au libellé du principal suit le nouveau. */
export function versionSuivante(revue: Revue, principal: VersionRef): Revue {
  const comparaisons = revue.comparaisons.map((c) => ({ ...c, parVersion: {}, affichage: { ...c.affichage, groupes: null }, annotations: [] }));
  return { ...revue, titre: revue.titre === revue.principal.libelle ? principal.libelle : revue.titre, enregistree: null, principal, versions: [revue.principal, ...revue.versions], comparaisons };
}

/** Commentaires de l'ancre, courants et antérieurs, du plus récent au plus ancien. */
export function fil(revue: Revue, comparaison: string, cle: string, colonne: string | null): Commentaire[] {
  return revue.commentaires.filter((c) => c.comparaison === comparaison && c.cle === cle && c.colonne === colonne).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

/** Commentaire courant d'une ancre pour une version comparée (null = cellule sans écart) : le plus récent saisi sous le principal actuel. */
export function courant(revue: Revue, comparaison: string, version: string | null, cle: string, colonne: string | null): Commentaire | undefined {
  return fil(revue, comparaison, cle, colonne).find((c) => c.periode === revue.principal.id && c.version === version);
}

/** Justification de l'ancre pour cette version : celle de son commentaire courant ; à justifier sans commentaire. */
export function statutDe(revue: Revue, comparaison: string, version: string, cle: string, colonne: string | null): Statut {
  return courant(revue, comparaison, version, cle, colonne)?.statut ?? "aJustifier";
}

/** Drapeau « à suivre » de l'ancre pour cette version : celui de son commentaire courant ; faux sans commentaire. */
export function suiviDe(revue: Revue, comparaison: string, version: string, cle: string, colonne: string | null): boolean {
  return courant(revue, comparaison, version, cle, colonne)?.suivi ?? false;
}

/** JSON indenté ; U+FFFE et U+FFFF, que JSON.stringify laisse tels quels et qu'une cellule ne peut pas porter, sont échappés. */
export const versJson = (revue: Revue): string => JSON.stringify(revue, null, 2).replace(/[\uFFFE\uFFFF]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);

const estObjet = (v: unknown) => typeof v === "object" && v !== null && !Array.isArray(v);
const estTexte = (v: unknown) => typeof v === "string";

/** Champs exigés d'une revue de format 1 : nom, contrôle, ce qui est attendu. */
const CHAMPS: [keyof Revue, (v: unknown) => boolean, string][] = [["format", (v) => v === 1, "1"], ["titre", estTexte, "texte"], ["auteur", estTexte, "texte"], ["enregistree", (v) => v === null || estTexte(v), "date ou null"], ["principal", estObjet, "objet"], ["versions", Array.isArray, "liste"], ["comparaisons", Array.isArray, "liste"], ["commentaires", Array.isArray, "liste"], ["pages", Array.isArray, "liste"]];

function manques(v: unknown): string[] {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return ["le texte n'est pas un objet JSON"];
  return CHAMPS.filter(([nom, valide]) => !valide(Reflect.get(v, nom))).map(([nom, , attendu]) => `champ « ${nom} » ${Reflect.has(v, nom) ? "invalide" : "absent"} (attendu : ${attendu})`);
}

const estRevue = (v: unknown): v is Revue => manques(v).length === 0;

/** Commentaire d'une revue enregistrée avant le drapeau « à suivre » : l'ancien statut `aSuivre` donne le drapeau et la justification suit le texte ; un « justifié » sans texte venait du clic. */
function migrer(c: Commentaire): Commentaire {
  // Champs lus tels qu'enregistrés : le JSON peut porter l'ancien statut et ne pas porter les drapeaux.
  const [ancienStatut, suivi, accepte]: unknown[] = [Reflect.get(c, "statut"), Reflect.get(c, "suivi"), Reflect.get(c, "accepte")];
  const ancien = ancienStatut === "aSuivre";
  const ecrit = c.texte.trim() !== "";
  const statut: Statut = ancien ? (ecrit ? "justifie" : "aJustifier") : c.statut;
  return { ...c, statut, suivi: ancien || suivi === true, accepte: typeof accepte === "boolean" ? accepte : statut === "justifie" && !ecrit };
}

/** Revue relue d'un JSON ; une revue enregistrée avec l'ancien statut « à suivre » est mise au modèle actuel, ses noms de colonnes à la règle du module lecture. */
export function depuisJson(texte: string): Revue {
  let valeur: unknown;
  try {
    valeur = JSON.parse(texte);
  } catch (e) {
    throw new Error(`Revue illisible : JSON tronqué ou invalide (${e instanceof Error ? e.message : String(e)}).`);
  }
  if (!estRevue(valeur)) throw new Error(`Ce n'est pas une revue de format 1 : ${manques(valeur).join(" ; ")}.`);
  return normaliserColonnes({ ...valeur, commentaires: valeur.commentaires.map(migrer) });
}

// Actualisation de la revue : classeurs changés sur le disque (taille ou date), tableaux relus, bilan de ce qui a changé (écarts, lignes, commentaires restés sans écart).
import { lireTableau } from "../lecture";
import type { ClasseurOuvert, EntreeDossier, Revue, TableauLu } from "../types";
import type { ComparaisonChargee } from "./contrat";
import { cleTableau } from "./contrat";

/** Taille et date d'un classeur lu : un classeur dont l'une ou l'autre a changé est à relire. */
export type Empreintes = Record<string, { taille: number; modifie: number }>;

/** Classeurs de la revue : le principal et ceux des versions comparées. */
export const classeursDeRevue = (revue: Revue): string[] => [...new Set([revue.principal.classeur, ...revue.versions.map((v) => v.classeur)])];

/** Empreintes des classeurs de la revue, prises dans la liste du dossier. */
export function empreintesDe(revue: Revue, entrees: EntreeDossier[]): Empreintes {
  return Object.fromEntries(classeursDeRevue(revue).flatMap((nom) => {
    const e = entrees.find((x) => x.nom === nom);
    return e ? [[nom, { taille: e.taille, modifie: e.modifie }]] : [];
  }));
}

/** Classeurs changés sur le disque depuis leur lecture, et classeurs disparus du dossier. */
export function classeursChanges(revue: Revue, empreintes: Empreintes, entrees: EntreeDossier[]): { changes: string[]; absents: string[] } {
  const changes: string[] = [], absents: string[] = [];
  for (const nom of classeursDeRevue(revue)) {
    const e = entrees.find((x) => x.nom === nom);
    const avant = empreintes[nom];
    if (!e) absents.push(nom);
    else if (!avant || avant.taille !== e.taille || avant.modifie !== e.modifie) changes.push(nom);
  }
  return { changes, absents };
}

/** Tableaux de la revue relus dans les classeurs donnés ; les autres gardent leur lecture. */
export function relireTableaux(revue: Revue, tableaux: Record<string, TableauLu>, classeurs: Record<string, ClasseurOuvert>): Record<string, TableauLu> {
  const relus = { ...tableaux };
  const lire = (nom: string, tableau: string) => {
    const c = classeurs[nom];
    if (c) relus[cleTableau(nom, tableau)] = lireTableau(c, tableau);
  };
  for (const comparaison of revue.comparaisons) {
    lire(revue.principal.classeur, comparaison.tableau);
    for (const v of revue.versions) if (comparaison.parVersion[v.id]) lire(v.classeur, comparaison.parVersion[v.id].tableau);
  }
  return relus;
}

/** Ce qui a changé entre deux calculs : cellules dont l'écart est nouveau, différent ou disparu ; lignes ajoutées ou supprimées en plus ou en moins ; commentaires courants dont l'écart a disparu. */
export interface BilanActualisation { cellules: { comparaison: string; cle: string; colonne: string }[]; lignes: number; sansEcart: number }

export function bilanActualisation(revue: Revue, avant: ComparaisonChargee[], apres: ComparaisonChargee[]): BilanActualisation {
  const bilan: BilanActualisation = { cellules: [], lignes: 0, sansEcart: 0 };
  for (const a of apres) {
    const v = a.versions[0];
    const vAvant = avant.find((x) => x.comparaison.id === a.comparaison.id)?.versions.find((x) => x.ref.id === v?.ref.id);
    if (!v || !vAvant) continue;
    const ecarts = (r: typeof v.resultat) => new Map(r.ecarts.map((e) => [JSON.stringify([e.cle, e.colonne]), e.libelle]));
    const avantE = ecarts(vAvant.resultat), apresE = ecarts(v.resultat);
    for (const cle of new Set([...avantE.keys(), ...apresE.keys()])) {
      if (avantE.get(cle) === apresE.get(cle)) continue;
      const [ligne, colonne] = JSON.parse(cle) as [string, string];
      bilan.cellules.push({ comparaison: a.comparaison.id, cle: ligne, colonne });
    }
    const etats = (r: typeof v.resultat) => new Set(r.lignes.filter((l) => l.etat === "ajoutee" || l.etat === "supprimee").map((l) => JSON.stringify([l.etat, l.cle])));
    const lAvant = etats(vAvant.resultat), lApres = etats(v.resultat);
    bilan.lignes += [...lApres].filter((x) => !lAvant.has(x)).length + [...lAvant].filter((x) => !lApres.has(x)).length;
    // Commentaire courant d'une cellule dont l'écart a disparu : il reste dans la revue, sans écart.
    bilan.sansEcart += revue.commentaires.filter((c) => c.comparaison === a.comparaison.id && c.version === v.ref.id && c.periode === revue.principal.id && c.colonne !== null && avantE.has(JSON.stringify([c.cle, c.colonne])) && !apresE.has(JSON.stringify([c.cle, c.colonne]))).length;
  }
  return bilan;
}

// Enregistrement de la revue dans le classeur principal : relecture juste avant d'écrire, accord si l'onglet Revue a été retouché, écriture ou replis.
import { droitEcriture } from "../fichiers/ajouts";
import { ecrireRevue, lignesDeRevue, retouchesDeRevue, versJson } from "../revue";
import type { Dossier, Resultats, Revue } from "../types";

export interface Demande {
  dossier: Dossier;
  revue: Revue;
  /** Octets du classeur principal tels qu'ils ont été lus pour calculer les résultats. */
  lus: Uint8Array;
  resultats: Resultats;
  /** Classeur modifié depuis sa lecture : relit ses tableaux et rend les résultats recalculés. */
  relire(octets: Uint8Array): Promise<Resultats>;
  /** Demande l'accord avant de retirer ce que l'utilisateur a ajouté à l'onglet Revue. */
  confirmer(retouches: string[]): Promise<boolean>;
}

/** `preparation` : le classeur ne peut pas recevoir la revue (structure protégée, archive ZIP64…) ; `ecriture` : le dossier a refusé l'écriture. */
export type Issue = { statut: "ecrit"; date: string; octets: Uint8Array } | { statut: "ecritJson"; date: string; fichier: string; motif: string } | { statut: "sansDroit"; date: string; octets: Uint8Array } | { statut: "abandon" } | { statut: "refus"; etape: "lecture" | "preparation" | "ecriture"; message: string };

const texteDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

const memesOctets = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((o, i) => o === b[i]);

export const nomJson = (classeur: string): string => `${classeur.replace(/\.(xlsx|xlsm)$/i, "")}.revue.json`;

export async function enregistrerRevue(demande: Demande): Promise<Issue> {
  const nom = demande.revue.principal.classeur;
  let actuels: Uint8Array;
  try {
    actuels = await demande.dossier.lire(nom);
  } catch (e) {
    return { statut: "refus", etape: "lecture", message: texteDe(e) };
  }
  const resultats = memesOctets(actuels, demande.lus) ? demande.resultats : await demande.relire(actuels);
  let octets: Uint8Array;
  const date = new Date().toISOString();
  const revue = { ...demande.revue, enregistree: date };
  try {
    const retouches = retouchesDeRevue(actuels);
    if (retouches.length && !(await demande.confirmer(retouches))) return { statut: "abandon" };
    octets = ecrireRevue(actuels, revue, lignesDeRevue(revue, resultats));
  } catch (e) {
    // Classeur qui ne peut pas recevoir la revue (structure protégée, archive ZIP64) : avec le droit d'écriture, elle s'enregistre à côté, dans « <nom>.revue.json ».
    const fichier = nomJson(nom);
    const ecrireJson = droitEcriture(demande.dossier, fichier) ? demande.dossier.ecrire : null;
    if (!ecrireJson) return { statut: "refus", etape: "preparation", message: texteDe(e) };
    try {
      await ecrireJson(fichier, new TextEncoder().encode(versJson(revue)));
    } catch (refus) {
      return { statut: "refus", etape: "ecriture", message: `${fichier}\u00a0: ${texteDe(refus)}` };
    }
    return { statut: "ecritJson", date, fichier, motif: texteDe(e) };
  }
  // Dossier fusionné avec des classeurs ajoutés : le droit se lit pour ce classeur-là.
  const ecrire = droitEcriture(demande.dossier, nom) ? demande.dossier.ecrire : null;
  if (!ecrire) return { statut: "sansDroit", date, octets };
  try {
    await ecrire(nom, octets);
  } catch (e) {
    return { statut: "refus", etape: "ecriture", message: texteDe(e) };
  }
  return { statut: "ecrit", date, octets };
}

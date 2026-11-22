// Ouverture d'une revue : classeur de chaque version retrouvé (par son nom ou sa règle), tableaux lus, comparaisons calculées ; chaque étape est nommée.
import { choisir } from "../fichiers";
import { lireTableau } from "../lecture";
import type { ClasseurOuvert, EntreeDossier, Revue, TableauLu, VersionRef } from "../types";
import { comparaisonsChargees } from "./calcul";
import { cleTableau } from "./contrat";
import { retraitVersion } from "./operations";

export interface Suivi {
  /** Étape en cours, nommée, et part faite de 0 à 1. */
  etape(libelle: string, part: number): Promise<void>;
  /** Classeur d'une version introuvable : nom d'un classeur du dossier qui le remplace, ou null pour retirer la version. */
  introuvable(version: VersionRef): Promise<string | null>;
}

const CLASSEUR = /\.(xlsx|xlsm)$/i;

/** Classeur d'une version dans le dossier : celui que désigne sa règle, sinon son nom ; null s'il n'y est pas. */
function classeurDe(version: VersionRef, entrees: EntreeDossier[]): string | null {
  if (version.regle) return choisir(entrees, version.regle)?.nom ?? null;
  return entrees.some((e) => e.nom === version.classeur && CLASSEUR.test(e.nom)) ? version.classeur : null;
}

/** Versions rattachées à un classeur du dossier ; une version introuvable est désignée à nouveau ou retirée, selon la réponse du suivi. */
export async function retrouverVersions(revue: Revue, entrees: EntreeDossier[], suivi: Suivi): Promise<Revue> {
  let resultat = revue;
  for (const version of revue.versions) {
    const trouve = classeurDe(version, entrees) ?? (await suivi.introuvable(version));
    if (trouve === null) resultat = retraitVersion(resultat, version.id).revue;
    else if (trouve !== version.classeur) resultat = { ...resultat, versions: resultat.versions.map((v) => (v.id === version.id ? { ...v, classeur: trouve } : v)) };
  }
  return resultat;
}

/** Lit les tableaux de la revue (principal puis chaque version), puis calcule ses comparaisons. */
export async function lireTableauxDeRevue(revue: Revue, lireClasseur: (nom: string) => Promise<ClasseurOuvert>, suivi: Suivi): Promise<Record<string, TableauLu>> {
  const tableaux: Record<string, TableauLu> = {};
  const sources = [{ classeur: revue.principal.classeur, noms: revue.comparaisons.map((c) => c.tableau) }, ...revue.versions.map((v) => ({ classeur: v.classeur, noms: revue.comparaisons.flatMap((c) => (c.parVersion[v.id] ? [c.parVersion[v.id].tableau] : [])) }))];
  const total = sources.reduce((n, s) => n + 1 + s.noms.length, 1);
  let fait = 0;
  for (const source of sources) {
    await suivi.etape(`Ouverture de ${source.classeur}…`, fait++ / total);
    const classeur = await lireClasseur(source.classeur);
    for (const nom of source.noms) {
      await suivi.etape(`Lecture de ${nom} (${source.classeur})…`, fait++ / total);
      tableaux[cleTableau(source.classeur, nom)] = lireTableau(classeur, nom);
    }
  }
  await suivi.etape("Comparaison des tableaux…", fait / total);
  comparaisonsChargees(revue, tableaux);
  return tableaux;
}

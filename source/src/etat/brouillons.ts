// Brouillon d'une revue dans le navigateur, daté : la date à laquelle il a été gardé accompagne la revue sans entrer dans la revue elle-même.
import { garderBrouillon, lireBrouillon } from "../fichiers";
import type { Revue } from "../types";

// Champ ajouté à l'objet rangé dans IndexedDB, retiré à la lecture : `Revue` n'a pas de date de brouillon et types.ts est figé.
const CHAMP = "brouillonGardeLe";

/** Garde le brouillon de la revue, sous le nom de son classeur principal, avec la date de maintenant. */
export async function garderBrouillonDate(revue: Revue): Promise<void> {
  await garderBrouillon(revue.principal.classeur, Object.assign({ ...revue }, { [CHAMP]: new Date().toISOString() }));
}

/** Brouillon gardé pour ce classeur et sa date (null pour un brouillon gardé avant cette règle). */
export async function brouillonDe(classeur: string): Promise<BrouillonDate | null> {
  const lu = await lireBrouillon(classeur);
  if (!lu) return null;
  const garde: unknown = Reflect.get(lu, CHAMP);
  const revue = { ...lu };
  Reflect.deleteProperty(revue, CHAMP);
  return { revue, garde: typeof garde === "string" ? garde : null };
}

export interface BrouillonDate { revue: Revue; garde: string | null }

const contenu = (r: Revue): string => JSON.stringify({ ...r, enregistree: null });

/** Brouillon à proposer face à la revue enregistrée dans le classeur : il en diffère, et il la prolonge (même date d'enregistrement) ou a été gardé après elle. */
export function brouillonAProposer(brouillon: BrouillonDate | null, enregistree: Revue | null): BrouillonDate | null {
  if (!brouillon) return null;
  if (!enregistree) return brouillon;
  if (contenu(brouillon.revue) === contenu(enregistree)) return null;
  const apres = brouillon.garde !== null && enregistree.enregistree !== null && Date.parse(brouillon.garde) > Date.parse(enregistree.enregistree);
  return brouillon.revue.enregistree === enregistree.enregistree || apres ? brouillon : null;
}

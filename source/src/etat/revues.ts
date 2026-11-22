// Revue d'un classeur : celle de ses onglets, ou celle du fichier « <nom>.revue.json » posé à côté (classeur qui ne peut pas la recevoir) ; la plus récente des deux est proposée.
import { depuisJson, lireRevue } from "../revue";
import type { EntreeDossier, Revue } from "../types";
import { nomJson } from "./enregistrement";

/** Revue proposée pour un classeur : `source` est le fichier qui la porte ; `autre`, la seconde revue trouvée, plus ancienne. */
export interface RevueTrouvee { revue: Revue; source: string; autre: { source: string; enregistree: string | null } | null }

const date = (r: Revue): number => (r.enregistree ? Date.parse(r.enregistree) : -Infinity);

/** Revue du classeur `nom` (octets déjà lus) et revue du fichier JSON à son nom dans le dossier ; null si aucune. */
export async function revueDuClasseur(nom: string, octets: Uint8Array, entrees: EntreeDossier[], lire: (nom: string) => Promise<Uint8Array>): Promise<RevueTrouvee | null> {
  const json = nomJson(nom);
  const trouvees: { revue: Revue; source: string }[] = [];
  const interne = lireRevue(octets);
  if (interne) trouvees.push({ revue: interne, source: nom });
  // Windows ignore la casse des noms de fichier.
  const fichier = entrees.find((e) => e.nom.toLowerCase() === json.toLowerCase())?.nom;
  if (fichier) {
    try {
      trouvees.push({ revue: depuisJson(new TextDecoder().decode(await lire(fichier))), source: fichier });
    } catch (e) {
      throw new Error(`Revue «\u00a0${fichier}\u00a0» illisible\u00a0: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (!trouvees.length) return null;
  const [premiere, seconde] = trouvees.sort((a, b) => date(b.revue) - date(a.revue));
  return { ...premiere, autre: seconde ? { source: seconde.source, enregistree: seconde.revue.enregistree } : null };
}

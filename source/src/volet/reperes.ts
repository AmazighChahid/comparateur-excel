// Repères du volet : repère d'un statut (lu dans `STATUTS` de l'état, drapeau dans `SUIVI`), causes, filtres rapides du rail.
import { STATUTS, SUIVI } from "../etat";
import { LIBELLES_CAUSE } from "../revue";
import type { Cause, Statut } from "../types";
import type { NomIcone } from "../ui";
import { FILTRES_VIDES, type Filtres } from "./modele";

export const CAUSES = Object.keys(LIBELLES_CAUSE).filter((c): c is Cause => c in LIBELLES_CAUSE);

/** Libellé, icône et ton d'un statut, tels que l'état les fixe pour tous les écrans. */
export function repereDe(statut: Statut): (typeof STATUTS)[number] {
  const repere = STATUTS.find((s) => s.statut === statut);
  if (!repere) throw new Error(`Statut « ${statut} » absent des statuts de l'état.`);
  return repere;
}

export interface FiltreRapide { id: string; libelle: string; icone: NomIcone; filtres: Filtres }

/** Filtres rapides du rail. */
export const RAPIDES: FiltreRapide[] = [
  { id: "aJustifier", libelle: repereDe("aJustifier").libelle, icone: repereDe("aJustifier").icone, filtres: { ...FILTRES_VIDES, statuts: ["aJustifier"] } },
  { id: "aSuivre", libelle: SUIVI.libelle, icone: SUIVI.icone, filtres: { ...FILTRES_VIDES, suivis: true } },
  { id: "defavorable", libelle: "Défavorables", icone: "erreur", filtres: { ...FILTRES_VIDES, lectures: ["defavorable"] } },
  { id: "significatifs", libelle: "Significatifs seulement", icone: "filtre", filtres: { ...FILTRES_VIDES, significatifs: true } },
];

export const memesFiltres = (a: Filtres, b: Filtres): boolean => JSON.stringify(a) === JSON.stringify(b);

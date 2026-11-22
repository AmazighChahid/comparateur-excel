import { expect, test } from "vitest";
import type { Saisie } from "./essai-tableau";
import { tableau } from "./essai-tableau";
import { candidatsPivot, comparer, proposerCorrespondance, proposerReglages } from "./index";

const NOMBRE = 10000;
const entetes = ["Lot", ...Array.from({ length: 12 }, (_, k) => `Montant ${k}`), ...Array.from({ length: 4 }, (_, k) => `Taux ${k}`), ...Array.from({ length: 4 }, (_, k) => `Date ${k}`), "Statut 0", "Statut 1", "Libellé 0", "Libellé 1"];
const STATUTS = ["Ouvert", "En cours", "Suspendu", "Clos"];

/** Ligne `i` ; `variante` : une ligne sur dix modifiée dans chaque type. */
const ligne = (cle: string, i: number, variante: boolean): Saisie[] => {
  const bouge = variante && i % 10 === 0 ? 1 : 0;
  return [cle, ...Array.from({ length: 12 }, (_, k): Saisie => ({ v: 1000 * k + (i % 500) + bouge * 50, f: "#,##0 €" })), ...Array.from({ length: 4 }, (_, k): Saisie => ({ v: (i % 100) / 100 + bouge * 0.02 + k / 1000, f: "0.0%" })), ...Array.from({ length: 4 }, (_, k): Saisie => ({ v: 45000 + (i % 365) + k + bouge * 3, f: "dd/mm/yyyy" })), STATUTS[(i + bouge) % 4], STATUTS[(i + 2 * bouge) % 4], `Libellé ${i}`, `Lot ${i}${bouge ? " modifié" : ""}`];
};

test(`volume : ${NOMBRE} lignes × ${entetes.length} colonnes comparées en moins d'une seconde`, () => {
  const principale = tableau(entetes, Array.from({ length: NOMBRE }, (_, i) => ligne(`L${i}`, i, false)));
  // La comparée perd une ligne sur cent (lignes ajoutées dans la principale) et en porte cent autres (lignes supprimées).
  const lignesC = Array.from({ length: NOMBRE }, (_, i) => (i % 100 === 50 ? ligne(`X${i}`, i, true) : ligne(`L${i}`, i, true)));
  const comparee = tableau(entetes, lignesC);

  const durees: string[] = [];
  const chrono = <T>(nom: string, calcul: () => T): T => {
    const debut = performance.now();
    const resultat = calcul();
    durees.push(`${nom} ${(performance.now() - debut).toFixed(0)} ms`);
    return resultat;
  };
  const correspondance = chrono("correspondance", () => proposerCorrespondance(principale, comparee));
  const candidats = chrono("candidats", () => candidatsPivot(principale, comparee, correspondance));
  const reglages = chrono("réglages", () => proposerReglages(principale, candidats[0].colonnes));
  const debut = performance.now();
  const resultat = comparer(principale, comparee, correspondance, candidats[0].colonnes, reglages);
  const duree = performance.now() - debut;
  console.log(`${durees.join(" ; ")} ; comparaison ${duree.toFixed(0)} ms ; ${resultat.ecarts.length} écarts.`);

  expect(candidats[0].colonnes).toEqual(["Lot"]);
  expect(reglages["Montant 0"].type).toBe("nombre");
  expect(reglages["Taux 0"].type).toBe("taux");
  expect(reglages["Date 0"].type).toBe("date");
  expect(reglages["Statut 0"].type).toBe("categorie");
  expect(resultat.bilan).toMatchObject({ communes: 9900, ajoutees: 100, supprimees: 100, lignesModifiees: 900 });
  expect(resultat.ecarts.length).toBe(900 * 23);
  expect(duree).toBeLessThan(1000);
});

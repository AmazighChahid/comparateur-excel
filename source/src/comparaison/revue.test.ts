// Essais de la revue : chaque essai dit le comportement attendu ; un échec met un défaut en évidence.
import { expect, test } from "vitest";
import type { ReglageColonne, TypeDonnee } from "../types";
import { comparerCellules } from "./cellules";
import type { Saisie } from "./essai-tableau";
import { cellule, tableau } from "./essai-tableau";
import { candidatsPivot, cleDeLigne, comparer, proposerCorrespondance, proposerReglages } from "./index";

const reglage = (type: TypeDonnee, autres: Partial<ReglageColonne> = {}): ReglageColonne => ({ type, relatif: type === "nombre", seuilValeur: null, seuilRelatif: null, tolerance: 1e-9, sens: "neutre", unite: "jour", ouvres: false, casse: false, videZero: false, ordre: [], ...autres });
const ecart = (p: Saisie, c: Saisie, r: ReglageColonne) => comparerCellules(cellule(p), cellule(c), r);
const comparerPropose = (principale: ReturnType<typeof tableau>, comparee: ReturnType<typeof tableau>, pivot: string[]) => comparer(principale, comparee, proposerCorrespondance(principale, comparee), pivot, proposerReglages(principale, pivot));

test("totaux : deux tables identiques rangées dans un autre ordre ont des totaux égaux", () => {
  const montants = [1250000.5, 0.1, 0.2, 35000.35, 0.7];
  const lignes = Array.from({ length: 1000 }, (_, i): Saisie[] => [`L${i}`, { v: montants[i % 5], f: "#,##0.00 €" }]);
  const resultat = comparerPropose(tableau(["Lot", "Coût"], lignes), tableau(["Lot", "Coût"], [...lignes].reverse()), ["Lot"]);
  expect(resultat.ecarts).toEqual([]);
  expect(resultat.totaux["Coût"]).toMatchObject({ tendance: "egal", lecture: "neutre", libelle: "=" });
});

test("seuil relatif : un coût qui passe de 0 à 1 000 000 est significatif", () => {
  expect(ecart(1000000, 0, reglage("nombre", { seuilRelatif: 0.05 }))?.significatif).toBe(true);
});

test("pivot vide dans la comparée : la ligne reste dans le résultat, non rapprochée", () => {
  const resultat = comparerPropose(tableau(["Lot", "Montant"], [["A", 1]]), tableau(["Lot", "Montant"], [["A", 1], [null, 99]]), ["Lot"]);
  expect(resultat.lignes.some((l) => l.comparee === 1)).toBe(true);
});

test("jours ouvrés : une date déplacée du samedi au dimanche reste un écart", () => {
  expect(ecart({ v: 45949, f: "dd/mm/yyyy" }, { v: 45948, f: "dd/mm/yyyy" }, reglage("date", { ouvres: true }))).not.toBeNull();
});

test("cleDeLigne rend la clé d'ancrage de la ligne comparée : doublon et pivot vide", () => {
  const principale = tableau(["Lot", "Montant"], [["A", 1], ["A", 2], [null, 3]]);
  const resultat = comparerPropose(principale, tableau(["Lot", "Montant"], [["A", 1], ["A", 2]]), ["Lot"]);
  expect([0, 1, 2].map((rang) => cleDeLigne(principale, rang, ["Lot"]))).toEqual([0, 1, 2].map((rang) => resultat.lignes.find((l) => l.principale === rang)?.cle));
});

test("doublon et clé littérale « A#2 » : chaque ligne est rapprochée de son pendant", () => {
  const lignes: Saisie[][] = [["A", 1], ["A", 2], ["A#2", 3]];
  const resultat = comparerPropose(tableau(["Lot", "Montant"], lignes), tableau(["Lot", "Montant"], lignes), ["Lot"]);
  expect(resultat.ecarts).toEqual([]);
  expect(resultat.bilan).toMatchObject({ communes: 3, ajoutees: 0, supprimees: 0 });
});

test("taux : un écart de 2 points s'écrit « pts »", () => {
  expect(ecart({ v: 0.12, f: "0%" }, { v: 0.1, f: "0%" }, reglage("taux"))?.libelle).toBe("+2 pts");
});

test("colonnes : « Budget 2026 » n'est pas lié à « Budget 2024 »", () => {
  const correspondance = proposerCorrespondance(tableau(["Lot", "Budget 2025", "Budget 2026"], [["A", 1, 2]]), tableau(["Lot", "Budget 2024", "Budget 2025"], [["A", 1, 2]]));
  expect(correspondance.liens[2]).toMatchObject({ comparee: null, confiance: "aucune" });
});

test("videZero : l'écart d'une cellule vidée s'écrit au format de la colonne", () => {
  expect(ecart(null, { v: 5, f: "#,##0 €" }, reglage("nombre", { videZero: true }))?.libelle).toBe("−5 €");
});

test("pivot proposé : un identifiant auquel il manque une valeur passe avant une colonne de montants", () => {
  const entetes = ["ID", "Titre", "Montant"];
  const principale = tableau(entetes, [["R1", "Retard fournisseur", 10], ["R2", "Retard fournisseur", 20], [null, "Grève", 30], ["R4", "Change", 40]]);
  const comparee = tableau(entetes, [["R1", "Retard fournisseur", 10], ["R2", "Retard fournisseur", 20], ["R4", "Change", 40]]);
  expect(candidatsPivot(principale, comparee, proposerCorrespondance(principale, comparee))[0].colonnes).toEqual(["ID"]);
});

test("pivot : deux clés égales après normalisation ne donnent pas d'écart sur la colonne pivot", () => {
  const resultat = comparerPropose(tableau(["Lot", "Montant"], [["Lot  A", 1]]), tableau(["Lot", "Montant"], [["Lot A", 1]]), ["Lot"]);
  expect(resultat.ecarts).toEqual([]);
});

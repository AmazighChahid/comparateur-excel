// Essais de la correspondance des colonnes : en-tête normalisé, liens exacts et proches, orphelines, unicité.
import { expect, test } from "vitest";
import type { Correspondance } from "../types";
import { tableau } from "./essai-tableau";
import { proposerCorrespondance } from "./index";

const lien = (correspondance: Correspondance, nom: string) => correspondance.liens.find((l) => l.principale === nom);

test("en-tête normalisé : bords, casse, accents, espaces multiples et sauts de ligne ignorés, lien exact", () => {
  const principale = tableau(["Reste à\nengager ", "Coût  validé"], [[1, 2]]);
  const comparee = tableau(["  reste a engager", "COUT VALIDE"], [[1, 2]]);
  expect(proposerCorrespondance(principale, comparee)).toEqual({ liens: [{ principale: "Reste à\nengager ", comparee: "  reste a engager", ignoree: false, confiance: "exacte" }, { principale: "Coût  validé", comparee: "COUT VALIDE", ignoree: false, confiance: "exacte" }], orphelines: [] });
});

test("colonnes renommées : en-tête contenu à une unité près, ou ressemblant à 0,8 au moins, lien proche", () => {
  const principale = tableau(["Lot", "Reste à engager", "Montants engagés", "Date"], [["A", 1, 2, { v: 45945, f: "dd/mm/yyyy" }]]);
  const comparee = tableau(["Lot", "Reste à engager (k€)", "Montant engagé", "Date de fin"], [["A", 1, 2, { v: 45945, f: "dd/mm/yyyy" }]]);
  const correspondance = proposerCorrespondance(principale, comparee);
  expect(lien(correspondance, "Reste à engager")).toMatchObject({ comparee: "Reste à engager (k€)", confiance: "proche" });
  expect(lien(correspondance, "Montants engagés")).toMatchObject({ comparee: "Montant engagé", confiance: "proche" });
  // « Date de fin » contient « Date », mais le reste n'est pas une unité.
  expect(lien(correspondance, "Date")).toMatchObject({ comparee: null, confiance: "aucune" });
});

test("un lien proche exige la même nature dominante", () => {
  const principale = tableau(["Montant engagé"], [[100], [200]]);
  const comparee = tableau(["Montants engagés"], [["cent"], ["deux cents"]]);
  expect(lien(proposerCorrespondance(principale, comparee), "Montant engagé")).toMatchObject({ comparee: null, confiance: "aucune" });
});

test("sans pendant : comparée null, confiance aucune ; colonnes de la comparée non liées en orphelines", () => {
  const principale = tableau(["Lot", "Nouvelle colonne"], [["A", 1]]);
  const comparee = tableau(["Lot", "Ancienne colonne", "Provision"], [["A", "x", 3]]);
  expect(proposerCorrespondance(principale, comparee)).toEqual({ liens: [{ principale: "Lot", comparee: "Lot", ignoree: false, confiance: "exacte" }, { principale: "Nouvelle colonne", comparee: null, ignoree: false, confiance: "aucune" }], orphelines: ["Ancienne colonne", "Provision"] });
});

test("unicité : une colonne de la comparée sert un seul lien, l'exact passe avant le proche", () => {
  const principale = tableau(["Coût", "Coût (k€)", "Montant HT"], [[1, 2, 3]]);
  const comparee = tableau(["Coût (k€)", "Montant"], [[2, 3]]);
  const correspondance = proposerCorrespondance(principale, comparee);
  expect(lien(correspondance, "Coût")).toMatchObject({ comparee: null, confiance: "aucune" });
  expect(lien(correspondance, "Coût (k€)")).toMatchObject({ comparee: "Coût (k€)", confiance: "exacte" });
  expect(lien(correspondance, "Montant HT")).toMatchObject({ comparee: "Montant", confiance: "proche" });
  expect(correspondance.orphelines).toEqual([]);
});

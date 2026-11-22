// Essais du pivot : clé de cellule et de ligne, clés d'ancrage d'un tableau, candidats proposés et leur ordre.
import { expect, test } from "vitest";
import type { Saisie } from "./essai-tableau";
import { tableau } from "./essai-tableau";
import { candidatsPivot, cleDeLigne, clesDeTableau, proposerCorrespondance } from "./index";

test("clé : texte affiché sans bords ni espaces multiples, casse ignorée ; nombre par sa valeur ; date par son jour ; pivot composé joint par ¦", () => {
  const t = tableau(["Code", "N°", "Date", "Vide"], [["  Lot   A ", { v: 7, f: "000" }, { v: 45945.75, f: "dd/mm/yyyy" }, null]]);
  expect(t.lignes[0].cellules[1].texte).toBe("007");
  expect(cleDeLigne(t, 0, ["Code"])).toBe("lot a");
  expect(cleDeLigne(t, 0, ["N°"])).toBe("7");
  expect(cleDeLigne(t, 0, ["Date"])).toBe("15/10/2025");
  expect(cleDeLigne(t, 0, ["Code", "N°"])).toBe("lot a¦7");
  expect(cleDeLigne(t, 0, ["Code", "Vide"])).toBe("lot a¦");
  expect(() => cleDeLigne(t, 0, ["Absente"])).toThrow("Colonne « Absente » absente du tableau « T_Essai »");
});

test("clés d'ancrage : doublons « #2 », « # » du texte doublé, pivot vide « ∅ » (principale) ou « ∅c » (comparée) suivi du rang", () => {
  const t = tableau(["Lot"], [["A"], ["a"], ["A#2"], [null], ["A"], ["  "]]);
  expect(clesDeTableau(t, ["Lot"], "principale")).toEqual(["a", "a#2", "a##2", "∅4", "a#3", "∅6"]);
  expect(clesDeTableau(t, ["Lot"], "comparee")).toEqual(["a", "a#2", "a##2", "∅c4", "a#3", "∅c6"]);
  expect([0, 1, 2, 3, 4, 5].map((rang) => cleDeLigne(t, rang, ["Lot"]))).toEqual(clesDeTableau(t, ["Lot"], "principale"));
});

test("candidats : unicité, recouvrement et ordre de préférence", () => {
  const entetes = ["Lot", "Code", "Libellé", "Tâche", "Montant", "Réf"];
  const principale = tableau(entetes, [["A", "C1", "L1", "T1", 10, "R1"], ["A", "C2", "L2", "T2", 10, "R2"], ["B", "C3", "L3", "T1", 20, "R3"], ["B", "C4", "L4", "T2", 30, "R4"]]);
  const comparee = tableau(entetes, [["A", "C1", "X1", "T1", 10, "R1"], ["A", "C2", "X2", "T2", 10, "R2"], ["B", "C3", "L3", "T1", 20, "R3"], ["B", "C9", "L4", "T2", 30, "R4"]]);
  const candidats = candidatsPivot(principale, comparee, proposerCorrespondance(principale, comparee));
  // Unique parmi les 3 premières au meilleur recouvrement, autres uniques, paires des 4 premières, meilleure non unique.
  expect(candidats.map((c) => c.colonnes)).toEqual([["Code"], ["Libellé"], ["Réf"], ["Lot", "Tâche"], ["Montant"]]);
  expect(candidats[0]).toEqual({ colonnes: ["Code"], unicitePrincipale: 1, uniciteComparee: 1, recouvrement: 0.75 });
  expect(candidats[2].recouvrement).toBe(1);
  expect(candidats[4]).toEqual({ colonnes: ["Montant"], unicitePrincipale: 0.75, uniciteComparee: 0.75, recouvrement: 1 });
});

test("candidats : une colonne de mesure (décimales, taux) ne passe jamais devant une colonne d'identité ; dernier recours seulement", () => {
  const entetes = ["Montant", "Taux", "Lot", "Tâche", "Code"];
  const lignes: Saisie[][] = [[10.5, { v: 0.1, f: "0%" }, "A", "T1", "R1"], [20.5, { v: 0.2, f: "0%" }, "A", "T2", "R2"], [30.5, { v: 0.3, f: "0%" }, "B", "T1", "R3"], [40.5, { v: 0.4, f: "0%" }, "B", "T2", "R4"]];
  const candidats = candidatsPivot(tableau(entetes, lignes), tableau(entetes, lignes), proposerCorrespondance(tableau(entetes, lignes), tableau(entetes, lignes)));
  expect(candidats.map((c) => c.colonnes)).toEqual([["Code"], ["Lot", "Tâche"], ["Lot"], ["Montant"]]);
});

test("candidats : un identifiant nommé par son en-tête, unique dans la principale, passe devant un libellé unique malgré un doublon dans la comparée", () => {
  const entetes = ["ID risque", "Libellé"];
  const principale = tableau(entetes, [["R-1", "Grève"], ["R-2", "Change"], [null, "Crue"]]);
  const comparee = tableau(entetes, [["R-1", "Grève"], ["R-2", "Change"], ["R-2", "Change bis"]]);
  expect(candidatsPivot(principale, comparee, proposerCorrespondance(principale, comparee)).map((c) => c.colonnes)).toEqual([["ID risque"], ["Libellé"]]);
});

test("candidats : unicité sur les cellules non vides ; une colonne ignorée ou sans pendant n'est pas proposée", () => {
  const principale = tableau(["Code", "Nouvelle", "Lot"], [["C1", 1, "A"], [null, 2, "B"], ["C3", 3, "C"]]);
  const comparee = tableau(["Code", "Lot"], [["C1", "A"], ["C2", "B"], ["C3", "C"]]);
  const correspondance = proposerCorrespondance(principale, comparee);
  correspondance.liens[2].ignoree = true;
  expect(candidatsPivot(principale, comparee, correspondance)).toEqual([{ colonnes: ["Code"], unicitePrincipale: 1, uniciteComparee: 1, recouvrement: 1 }]);
});

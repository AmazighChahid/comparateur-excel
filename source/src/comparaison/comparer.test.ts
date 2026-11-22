// Essais de la comparaison de deux tableaux : ordre des lignes, supprimées et non rapprochées replacées, ancres, doublons, totaux, avertissements.
import { expect, test } from "vitest";
import type { TableauLu } from "../types";
import type { Saisie } from "./essai-tableau";
import { tableau } from "./essai-tableau";
import { comparer, proposerCorrespondance, proposerReglages } from "./index";

/** Comparaison avec la correspondance et les réglages proposés. */
function comparerPropose(principale: TableauLu, comparee: TableauLu, pivot: string[]) {
  return comparer(principale, comparee, proposerCorrespondance(principale, comparee), pivot, proposerReglages(principale, pivot));
}

test("lignes : ordre de la principale, chaque supprimée replacée après la ligne commune qui la précédait dans la comparée, en tête si aucune", () => {
  const principale = tableau(["Lot", "Montant"], [["A", 1], ["B", 2], ["D", 4], ["E", 5]]);
  const comparee = tableau(["Lot", "Montant"], [["X", 0], ["A", 1], ["C", 3], ["B", 2], ["F", 6], ["G", 7], ["E", 5]]);
  const resultat = comparerPropose(principale, comparee, ["Lot"]);
  expect(resultat.lignes.map((l) => [l.cle, l.etat, l.principale, l.comparee])).toEqual([["x", "supprimee", null, 0], ["a", "commune", 0, 1], ["c", "supprimee", null, 2], ["b", "commune", 1, 3], ["f", "supprimee", null, 4], ["g", "supprimee", null, 5], ["d", "ajoutee", 2, null], ["e", "commune", 3, 6]]);
  expect(resultat.bilan).toEqual({ communes: 3, ajoutees: 1, supprimees: 4, lignesModifiees: 0, ecarts: 0, significatifs: 0 });
});

test("avant : cellules de la comparée rangées selon la principale ; null pour une colonne sans pendant, ignorée ou une ligne ajoutée ; aucun écart sur une ligne ajoutée ou supprimée", () => {
  const principale = tableau(["Lot", "Montant", "Nouvelle", "Ignorée"], [["A", 10, "n", "i"], ["B", 20, "n", "i"]]);
  const comparee = tableau(["Ignorée", "Montant", "Ancienne", "Lot"], [["j", 15, "a", "A"], ["j", 99, "a", "C"]]);
  const correspondance = proposerCorrespondance(principale, comparee);
  correspondance.liens[3].ignoree = true;
  const resultat = comparer(principale, comparee, correspondance, ["Lot"], proposerReglages(principale, ["Lot"]));
  const [commune, supprimee, ajoutee] = resultat.lignes;
  expect(commune.avant.map((c) => c?.texte ?? null)).toEqual(["A", "15", null, null]);
  expect(commune.ecarts.map((e) => e?.libelle ?? null)).toEqual([null, "\u22125", null, null]);
  expect(ajoutee).toMatchObject({ cle: "b", etat: "ajoutee", avant: [null, null, null, null], ecarts: [null, null, null, null] });
  expect(supprimee.etat).toBe("supprimee");
  expect(supprimee.avant.map((c) => c?.texte ?? null)).toEqual(["C", "99", null, null]);
  expect(supprimee.ecarts).toEqual([null, null, null, null]);
  expect(resultat.avertissements).toEqual([{ sorte: "colonneSansPendant", message: "Colonne « Nouvelle » sans pendant dans « T_Essai » (essai.xlsx).", cle: null, colonne: "Nouvelle" }]);
});

test("écart ancré : clé, colonne, rang de la ligne dans le résultat ; liste ligne après ligne puis colonne après colonne", () => {
  const principale = tableau(["Lot", "CAT", "Statut"], [["A", 90, "Clos"], ["B", 20, "Ouvert"]]);
  const comparee = tableau(["Lot", "CAT", "Statut"], [["Z", 1, "Ouvert"], ["A", 100, "Ouvert"], ["B", 25, "Ouvert"]]);
  const resultat = comparerPropose(principale, comparee, ["Lot"]);
  expect(resultat.ecarts.map((e) => [e.cle, e.colonne, e.rang, e.libelle, e.lecture])).toEqual([["a", "CAT", 1, "\u221210", "favorable"], ["a", "Statut", 1, "Ouvert → Clos", "neutre"], ["b", "CAT", 2, "\u22125", "favorable"]]);
  expect(resultat.lignes[1].ecarts[1]).toBe(resultat.ecarts[0]);
  expect(resultat.bilan).toEqual({ communes: 2, ajoutees: 0, supprimees: 1, lignesModifiees: 2, ecarts: 3, significatifs: 3 });
});

test("pivot composé : valeurs jointes par ¦", () => {
  const principale = tableau(["Lot", "Tâche", "Montant"], [["A", "T1", 1], ["A", "T2", 2], ["B", "T1", 3]]);
  const comparee = tableau(["Lot", "Tâche", "Montant"], [["A", "T1", 1], ["A", "T2", 5], ["B", "T2", 3]]);
  const resultat = comparerPropose(principale, comparee, ["Lot", "Tâche"]);
  expect(resultat.lignes.map((l) => [l.cle, l.etat])).toEqual([["a¦t1", "commune"], ["a¦t2", "commune"], ["b¦t2", "supprimee"], ["b¦t1", "ajoutee"]]);
  expect(resultat.ecarts.map((e) => [e.cle, e.colonne, e.libelle])).toEqual([["a¦t2", "Montant", "\u22123"]]);
});

test("doublons : « #2 », « #3 » dans l'ordre d'apparition, rapprochement par rang, avertissement pivotDouble", () => {
  const principale = tableau(["Lot", "Montant"], [["A", 1], ["B", 2], ["A", 3], ["A", 4]]);
  const comparee = tableau(["Lot", "Montant"], [["A", 1], ["A", 30], ["B", 2]]);
  const resultat = comparerPropose(principale, comparee, ["Lot"]);
  expect(resultat.lignes.map((l) => [l.cle, l.etat, l.principale, l.comparee])).toEqual([["a", "commune", 0, 0], ["b", "commune", 1, 2], ["a#2", "commune", 2, 1], ["a#3", "ajoutee", 3, null]]);
  expect(resultat.ecarts.map((e) => [e.cle, e.libelle])).toEqual([["a#2", "\u221227"]]);
  expect(resultat.avertissements).toEqual([{ sorte: "pivotDouble", message: "Pivot « a » en double dans la principale (T_Essai, 3 lignes) : lignes rapprochées par rang d'apparition.", cle: "a", colonne: null }, { sorte: "pivotDouble", message: "Pivot « a » en double dans la comparée (T_Essai, 2 lignes) : lignes rapprochées par rang d'apparition.", cle: "a", colonne: null }]);
});

test("pivot vide : ligne non rapprochée des deux côtés, clé « ∅ » ou « ∅c » suivie du rang, celle de la comparée replacée comme une supprimée, avertissement pivotVide", () => {
  const principale = tableau(["Lot", "Montant"], [["A", 1], [null, 2]]);
  const comparee = tableau(["Lot", "Montant"], [["A", 1], ["  ", 7]]);
  const resultat = comparerPropose(principale, comparee, ["Lot"]);
  expect(resultat.lignes.map((l) => [l.cle, l.etat, l.principale, l.comparee, l.avant.map((c) => c?.texte ?? null), l.ecarts])).toEqual([["a", "commune", 0, 0, ["A", "1"], [null, null]], ["∅c2", "nonRapprochee", null, 1, ["  ", "7"], [null, null]], ["∅2", "nonRapprochee", 1, null, [null, null], [null, null]]]);
  expect(resultat.avertissements).toEqual([{ sorte: "pivotVide", message: "Pivot vide à la ligne 3 de la principale (T_Essai) : ligne non rapprochée.", cle: "∅2", colonne: null }, { sorte: "pivotVide", message: "Pivot vide à la ligne 3 de la comparée (T_Essai) : ligne non rapprochée.", cle: "∅c2", colonne: null }]);
  expect(resultat.bilan).toMatchObject({ communes: 1, ajoutees: 0, supprimees: 0 });
  const enTete = comparerPropose(principale, tableau(["Lot", "Montant"], [[null, 9], ["A", 1]]), ["Lot"]);
  expect(enTete.lignes.map((l) => l.cle)).toEqual(["∅c1", "a", "∅2"]);
});

test("changement de type : un avertissement par colonne", () => {
  const principale = tableau(["Lot", "Montant", "Reste"], [["A", 1, 1], ["B", 2, 2], ["C", 3, 3]]);
  const comparee = tableau(["Lot", "Montant", "Reste"], [["A", "n.c.", 1], ["B", "n.c.", "?"], ["C", 3, 3]]);
  const resultat = comparerPropose(principale, comparee, ["Lot"]);
  expect(resultat.ecarts.map((e) => [e.cle, e.colonne, e.cas, e.libelle])).toEqual([["a", "Montant", "typeChange", "Texte → nombre"], ["b", "Montant", "typeChange", "Texte → nombre"], ["b", "Reste", "typeChange", "Texte → nombre"]]);
  expect(resultat.avertissements).toEqual([{ sorte: "typeChange", message: "Colonne « Montant » : type de cellule changé sur 2 lignes (Texte → nombre).", cle: null, colonne: "Montant" }, { sorte: "typeChange", message: "Colonne « Reste » : type de cellule changé sur 1 ligne (Texte → nombre).", cle: null, colonne: "Reste" }]);
});

test("totaux : par colonne de type nombre, somme de toutes les lignes des deux tables", () => {
  const f = "#,##0 €";
  const principale = tableau(["Lot", "Coût", "Statut", "Nouvelle"], [["A", { v: 1000, f }, "Ouvert", 1], ["B", { v: 2000, f }, "Clos", 2], ["D", { v: 500, f }, "Clos", 3], ["E", null, "Clos", 4], ["F", { erreur: "#N/A" }, "Clos", 5]]);
  const comparee = tableau(["Lot", "Coût", "Statut"], [["A", { v: 1000, f }, "Ouvert"], ["B", { v: 1500, f }, "Ouvert"], ["C", { v: 800, f }, "Clos"]]);
  const resultat = comparerPropose(principale, comparee, ["Lot"]);
  expect(Object.keys(resultat.totaux)).toEqual(["Coût"]);
  expect(resultat.totaux["Coût"]).toEqual({ origine: "somme", colonne: "Coût", principale: 3500, comparee: 3300, delta: 200, relatif: 200 / 3300, tendance: "hausse", lecture: "defavorable", libelle: "+200\u00a0€", libelleRelatif: "+6,1\u00a0%" });
  // Mêmes montants rangés autrement : somme compensée, égalité rapportée aux montants additionnés.
  const montants = Array.from({ length: 500 }, (_, i): Saisie[] => [`L${i}`, { v: [987654.32, 0.1, 0.2, 0.7, 12.35][i % 5], f }]);
  const egal = comparerPropose(tableau(["Lot", "Coût"], montants), tableau(["Lot", "Coût"], [...montants].reverse().map((l, i) => [`M${i}`, l[1]])), ["Lot"]);
  expect(egal.totaux["Coût"]).toMatchObject({ tendance: "egal", lecture: "neutre", libelle: "=" });
  expect(Math.abs(egal.totaux["Coût"].delta)).toBeLessThan(1e-6);
});

test("pivot sans pendant dans la comparée : erreur explicite", () => {
  const principale = tableau(["Lot", "Montant"], [["A", 1]]);
  const comparee = tableau(["Repère", "Montant"], [["A", 1]]);
  expect(() => comparerPropose(principale, comparee, ["Lot"])).toThrow("Colonne pivot « Lot » sans pendant dans « T_Essai » (essai.xlsx) : rapprochement des lignes impossible.");
});

test("total sous la précision affichée : « < » et la plus petite unité du format", () => {
  const f = "#,##0.0";
  const resultat = comparerPropose(tableau(["Lot", "Coût"], [["A", { v: 100.04, f }]]), tableau(["Lot", "Coût"], [["A", { v: 100, f }]]), ["Lot"]);
  expect(resultat.totaux["Coût"]).toMatchObject({ tendance: "hausse", libelle: "< 0,1" });
  expect(resultat.totaux["Coût"].libelleRelatif).toMatch(/^< 0,1\s%$/);
  expect(resultat.ecarts[0]).toMatchObject({ libelle: "< 0,1", significatif: false });
});

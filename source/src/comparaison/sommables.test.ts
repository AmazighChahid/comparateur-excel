// Essais des lignes sommables et des totaux : tableau hiérarchique à synthèse dessus ou dessous, groupes sans sommes, ligne de total d'Excel.
import { expect, test } from "vitest";
import type { TableauLu } from "../types";
import type { Saisie } from "./essai-tableau";
import { cellule, tableau } from "./essai-tableau";
import { comparer, lignesSommables, proposerCorrespondance, proposerReglages } from "./index";

/** Tableau « Code, Montant » dont chaque ligne porte un niveau de plan. */
function plan(lignes: [string, number, number][], syntheseDessous: boolean): TableauLu {
  const t = tableau(["Code", "Montant"], lignes.map(([code, montant]): Saisie[] => [code, montant]));
  lignes.forEach(([, , niveau], rang) => { t.lignes[rang].niveau = niveau; });
  return { ...t, syntheseDessous };
}
const comparerPropose = (principale: TableauLu, comparee: TableauLu) => comparer(principale, comparee, proposerCorrespondance(principale, comparee), ["Code"], proposerReglages(principale, ["Code"]));

test("synthèse au-dessus : lignes de détail seulement, sur deux niveaux", () => {
  const t = plan([["A", 30, 0], ["A.1", 30, 1], ["A.1.1", 10, 2], ["A.1.2", 20, 2], ["B", 5, 0], ["B.1", 5, 1], ["C", 7, 0]], false);
  expect(lignesSommables(t)).toEqual([2, 3, 5, 6]);
});

test("synthèse au-dessous : la synthèse suit son détail", () => {
  const t = plan([["A.1.1", 10, 2], ["A.1.2", 20, 2], ["A.1", 30, 1], ["A", 30, 0], ["B.1", 5, 1], ["B", 5, 0]], true);
  expect(lignesSommables(t)).toEqual([0, 1, 4]);
});

test("groupes sans sommes, ou sans niveaux de plan : toutes les lignes", () => {
  expect(lignesSommables(plan([["A", 99, 0], ["A.1", 10, 1], ["A.2", 20, 1], ["B", 1, 0], ["B.1", 5, 1]], false))).toEqual([0, 1, 2, 3, 4]);
  expect(lignesSommables(plan([["A", 30, 0], ["A.1", 10, 0], ["A.2", 20, 0]], false))).toEqual([0, 1, 2]);
});

test("hiérarchique dès 90 % des synthèses égales à la somme de leur détail direct", () => {
  const lots = (fausses: number) => plan(Array.from({ length: 10 }, (_, k): [string, number, number][] => [[`L${k}`, k < fausses ? 999 : 3, 0], [`L${k}.1`, 1, 1], [`L${k}.2`, 2, 1]]).flat(), false);
  expect(lignesSommables(lots(1))).toHaveLength(20);
  expect(lignesSommables(lots(2))).toHaveLength(30);
});

test("totaux : somme des lignes de détail d'un tableau hiérarchique, sans double compte", () => {
  const principale = plan([["A", 30, 0], ["A.1", 10, 1], ["A.2", 20, 1]], false);
  const comparee = plan([["A", 25, 0], ["A.1", 10, 1], ["A.2", 15, 1]], false);
  expect(comparerPropose(principale, comparee).totaux["Montant"]).toMatchObject({ origine: "somme", principale: 30, comparee: 25, delta: 5 });
});

test("totaux : la ligne de total d'Excel fait foi quand les deux tables en portent une", () => {
  const principale = plan([["A", 30, 0], ["A.1", 10, 1], ["A.2", 20, 1]], false);
  const comparee = plan([["A", 25, 0], ["A.1", 10, 1], ["A.2", 15, 1]], false);
  principale.colonnes[1].total = cellule(31);
  expect(comparerPropose(principale, comparee).totaux["Montant"]).toMatchObject({ origine: "somme", principale: 30 });
  comparee.colonnes[1].total = cellule(24);
  expect(comparerPropose(principale, comparee).totaux["Montant"]).toMatchObject({ origine: "ligneTotal", principale: 31, comparee: 24, delta: 7 });
  comparee.colonnes[1].total = cellule("Total");
  expect(comparerPropose(principale, comparee).totaux["Montant"]).toMatchObject({ origine: "somme" });
});

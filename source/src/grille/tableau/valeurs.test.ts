// Essais des valeurs d'une colonne pour les filtres : famille du type, ordre des catégories, arbre des dates, étendue des périodes, textes qui passent une règle.
import { describe, expect, test } from "vitest";
import type { CelluleLue, Nature, StyleCellule, TypeDonnee } from "../../types";
import type { LigneAffichee } from "./contrat";
import { serieDe, testeur } from "./regles";
import { arbreDates, etenduePeriode, familleDe, ordonner, textesQuiPassent } from "./valeurs";

const style: StyleCellule = { police: null, taille: null, gras: false, italique: false, souligne: false, barre: false, couleur: null, fond: null, bordures: { haut: null, droite: null, bas: null, gauche: null }, alignH: "auto", alignV: "bas", renvoi: false, retrait: 0 };
const cellule = (valeur: CelluleLue["valeur"], nature: Nature, texte: string): CelluleLue => ({ valeur, nature, texte, format: "General", formule: null, lien: null, note: null, style, mfc: null });
const date = (iso: string) => cellule({ t: "nombre", v: serieDe(iso) }, "date", `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`);
const ligne = (cellules: (CelluleLue | null)[]): LigneAffichee => ({ cle: String(Math.random()), numero: null, hauteur: 19, niveau: 0, masquee: false, ton: "normale", cellules });
// Jeudi 19 novembre 2026.
const JOUR = new Date(2026, 10, 19);

test("famille de filtres : dates ; nombres, taux, durées ; textes pour le reste", () => {
  const types: (TypeDonnee | undefined)[] = ["date", "nombre", "taux", "duree", "texte", "categorie", "booleen", "identifiant", "texteLong", undefined];
  expect(types.map(familleDe)).toEqual(["date", "nombre", "nombre", "nombre", "texte", "texte", "texte", "texte", "texte", "texte"]);
});

test("catégories dans leur ordre réglé, textes hors ordre ensuite", () => {
  expect(ordonner(["Clos", "Autre", "Ouvert"], (t) => t, ["Ouvert", "En traitement", "Clos"])).toEqual(["Ouvert", "Clos", "Autre"]);
});

describe("arbre des dates", () => {
  const lignes = [ligne([date("2026-11-20")]), ligne([date("2025-03-02")]), ligne([date("2026-11-20")]), ligne([date("2026-11-03")]), ligne([null]), ligne([cellule({ t: "texte", v: "à définir" }, "texte", "à définir")])];
  test("année › mois › jour dans l'ordre des dates, nombre de lignes par nœud, textes des cellules ; sans date ensuite, vides en dernier", () => {
    const arbre = arbreDates(lignes, 0);
    expect(arbre.map((n) => [n.libelle, n.nombre])).toEqual([["2025", 1], ["2026", 3], ["à définir", 1], ["(Vides)", 1]]);
    const novembre = arbre[1].enfants[0];
    expect([novembre.libelle, novembre.nombre, novembre.textes]).toEqual(["Novembre", 3, ["03/11/2026", "20/11/2026"]]);
    expect(novembre.enfants.map((j) => [j.libelle, j.nombre])).toEqual([["3", 1], ["20", 2]]);
  });
  test("textes qui passent une règle : la règle lue comme des valeurs cochées", () => {
    expect(textesQuiPassent(lignes, 0, testeur({ op: "periode", unite: "mois", decalage: 0 }, lignes.map((l) => l.cellules[0]), JOUR))).toEqual(new Set(["20/11/2026", "03/11/2026"]));
  });
});

test("étendue des périodes autour du jour : jour, semaine (à cheval sur deux mois), mois, trimestre, année", () => {
  expect(etenduePeriode("jour", 0, JOUR)).toBe("19/11");
  expect(etenduePeriode("semaine", 0, JOUR)).toBe("16-22 nov.");
  expect(etenduePeriode("semaine", 2, JOUR)).toBe("30 nov.-6 déc.");
  expect(etenduePeriode("mois", 0, JOUR)).toBe("nov. 2026");
  expect(etenduePeriode("trimestre", 1, JOUR)).toBe("T1 2027");
  expect(etenduePeriode("annee", -1, JOUR)).toBe("2025");
});

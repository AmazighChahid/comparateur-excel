// Essais des filtres par condition : périodes autour d'un jour fixé, séries d'Excel, test de chaque règle, combinaison avec les textes retenus.
import { describe, expect, test } from "vitest";
import type { CelluleLue, Nature, RegleFiltre, StyleCellule } from "../../types";
import type { LigneAffichee } from "./contrat";
import { filtrer } from "./modele";
import { bornesPeriode, isoDe, libelleRegle, serieDe, testeur } from "./regles";

const style: StyleCellule = { police: null, taille: null, gras: false, italique: false, souligne: false, barre: false, couleur: null, fond: null, bordures: { haut: null, droite: null, bas: null, gauche: null }, alignH: "auto", alignV: "bas", renvoi: false, retrait: 0 };
const nombre = (v: number, nature: Nature = "nombre"): CelluleLue => ({ valeur: { t: "nombre", v }, nature, texte: String(v), format: "General", formule: null, lien: null, note: null, style, mfc: null });
const texte = (v: string): CelluleLue => ({ valeur: { t: "texte", v }, nature: "texte", texte: v, format: "General", formule: null, lien: null, note: null, style, mfc: null });
const date = (iso: string) => nombre(serieDe(iso), "date");
// Jeudi 19 novembre 2026.
const JOUR = new Date(2026, 10, 19);
const passent = (r: RegleFiltre, cellules: (CelluleLue | null)[]) => { const t = testeur(r, cellules, JOUR); return cellules.map((c) => t(c)); };

describe("dates", () => {
  test("séries d'Excel : 1900-03-01 vaut 61, aller-retour exact, heure ignorée", () => {
    expect(serieDe("1900-03-01")).toBe(61);
    expect(isoDe(serieDe("2026-11-19"))).toBe("2026-11-19");
    expect(isoDe(serieDe("2026-11-19") + 0.75)).toBe("2026-11-19");
  });
  test("périodes autour du jour : semaine du lundi au dimanche, mois, trimestre et année voisins", () => {
    expect(bornesPeriode("jour", -1, JOUR)).toEqual(["2026-11-18", "2026-11-18"]);
    expect(bornesPeriode("semaine", 0, JOUR)).toEqual(["2026-11-16", "2026-11-22"]);
    expect(bornesPeriode("semaine", 1, JOUR)).toEqual(["2026-11-23", "2026-11-29"]);
    expect(bornesPeriode("mois", -1, JOUR)).toEqual(["2026-10-01", "2026-10-31"]);
    expect(bornesPeriode("trimestre", 1, JOUR)).toEqual(["2027-01-01", "2027-03-31"]);
    expect(bornesPeriode("annee", -1, JOUR)).toEqual(["2025-01-01", "2025-12-31"]);
  });
  test("« ce mois », « avant » (date exclue), « entre » (bornes incluses) ; une cellule sans date ne passe pas", () => {
    const cellules = [date("2026-10-31"), date("2026-11-01"), date("2026-11-30"), date("2026-12-01"), texte("à définir"), null];
    expect(passent({ op: "periode", unite: "mois", decalage: 0 }, cellules)).toEqual([false, true, true, false, false, false]);
    expect(passent({ op: "avant", date: "2026-11-01" }, cellules)).toEqual([true, false, false, false, false, false]);
    expect(passent({ op: "apres", date: "2026-11-30" }, cellules)).toEqual([false, false, false, true, false, false]);
    expect(passent({ op: "entreDates", de: "2026-11-01", a: "2026-11-30" }, cellules)).toEqual([false, true, true, false, false, false]);
  });
});

describe("nombres", () => {
  const cellules = [nombre(10), nombre(40), nombre(40), nombre(20), nombre(0.1 + 0.2), null];
  test("comparaisons ; « égal à » tolère l'arrondi binaire ; « entre » accepte des bornes inversées", () => {
    expect(passent({ op: "egal", valeur: 0.3 }, cellules)).toEqual([false, false, false, false, true, false]);
    expect(passent({ op: "superieur", valeur: 20 }, cellules)).toEqual([false, true, true, false, false, false]);
    expect(passent({ op: "inferieur", valeur: 20 }, cellules)).toEqual([true, false, false, false, true, false]);
    expect(passent({ op: "entre", de: 20, a: 10 }, cellules)).toEqual([true, false, false, true, false, false]);
  });
  test("premiers et derniers : ex aequo au seuil retenus ; n plus grand que la colonne : toutes", () => {
    expect(passent({ op: "premiers", n: 1 }, cellules)).toEqual([false, true, true, false, false, false]);
    expect(passent({ op: "derniers", n: 2 }, cellules)).toEqual([true, false, false, false, true, false]);
    expect(passent({ op: "premiers", n: 50 }, cellules)).toEqual([true, true, true, true, true, false]);
  });
  test("moyenne des seuls nombres de la colonne", () => {
    // Moyenne de 10, 40, 40, 20, 0,3 : 22,06.
    expect(passent({ op: "auDessus" }, cellules)).toEqual([false, true, true, false, false, false]);
    expect(passent({ op: "auDessous" }, cellules)).toEqual([true, false, false, true, true, false]);
  });
});

describe("textes", () => {
  const cellules = [texte("Génie civil"), texte("GENIE électrique"), texte("Achats"), null];
  test("sans casse ni accents ; une case vide ne contient rien", () => {
    expect(passent({ op: "contient", texte: "genie" }, cellules)).toEqual([true, true, false, false]);
    expect(passent({ op: "sansContenir", texte: "génie" }, cellules)).toEqual([false, false, true, true]);
    expect(passent({ op: "commence", texte: "ach" }, cellules)).toEqual([false, false, true, false]);
    expect(passent({ op: "termine", texte: "CIVIL" }, cellules)).toEqual([true, false, false, false]);
  });
  test("libellés", () => {
    expect(libelleRegle({ op: "periode", unite: "semaine", decalage: -1 })).toBe("La semaine dernière");
    expect(libelleRegle({ op: "entreDates", de: "2026-11-01", a: "2026-11-30" })).toBe("Du 01/11/2026 au 30/11/2026");
    expect(libelleRegle({ op: "superieur", valeur: 1500 })).toBe("Supérieur à 1 500");
    expect(libelleRegle({ op: "entre", de: 0.255, a: 0.5 }, true)).toBe("Entre 25,5 % et 50 %");
  });
});

test("filtrer combine textes retenus et règles, colonne par colonne", () => {
  const ligne = (cle: string, ...cellules: CelluleLue[]): LigneAffichee => ({ cle, numero: null, hauteur: 19, niveau: 0, masquee: false, ton: "normale", cellules });
  const lignes = [ligne("a", texte("Travaux"), nombre(5)), ligne("b", texte("Travaux"), nombre(50)), ligne("c", texte("Achats"), nombre(80))];
  const plusDe10 = testeur({ op: "superieur", valeur: 10 }, lignes.map((l) => l.cellules[1]), JOUR);
  expect(filtrer([0, 1, 2], lignes, new Map([[0, new Set(["Travaux"])]]), new Map([[1, plusDe10]]))).toEqual([1]);
  expect(filtrer([0, 1, 2], lignes, new Map(), new Map([[1, plusDe10]]))).toEqual([1, 2]);
  expect(filtrer([0, 2], lignes, new Map())).toEqual([0, 2]);
});

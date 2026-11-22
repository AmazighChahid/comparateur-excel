// Essais du modèle d'affichage : plan (groupes, replis, marges), tri à la manière d'Excel, filtre, débordement, copie, statistiques, contraste.
import { describe, expect, test } from "vitest";
import type { CelluleLue, StyleCellule, Valeur } from "../../types";
import type { LigneAffichee } from "./contrat";
import { canaux, contraste, lisible } from "./couleurs";
import { caches, debordements, filtrer, groupesDe, marquesPlan, repliesAuNiveau, repliesDuClasseur, trier, valeursDistinctes } from "./modele";
import { deplacer, statistiques, texteCopie } from "./selection";

const style: StyleCellule = { police: null, taille: null, gras: false, italique: false, souligne: false, barre: false, couleur: null, fond: null, bordures: { haut: null, droite: null, bas: null, gauche: null }, alignH: "auto", alignV: "bas", renvoi: false, retrait: 0 };
const cellule = (valeur: Valeur, texte = valeur.t === "vide" ? "" : String(valeur.v)): CelluleLue => ({ valeur, nature: valeur.t === "nombre" ? "nombre" : valeur.t === "vide" ? "vide" : "texte", texte, format: "General", formule: null, lien: null, note: null, style, mfc: null });
const ligne = (cle: string, niveau: number, masquee: boolean, ...valeurs: Valeur[]): LigneAffichee => ({ cle, numero: Number(cle.replace(/\D/g, "")) || null, hauteur: 19, niveau, masquee, ton: "normale", cellules: valeurs.map((v) => cellule(v)) });
const n = (v: number): Valeur => ({ t: "nombre", v }), t = (v: string): Valeur => ({ t: "texte", v }), vide: Valeur = { t: "vide" };

// Plan de T_CAT, synthèse au-dessus : lot (0), sous-lot (1) et ses lots de travail (2) masqués, sous-lot (1) et un lot de travail visible.
const niveaux = [0, 1, 2, 2, 1, 2, 0];
const masques = [false, false, true, true, false, false, false];

describe("plan", () => {
  test("groupes par niveau, synthèse au-dessus, identifiés par leur première ligne", () => {
    const g = groupesDe(niveaux, false, (r) => r + 5);
    expect(g.map((x) => [x.niveau, x.debut, x.fin, x.synthese, x.id])).toEqual([[1, 1, 5, 0, 6], [2, 2, 3, 1, 7], [2, 5, 5, 4, 10]]);
    expect(groupesDe(niveaux, true, (r) => r).map((x) => x.synthese)).toEqual([6, 4, 6]);
  });
  test("groupe replié dans le classeur : toutes ses lignes masquées ; une ligne masquée hors groupe reste cachée", () => {
    const g = groupesDe(niveaux, false, (r) => r);
    const replies = new Set(repliesDuClasseur(g, (r) => masques[r]));
    expect([...replies]).toEqual([2]);
    expect(caches([...niveaux, 0], [...masques, true], g, replies)).toEqual([false, false, true, true, false, false, false, true]);
    expect(caches(niveaux, masques, g, new Set())).toEqual(niveaux.map(() => false));
  });
  test("niveau 1 du plan : tous les groupes repliés ; niveau 2 : ceux de niveau 2", () => {
    const g = groupesDe(niveaux, false, (r) => r);
    expect(repliesAuNiveau(g, 1)).toEqual([1, 2, 5]);
    expect(repliesAuNiveau(g, 2)).toEqual([2, 5]);
  });
  test("marge : bouton sur la synthèse, trait sur le détail, crochet fermé à la fin ; groupe replié sans trait", () => {
    const g = groupesDe(niveaux, false, (r) => r);
    const m = marquesPlan(niveaux.length, g, new Set([2]), false);
    expect(m[0].boutons).toEqual([{ niveau: 1, ouvert: true, id: 1 }]);
    expect(m[1].boutons).toEqual([{ niveau: 2, ouvert: false, id: 2 }]);
    expect(m[2].traits).toEqual([1]);
    expect(m[5].traits).toEqual([1, 2]);
    expect(m[5].fins).toEqual([1, 2]);
  });
});

describe("tri et filtre", () => {
  const lignes = [ligne("L1", 0, false, n(3), t("b")), ligne("L2", 0, false, vide, t("a")), ligne("L3", 0, false, t("x"), vide), ligne("L4", 0, false, n(1), t("a")), ligne("L5", 0, false, n(3), t("c"))];
  test("croissant : nombres, puis textes, vides à la fin ; stable", () => {
    expect(trier([0, 1, 2, 3, 4], lignes, 0, "croissant").map((r) => lignes[r].cle)).toEqual(["L4", "L1", "L5", "L3", "L2"]);
  });
  test("décroissant : textes, puis nombres, vides toujours à la fin", () => {
    expect(trier([0, 1, 2, 3, 4], lignes, 0, "decroissant").map((r) => lignes[r].cle)).toEqual(["L3", "L1", "L5", "L4", "L2"]);
  });
  test("filtre sur les textes affichés, vide compris", () => {
    expect(filtrer([0, 1, 2, 3, 4], lignes, new Map([[1, new Set(["a", ""])]]))).toEqual([1, 2, 3]);
    expect(valeursDistinctes(lignes, 1)).toEqual([{ texte: "a", nombre: 2 }, { texte: "b", nombre: 1 }, { texte: "c", nombre: 1 }, { texte: "", nombre: 1 }]);
  });
});

describe("débordement du texte", () => {
  test("un texte aligné à gauche s'étend sur les cellules vides qui le suivent, pas au-delà d'une cellule remplie", () => {
    const cellules = [cellule(t("Période : octobre 2026")), cellule(vide), null, cellule(n(4)), cellule(t("fin"))];
    expect(debordements(cellules, [90, 200, 50, 60, 80])).toEqual([340, 200, 50, 60, 80]);
  });
  test("pas de débordement pour un texte renvoyé à la ligne ou aligné à droite", () => {
    const droite: StyleCellule = { ...style, alignH: "droite" }, renvoye = { ...cellule(t("long")), style: { ...style, renvoi: true } }, adroite = { ...cellule(t("long")), style: droite };
    expect(debordements([renvoye, cellule(vide)], [90, 200])[0]).toBe(90);
    expect(debordements([adroite, cellule(vide)], [90, 200])[0]).toBe(90);
  });
});

describe("sélection", () => {
  const lignes = [ligne("L1", 0, false, n(10), t("a\tb")), ligne("L2", 0, false, n(5), vide), ligne("L3", 0, false, t("x"), t('dit "oui"'))];
  test("copie tabulée comme Excel : texte à tabulation ou guillemet entre guillemets doublés", () => {
    expect(texteCopie({ l1: 0, l2: 2, c1: 0, c2: 1 }, [0, 1, 2], lignes, [0, 1])).toBe('10\t"a\tb"\r\n5\t\r\nx\t"dit ""oui"""');
  });
  test("barre d'état : cellules remplies, nombres, somme", () => {
    expect(statistiques({ l1: 0, l2: 2, c1: 0, c2: 1 }, [0, 1, 2], lignes, [0, 1])).toEqual({ cellules: 6, remplies: 5, nombres: 2, somme: 15, format: "General" });
  });
  test("déplacements au clavier, bornés ; Ctrl va au bord", () => {
    const taille = { l: 10, c: 4 };
    expect(deplacer({ l: 0, c: 0 }, "ArrowUp", false, 5, taille)).toEqual({ l: 0, c: 0 });
    expect(deplacer({ l: 2, c: 1 }, "ArrowRight", true, 5, taille)).toEqual({ l: 2, c: 3 });
    expect(deplacer({ l: 2, c: 1 }, "End", true, 5, taille)).toEqual({ l: 9, c: 3 });
    expect(deplacer({ l: 8, c: 1 }, "PageDown", false, 5, taille)).toEqual({ l: 9, c: 1 });
    expect(deplacer({ l: 8, c: 1 }, "a", false, 5, taille)).toBeNull();
  });
});

describe("contraste", () => {
  test("texte gardé dès 3 ; sinon corrigé jusqu'à 4,5, au plus juste", () => {
    expect(lisible("#FFFFFF", "#1F3864")).toBe("#FFFFFF");
    const titre = lisible("#1F3864", "#15141A");
    expect(contraste(titre, "#15141A")).toBeGreaterThanOrEqual(4.5);
    expect(contraste(titre, "#15141A")).toBeLessThan(4.8);
    expect(contraste(lisible("#ECEAF2", "#C0E6F5"), "#C0E6F5")).toBeGreaterThanOrEqual(4.5);
  });
  test("jetons lus dans la page : #RGB raccourci par la construction, rgb(…) et rgba(…) de getComputedStyle", () => {
    expect(canaux("#fff")).toEqual([255, 255, 255]);
    expect(canaux(" #FFFFFF ")).toEqual([255, 255, 255]);
    expect(canaux("#15141A")).toEqual([21, 20, 26]);
    expect(canaux("rgb(21, 20, 26)")).toEqual([21, 20, 26]);
    expect(canaux("rgba(255, 255, 255, 0.5)")).toEqual([255, 255, 255]);
    expect(canaux("rgb(30 26 38 / 80%)")).toEqual([30, 26, 38]);
    expect(lisible("#1E1A26", "#fff")).toBe("#1E1A26");
    expect(contraste(lisible("#1F3864", "rgb(21, 20, 26)"), "#15141A")).toBeGreaterThanOrEqual(4.5);
    expect(() => canaux("bleu")).toThrow("Couleur illisible");
  });
});

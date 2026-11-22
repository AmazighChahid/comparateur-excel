// Page figée : instantané compact rendu à l'identique, mises en forme écrites une fois, JSON sûr dans une balise <script>, script de dépliage autonome, page assemblée depuis la page chargée.
import { describe, expect, it } from "vitest";
import type { Instantane } from "../etat";
import type { CelluleLue, StyleCellule, TableauLu, Valeur } from "../types";
import { assembler, compacter, deplier, jsonEmbarque, scriptDeDepliage, type PageChargee } from "./page-figee";

const STYLE: StyleCellule = { police: "Aptos", taille: 11, gras: false, italique: false, souligne: false, barre: false, couleur: null, fond: "#FFF2CC", bordures: { haut: null, droite: null, bas: { trait: "fin", couleur: "#BFBFBF" }, gauche: null }, alignH: "auto", alignV: "bas", renvoi: false, retrait: 0 };
const cellule = (valeur: Valeur, texte: string, plus: Partial<CelluleLue> = {}): CelluleLue => ({ valeur, nature: valeur.t === "nombre" ? "nombre" : valeur.t, texte, format: valeur.t === "nombre" ? "#,##0.0" : "General", formule: null, lien: null, note: null, style: STYLE, mfc: null, ...plus });
const LIGNES = Array.from({ length: 200 }, (_, i) => ({ numero: i + 2, hauteur: 20, masquee: false, niveau: 0, cellules: [cellule({ t: "texte", v: `L${i}` }, `L${i}`), cellule({ t: "nombre", v: i * 1.5 }, `${i},5`), cellule({ t: "vide" }, ""), cellule({ t: "bool", v: i % 2 === 0 }, i % 2 ? "FAUX" : "VRAI"), cellule({ t: "erreur", v: "#N/A" }, "#N/A", { nature: "erreur", formule: "=RECHERCHEV(A2;B:C;2;0)", mfc: { fond: "#F8CBAD" } })] }));
const TABLEAU: TableauLu = { classeur: "Suivi.xlsx", nom: "T_CAT", feuille: "CAT", plage: "A1:E201", colonnes: ["Code", "CAT", "Vide", "Clos", "Contrôle"].map((nom, i) => ({ nom, lettre: "ABCDE"[i], largeur: 80, masquee: false, niveau: 0, entete: cellule({ t: "texte", v: nom }, nom), total: null })), lignes: LIGNES, bandeau: [], hauteurEntete: 20, hauteurTotal: null, bandes: null, colonnesFigees: 1, syntheseDessous: true, syntheseDroite: true, avertissements: [] };
const INSTANTANE: Instantane = { revue: { format: 1, titre: "Revue </script><!-- piège", auteur: "JB", enregistree: null, principal: { id: "v10", classeur: "Suivi.xlsx", libelle: "Octobre", regle: null }, versions: [], comparaisons: [], commentaires: [], pages: [] }, tableaux: { "Suivi.xlsx:T_CAT": TABLEAU } };

describe("page figée", () => {
  it("rend l'instantané à l'identique après compactage et dépliage", () => {
    expect(deplier(JSON.parse(JSON.stringify(compacter(INSTANTANE))))).toEqual(INSTANTANE);
  });

  it("n'écrit chaque mise en forme qu'une fois et allège le JSON", () => {
    const compact = compacter(INSTANTANE);
    expect(compact.formes).toHaveLength(5);
    expect(JSON.stringify(compact).length).toBeLessThan(JSON.stringify(INSTANTANE).length / 5);
  });

  it("échappe « </script> » et « <!-- » dans le JSON embarqué, qui se relit", () => {
    const json = jsonEmbarque(INSTANTANE);
    expect(json).not.toMatch(/<\/script|<!--|</);
    expect(JSON.parse(json).revue.titre).toBe("Revue </script><!-- piège");
  });

  it("déplie l'instantané de la page par un script autonome", () => {
    const balise = { textContent: jsonEmbarque(INSTANTANE) };
    new Function("document", scriptDeDepliage())({ getElementById: (id: string) => (id === "instantane" ? balise : null) });
    expect(JSON.parse(balise.textContent)).toEqual(INSTANTANE);
  });

  it("déplie sans laisser de « < » dans la balise, pour qu'une page figée se fige à nouveau", () => {
    const balise = { textContent: jsonEmbarque(INSTANTANE) };
    new Function("document", scriptDeDepliage())({ getElementById: () => balise });
    expect(balise.textContent).not.toContain("<");
  });

  it("assemble la page chargée et l'instantané, sans rien de la page vivante", () => {
    const chargee: PageChargee = { attributs: [["lang", "fr"]], tete: "<style>body{}</style><script type=\"module\">const t = \"</head><body>\";</script>", attributsCorps: [], corps: ["<div id=\"root\"></div>"] };
    const page = assembler(chargee, INSTANTANE);
    expect(page.startsWith("<!DOCTYPE html>\n<html lang=\"fr\"><head><style>body{}</style><script type=\"module\">const t = \"</head><body>\";</script></head><body><div id=\"root\"></div><script id=\"instantane\" type=\"application/json\">")).toBe(true);
    expect(page.endsWith("</script></body></html>")).toBe(true);
    expect(page).not.toMatch(/pointer-events|inert|aria-hidden|data-habillage/);
  });
});

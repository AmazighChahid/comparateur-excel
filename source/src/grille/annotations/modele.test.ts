// Essais des règles des annotations : tracé, sens d'une flèche, empilement, duplication, retrait et remise, annotations sans ancre.
import { describe, expect, it } from "vitest";
import type { Annotation } from "../../types";
import { aLArrierePlan, aLEndroit, auPremierPlan, dupliquer, modifier, remettre, retirer, sansAncre, tracer } from "./modele";

const a = (id: string, cle = "atl-1", colonne = "CAT"): Annotation => ({ id, sorte: "rectangle", cle, colonne, dx: 4, dy: 2, largeur: 100, hauteur: 40, texte: "", couleur: "marque" });

describe("tracé", () => {
  it("rend une boîte à l'endroit quel que soit le sens du geste", () => {
    expect(tracer("rectangle", { x: 200, y: 120 }, { x: 80, y: 40 }, 1)).toEqual({ x: 80, y: 40, largeur: 120, hauteur: 80 });
  });
  it("garde le sens d'une flèche par le signe de sa taille, de la queue vers la pointe", () => {
    const b = tracer("fleche", { x: 200, y: 120 }, { x: 80, y: 40 }, 1);
    expect(b).toEqual({ x: 200, y: 120, largeur: -120, hauteur: -80 });
    expect(aLEndroit(b)).toEqual({ x: 80, y: 40, largeur: 120, hauteur: 80 });
  });
  it("pose une taille par défaut, au zoom, sur un simple clic", () => {
    expect(tracer("texte", { x: 10, y: 10 }, { x: 12, y: 11 }, 2)).toEqual({ x: 10, y: 10, largeur: 360, hauteur: 96 });
  });
});

describe("liste", () => {
  const liste = [a("a"), a("b"), a("c")];
  it("met une annotation au premier plan ou à l'arrière-plan", () => {
    expect(auPremierPlan(liste, "a").map((x) => x.id)).toEqual(["b", "c", "a"]);
    expect(aLArrierePlan(liste, "c").map((x) => x.id)).toEqual(["c", "a", "b"]);
  });
  it("duplique juste devant l'original, décalée de 12 px", () => {
    const d = dupliquer(liste, "a", "a2");
    expect(d.map((x) => x.id)).toEqual(["a", "a2", "b", "c"]);
    expect([d[1].dx, d[1].dy]).toEqual([16, 14]);
  });
  it("remet une annotation retirée à son rang", () => {
    const { liste: sans, rang, annotation } = retirer(liste, "b");
    expect(sans.map((x) => x.id)).toEqual(["a", "c"]);
    expect(remettre(sans, annotation, rang)).toEqual(liste);
  });
  it("lève une erreur sur un identifiant inconnu", () => {
    expect(() => modifier(liste, "z", { texte: "x" })).toThrow("Annotation introuvable : z");
  });
  it("liste les annotations dont la cellule n'existe pas", () => {
    const existe = (cle: string, colonne: string) => cle !== "r-019" && colonne !== "Marge";
    expect(sansAncre([a("a"), a("b", "r-019"), a("c", "atl-1", "Marge")], existe).map((x) => x.id)).toEqual(["b", "c"]);
  });
});

// Aimantation : repère voisin à quelques pixels, sinon grille de 8 px ; guides fusionnés ; tailles d'arrêt d'un bord étiré.
import { expect, test } from "vitest";
import { aimanter, arretsDeTaille, ciblesDe, guidesDe } from "./aimantation";

const voisin = { x: 100, y: 40, largeur: 200, hauteur: 120 };

test("déplacé à 3 px d'un bord voisin : posé sur ce bord, guide tracé", () => {
  const r = aimanter({ x: 303, y: 43, largeur: 160, hauteur: 80 }, [voisin], 6);
  expect([r.x, r.y]).toEqual([300, 40]);
  expect(r.guides.some((g) => g.axe === "x" && g.position === 300)).toBe(true);
  expect(r.guides.some((g) => g.axe === "y" && g.position === 40)).toBe(true);
});

test("loin de tout repère : posé sur la grille de 8 px, borné à la page", () => {
  expect(aimanter({ x: 517, y: 203, largeur: 160, hauteur: 80 }, [voisin], 6)).toMatchObject({ x: 520, y: 200 });
  expect(aimanter({ x: 1250, y: 700, largeur: 160, hauteur: 80 }, [], 6)).toMatchObject({ x: 1120, y: 640 });
});

test("un guide par position, étendu à tous les voisins alignés", () => {
  const guides = guidesDe({ x: 100, y: 400, largeur: 100, hauteur: 50 }, [voisin, { x: 100, y: 200, largeur: 60, hauteur: 60 }]);
  const gauche = guides.filter((g) => g.axe === "x" && g.position === 100);
  expect(gauche).toEqual([{ axe: "x", position: 100, debut: 40, fin: 450 }]);
});

test("bord droit étiré : arrêts sur les repères voisins, la grille cède près d'eux", () => {
  const arrets = arretsDeTaille(10, 1, ciblesDe([voisin], "x"), 1280, 6);
  expect(arrets).toContain(90);
  expect(arrets).toContain(290);
  expect(arrets).not.toContain(86);
  expect(arrets).toContain(6);
});

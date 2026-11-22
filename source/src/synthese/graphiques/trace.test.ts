import { expect, test } from "vitest";
import { chemin, cheminAire, melanger, type Point } from "./trace";

const p = (cle: string, x: number, y: number | null): Point => ({ cle, x, y });

test("une valeur absente coupe la courbe", () => {
  expect(chemin([p("a", 0, 10), p("b", 10, null), p("c", 20, 30), p("d", 30, 40)])).toBe("M0.0 10.0M20.0 30.0L30.0 40.0");
  expect(cheminAire([p("a", 0, 10), p("b", 10, 20)], 50)).toBe("M0.0 50.0L0.0 10.0L10.0 20.0L10.0 50.0Z");
});

test("à mi-chemin, un point conservé est entre ses deux places", () => {
  expect(melanger([p("a", 0, 0)], [p("a", 10, 20)], 0.5, 100)).toEqual([p("a", 5, 10)]);
});

test("un point ajouté sort de son voisin, un premier tracé monte du fond", () => {
  expect(melanger([p("a", 0, 10)], [p("a", 0, 10), p("b", 20, 30)], 0, 100)).toEqual([p("a", 0, 10), p("b", 0, 10)]);
  expect(melanger([], [p("a", 0, 10)], 0, 100)).toEqual([p("a", 0, 100)]);
});

test("un point retiré rentre dans son voisin puis disparaît", () => {
  const avant = [p("a", 0, 10), p("b", 10, 30), p("c", 20, 50)], apres = [p("a", 0, 10), p("c", 20, 50)];
  expect(melanger(avant, apres, 0.5, 100)).toEqual([p("a", 0, 10), p("b", 5, 20), p("c", 20, 50)]);
  expect(melanger(avant, apres, 1, 100)).toEqual(apres);
});

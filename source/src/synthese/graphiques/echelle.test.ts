import { expect, test } from "vitest";
import { abreger, graduations, graduationsLisibles, libellesAxe } from "./echelle";

test("un nombre s'abrège en français, trois chiffres significatifs au plus, espace insécable avant l'unité", () => {
  expect(abreger(0)).toBe("0");
  expect(abreger(-0)).toBe("0");
  expect(abreger(950)).toBe("950");
  expect(abreger(12.345)).toBe("12,3");
  expect(abreger(0.125)).toBe("0,125");
  expect(abreger(1000)).toBe("1 k");
  expect(abreger(12400)).toBe("12,4 k");
  expect(abreger(123456)).toBe("123 k");
  expect(abreger(1250000)).toBe("1,25 M");
  expect(abreger(3100000)).toBe("3,1 M");
  expect(abreger(2.5e9)).toBe("2,5 Md");
  expect(abreger(-12400)).toBe("-12,4 k");
});

test("l'unité se choisit après l'arrondi", () => {
  expect(abreger(999.6)).toBe("1 k");
  expect(abreger(999950)).toBe("1 M");
});

test("les graduations sont rondes et couvrent l'intervalle", () => {
  expect(graduations(0, 87)).toEqual([0, 20, 40, 60, 80, 100]);
  expect(graduations(0, 100)).toEqual([0, 20, 40, 60, 80, 100]);
  expect(graduations(0, 1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  expect(graduations(0, 0.3)).toEqual([0, 0.1, 0.2, 0.3]);
  expect(graduations(0, 1234567)).toEqual([0, 250000, 500000, 750000, 1000000, 1250000]);
  expect(graduations(1002000, 1008000)).toEqual([1002000, 1004000, 1006000, 1008000]);
});

test("zéro est une graduation dès que l'intervalle le contient", () => {
  expect(graduations(-35, 120)).toEqual([-50, 0, 50, 100, 150]);
  expect(graduations(-8, -1)).toEqual([-8, -6, -4, -2, 0]);
  expect(graduations(-1200, 0)).toContain(0);
  expect(graduations(-0.3, 0.2)).toEqual([-0.3, -0.2, -0.1, 0, 0.1, 0.2]);
});

test("un intervalle nul est élargi", () => {
  expect(graduations(0, 0)).toEqual([0, 1]);
  const autour = graduations(50, 50);
  expect(autour[0]).toBeLessThan(50);
  expect(autour[autour.length - 1]).toBeGreaterThan(50);
});

test("un axe dont les libellés abrégés se confondent montre les valeurs exactes", () => {
  const exact = (n: number) => String(n);
  expect(libellesAxe([0, 500, 1000], exact)).toEqual(["0", "500", "1 k"]);
  expect(libellesAxe([1002000, 1004000], exact)).toEqual(["1002000", "1004000"]);
});

test("les graduations s'espacent tant que leurs libellés se chevauchent", () => {
  const largeur = (l: string) => l.length * 7;
  expect(graduationsLisibles(0, 5495, 400, largeur, String).valeurs).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000]);
  expect(graduationsLisibles(0, 5495, 150, () => 24, String).valeurs).toEqual([0, 2000, 4000, 6000]);
  expect(graduationsLisibles(-1250, 0, 60, largeur, String).valeurs).toEqual([-2000, 0]);
});

// Unités lues dans un format Excel : un montant en k€ s'abrège en M€, un axe s'écrit sans décimales.
import { expect, test } from "vitest";
import { abregerAvecUnite, sansDecimales, uniteDe } from "./unites";

test("unité écrite en fin de format", () => {
  expect(uniteDe('#,##0.0 "k€"')).toBe("k€");
  expect(uniteDe("#,##0 €;[Red]-#,##0 €")).toBe("€");
  expect(uniteDe("0.0%")).toBe("%");
  expect(uniteDe("General")).toBe("");
});

test("graduations sans décimales, texte entre guillemets intact", () => {
  expect(sansDecimales('#,##0.0 "k€"')).toBe('#,##0 "k€"');
  expect(sansDecimales('0.00 "j. ouvrés"')).toBe('0 "j. ouvrés"');
});

test("montant abrégé dans l'unité monétaire qui lui va", () => {
  expect(abregerAvecUnite(5162.9, "k€")).toBe("5,16\u00a0M€");
  expect(abregerAvecUnite(950, "€")).toBe("950\u00a0€");
  expect(abregerAvecUnite(4536.2, "k€")).toBe("4,54\u00a0M€");
  expect(abregerAvecUnite(1200, "h")).toBe("1\u00a0200\u00a0h");
  expect(abregerAvecUnite(12.5, "j")).toBe("12,5\u00a0j");
});

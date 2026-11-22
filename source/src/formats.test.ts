import { expect, test } from "vitest";
import { dateDeSerie, formater, natureDuFormat, serieDeDate } from "./formats";

test("un nombre s'affiche en français, milliers séparés par une espace insécable", () => {
  expect(formater(1234567.891, "#,##0.00")).toBe("1 234 567,89");
  expect(formater(0.125, "0.0%")).toMatch(/^12,5\s?%$/);
  expect(formater(45945, "dd/mm/yyyy")).toBe("15/10/2025");
});

test("la nature se lit dans le format", () => {
  expect(natureDuFormat("General")).toBe("nombre");
  expect(natureDuFormat("#,##0.00 €")).toBe("nombre");
  expect(natureDuFormat("0.0%")).toBe("taux");
  expect(natureDuFormat("dd/mm/yyyy")).toBe("date");
  expect(natureDuFormat("hh:mm")).toBe("heure");
  expect(natureDuFormat("[h]:mm")).toBe("duree");
  expect(natureDuFormat("@")).toBe("texte");
});

test("série et date se répondent", () => {
  expect(dateDeSerie(45945).toISOString()).toBe("2025-10-15T00:00:00.000Z");
  expect(serieDeDate(new Date(Date.UTC(2025, 9, 15)))).toBe(45945);
});

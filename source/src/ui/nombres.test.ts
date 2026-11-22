// Essais des nombres à l'écran : milliers en espace insécable, vrai signe moins, signe explicite, lecture d'une saisie française.
import { describe, expect, it } from "vitest";
import { formaterNombre, lireNombre } from "./nombres";

describe("formaterNombre", () => {
  it("sépare les milliers par U+00A0, jamais par l'espace fine U+202F", () => {
    expect(formaterNombre(18450)).toBe("18 450");
    expect(formaterNombre(1234567.891, { decimales: 2 })).toBe("1 234 567,89");
  });
  it("écrit le vrai signe moins et, sur demande, le signe plus ; zéro sans signe", () => {
    expect(formaterNombre(-84)).toBe("−84");
    expect(formaterNombre(1250, { signe: true, unite: "k€" })).toBe("+1 250 k€");
    expect(formaterNombre(0, { signe: true })).toBe("0");
  });
});

describe("lireNombre", () => {
  it("lit une saisie à la française, vide = null, illisible = NaN", () => {
    expect(lireNombre("1 234,5")).toBe(1234.5);
    expect(lireNombre("−3")).toBe(-3);
    expect(lireNombre("  ")).toBeNull();
    expect(lireNombre("12,5,3")).toBeNaN();
  });
});

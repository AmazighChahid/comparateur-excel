// Essais des raccourcis écrits à la française : touche « + », signe moins, ponctuation tapée avec Maj ou AltGr sur un clavier AZERTY.
import { describe, expect, it } from "vitest";
import { correspond, morceauxRaccourci, type Frappe } from "./raccourci";

const frappe = (key: string, mods: { ctrl?: boolean; alt?: boolean; maj?: boolean; altGr?: boolean } = {}): Frappe => ({ key, ctrlKey: !!mods.ctrl || !!mods.altGr, metaKey: false, altKey: !!mods.alt || !!mods.altGr, shiftKey: !!mods.maj, getModifierState: (nom: string) => nom === "AltGraph" && !!mods.altGr });

describe("raccourcis", () => {
  it("écrit la touche « + », seule ou après un modificateur", () => {
    expect(morceauxRaccourci("+")).toEqual(["+"]);
    expect(morceauxRaccourci("Ctrl++")).toEqual(["Ctrl", "+"]);
    expect(morceauxRaccourci("Ctrl+Maj+Z")).toEqual(["Ctrl", "Maj", "Z"]);
    expect(morceauxRaccourci("−")).toEqual(["−"]);
  });
  it("reconnaît « + » et « ? » tapés avec Maj (AZERTY), « + » du pavé sans Maj", () => {
    expect(correspond(frappe("+", { maj: true }), "+")).toBe(true);
    expect(correspond(frappe("+"), "+")).toBe(true);
    expect(correspond(frappe("?", { maj: true }), "?")).toBe(true);
    expect(correspond(frappe("+", { ctrl: true }), "+")).toBe(false);
    expect(correspond(frappe("+", { ctrl: true }), "Ctrl++")).toBe(true);
  });
  it("reconnaît « − » sur la touche « - » et la ponctuation tapée avec AltGr", () => {
    expect(correspond(frappe("-"), "−")).toBe(true);
    expect(correspond(frappe("#", { altGr: true }), "#")).toBe(true);
    expect(correspond(frappe(".", { maj: true }), ".")).toBe(true);
    expect(correspond(frappe(",", { ctrl: true }), "Ctrl+,")).toBe(true);
  });
  it("garde Maj significative pour une lettre", () => {
    expect(correspond(frappe("Z", { ctrl: true, maj: true }), "Ctrl+Maj+Z")).toBe(true);
    expect(correspond(frappe("z", { ctrl: true }), "Ctrl+Maj+Z")).toBe(false);
    expect(correspond(frappe("é"), "é")).toBe(true);
  });
});

// Essais du contrôle de bonne forme et de l'échappement des cellules.
import { describe, expect, it } from "vitest";
import { texteCellule, texteRelu, verifierXml } from "./xml";

describe("verifierXml", () => {
  it("accepte un XML bien formé : déclaration, commentaire, attributs, entités, élément vide", () => {
    expect(() => verifierXml("<?xml version=\"1.0\"?>\r\n<!-- note --><a x=\"1&amp;2\" y='&#x41;'><b/>texte &lt; &#233;<c></c></a>", "p")).not.toThrow();
  });

  const fautes: [string, RegExp][] = [["<a><b></a>", /<\/a> ne ferme pas <b>/], ["<a></a><b/>", /second élément racine/], ["<a>&</a>", /« & » non échappé/], ["<a x=\"1\" x=\"2\"/>", /attribut x en double/], ["<a x=1/>", /balise illisible/], ["<a>\u0001</a>", /caractère interdit U\+0001/], ["<a>", /<a> non fermé/], ["texte", /texte hors de l'élément racine/]];
  it.each(fautes)("refuse %j", (xml, motif) => {
    expect(() => verifierXml(xml, "xl/x.xml")).toThrow(motif);
  });
});

describe("texteCellule et texteRelu", () => {
  it("aller-retour, caractères interdits retirés, « _xHHHH_ » littéral protégé", () => {
    const texte = "a < b & \"c\" _x000D_ 😀";
    expect(texteRelu(texteCellule(texte))).toBe(texte);
    expect(texteCellule("x\u0000\uFFFEy\uD800")).toBe("xy");
    expect(texteRelu("_x000D_ &#233;")).toBe("\r é");
  });
});

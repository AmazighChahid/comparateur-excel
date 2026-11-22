// Essais de la recherche de la palette : accents, casse, fautes de frappe, classement, groupes, volume de 5 000 écarts.
import { describe, expect, it } from "vitest";
import { evaluer, motsDe, preparer } from "./recherche";
import { classer, MAXIMUM_PAR_SECTION, preparerTout, type Commande } from "./resultats";

const commande = (id: string, section: Commande["section"], libelle: string, cles?: string, poids?: number): Commande => ({ id, section, libelle, cles, poids, icone: "commande", executer: () => {} });

const CATALOGUE = preparerTout([
  commande("enregistrer", "actions", "Enregistrer la revue", undefined, 100),
  commande("presenter", "actions", "Présenter la revue", undefined, 90),
  commande("annuler", "actions", "Annuler la dernière modification"),
  commande("reglages", "aide", "Ouvrir les préférences", "réglages auteur"),
  commande("cat", "tableaux", "T_CAT"),
  commande("risques", "tableaux", "T_Risques"),
  commande("provisions", "tableaux", "T_Provisions"),
  commande("e1", "ecarts", "ATL-3.1.1 · Engagé", "Code WBS T_CAT"),
  commande("e2", "ecarts", "ATL-3.1 · Engagé", "Code WBS T_CAT"),
  commande("e3", "ecarts", "ATL-1 · Dépensé", "Code WBS T_CAT Rebasage du budget enregistré en comité"),
]);

const premier = (saisie: string) => classer(CATALOGUE, saisie, [])[0]?.elements[0]?.commande.id;

describe("recherche de la palette", () => {
  it("met Enregistrer en tête pour « enr », avant un commentaire qui contient le mot", () => {
    expect(premier("enr")).toBe("enregistrer");
  });
  it("ignore accents et casse", () => {
    expect(premier("PRESENTER")).toBe("presenter");
    expect(premier("préférences")).toBe("reglages");
    expect(evaluer(motsDe("depense"), preparer("ATL-1 · Dépensé"), null)?.passages).toEqual([[8, 15]]);
  });
  it("tolère une faute de frappe légère", () => {
    expect(premier("enregistrr")).toBe("enregistrer");
    expect(premier("presneter")).toBe("presenter");
    expect(premier("risk")).toBe("risques");
  });
  it("trouve un tableau par un début de mot après le soulignement", () => {
    expect(premier("risq")).toBe("risques");
    expect(premier("prov")).toBe("provisions");
  });
  it("trouve un écart par la colonne du pivot et la clé, la clé exacte d'abord", () => {
    const groupes = classer(CATALOGUE, "wbs 3.1", []);
    expect(groupes[0].section).toBe("ecarts");
    expect(groupes[0].elements.map((t) => t.commande.id)).toEqual(["e2", "e1"]);
    expect(premier("wbs 3.1.1")).toBe("e1");
  });
  it("cherche aussi dans les mots-clés, sans surligner le libellé", () => {
    const groupes = classer(CATALOGUE, "rebasage", []);
    expect(groupes[0].elements[0].commande.id).toBe("e3");
    expect(groupes[0].elements[0].passages).toEqual([]);
  });
  it("sous-suite par débuts de mots : « tri » trouve « T_Risques », « enr » ne trouve pas « engagé »", () => {
    expect(evaluer(motsDe("tri"), preparer("T_Risques"), null)).not.toBeNull();
    expect(evaluer(motsDe("enr"), preparer("ATL-3.1 · Engagé"), null)).toBeNull();
  });
  it("écarte une commande dont un mot manque", () => {
    expect(classer(CATALOGUE, "risq zzz", [])).toEqual([]);
  });
  it("sans saisie : récentes d'abord, puis les actions par poids, sans écarts", () => {
    const groupes = classer(CATALOGUE, "", ["cat", "inconnue"]);
    expect(groupes.map((g) => g.section)).toEqual(["recentes", "actions", "tableaux", "aide"]);
    expect(groupes[0].elements.map((t) => t.commande.id)).toEqual(["cat"]);
    expect(groupes[1].elements[0].commande.id).toBe("enregistrer");
  });
  it("cherche dans 5 000 écarts en moins de 100 ms et en affiche 50 au plus par section", () => {
    const volume = preparerTout(Array.from({ length: 5000 }, (_, i) => commande(`v${i}`, "ecarts", `LOT-${Math.floor(i / 20)}.${i % 20} · Colonne ${i % 25}`, `Code lot T_Volume commentaire numéro ${i}`)));
    const debut = performance.now();
    const groupes = classer(volume, "lot 12", []);
    const duree = performance.now() - debut;
    expect(groupes[0].elements.length).toBe(MAXIMUM_PAR_SECTION);
    expect(groupes[0].total).toBeGreaterThan(MAXIMUM_PAR_SECTION);
    expect(groupes[0].elements[0].commande.libelle).toMatch(/[-.]12[ .]/);
    expect(duree).toBeLessThan(100);
  });
});

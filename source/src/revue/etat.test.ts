// Essais de l'état de la revue : création, version suivante, fil, statut, JSON.
import { describe, expect, it } from "vitest";
import { depuisJson, fil, nouvelleRevue, statutDe, suiviDe, versionSuivante, versJson } from "./index";
import { AOUT, COMPARAISON, NOVEMBRE, OCTOBRE, revueEssai, SEPTEMBRE } from "./essai-revue";

describe("nouvelleRevue", () => {
  it("rend une revue vide de format 1, titrée du libellé du principal, avec une page « Synthèse » vide", () => {
    const r = nouvelleRevue(OCTOBRE, "J. B.");
    expect(r).toMatchObject({ format: 1, titre: "Octobre", auteur: "J. B.", enregistree: null, principal: OCTOBRE, versions: [], comparaisons: [], commentaires: [] });
    expect(r.pages).toEqual([{ id: expect.any(String), nom: "Synthèse", widgets: [] }]);
  });
});

describe("versionSuivante", () => {
  const avant = revueEssai();
  const apres = versionSuivante(avant, NOVEMBRE);

  it("fait de l'ancien principal la première version comparée", () => {
    expect(apres.principal).toEqual(NOVEMBRE);
    expect(apres.versions).toEqual([OCTOBRE, SEPTEMBRE, AOUT]);
  });

  it("garde commentaires, pages, tableau, pivot, réglages et zoom ; remet à neuf correspondances, groupes, annotations, enregistrement", () => {
    expect(apres.commentaires).toEqual(avant.commentaires);
    expect(apres.pages).toEqual(avant.pages);
    const c = apres.comparaisons[0];
    expect([c.id, c.tableau, c.pivot, c.reglages, c.affichage.zoom, c.affichage.ecartsSeuls]).toEqual([COMPARAISON.id, COMPARAISON.tableau, COMPARAISON.pivot, COMPARAISON.reglages, 1.25, true]);
    expect([c.parVersion, c.affichage.groupes, c.annotations, apres.enregistree]).toEqual([{}, null, [], null]);
  });

  it("rend antérieurs tous les commentaires : plus aucun statut courant", () => {
    expect(statutDe(apres, "c1", "v10", "1.1", "CAT")).toBe("aJustifier");
    expect(apres.commentaires.every((c) => c.periode !== apres.principal.id)).toBe(true);
  });

  it("garde un titre choisi, fait suivre un titre resté au libellé du principal", () => {
    expect(apres.titre).toBe("Revue ATLAS");
    expect(versionSuivante(nouvelleRevue(OCTOBRE, "x"), NOVEMBRE).titre).toBe("Novembre");
  });

  it("ne modifie pas la revue d'origine", () => {
    expect(avant).toEqual(revueEssai());
  });
});

describe("fil et statutDe", () => {
  const r = revueEssai();

  it("fil : commentaires de l'ancre, courants et antérieurs, du plus récent au plus ancien", () => {
    expect(fil(r, "c1", "1.1", "CAT").map((c) => c.id)).toEqual(["k2", "k1", "k5"]);
    expect(fil(r, "c1", "1.4", null).map((c) => c.id)).toEqual(["k3"]);
    expect(fil(r, "c1", "1.4", "CAT")).toEqual([]);
  });

  it("statutDe : statut du commentaire courant le plus récent pour la version ; à justifier sans commentaire", () => {
    expect(statutDe(r, "c1", "v09", "1.1", "CAT")).toBe("justifie");
    expect(statutDe(r, "c1", "v09", "1.4", null)).toBe("justifie");
    expect(statutDe(r, "c1", "v08", "1.1", "CAT")).toBe("aJustifier");
    expect(statutDe(r, "c1", "v09", "1.3", null)).toBe("aJustifier");
  });

  it("suiviDe : drapeau du commentaire courant, faux sans commentaire ou pour un antérieur", () => {
    expect([suiviDe(r, "c1", "v09", "1.1", "CAT"), suiviDe(r, "c1", "v09", "1.4", null), suiviDe(r, "c1", "v09", "1.3", null), suiviDe(r, "c1", "v08", "1.1", "CAT")]).toEqual([true, false, false, false]);
  });
});

describe("versJson et depuisJson", () => {
  it("aller-retour à l'identique, JSON indenté", () => {
    const texte = versJson(revueEssai());
    expect(texte).toContain("\n  \"format\": 1,");
    expect(depuisJson(texte)).toEqual(revueEssai());
  });

  it("dit ce qui manque à un texte qui n'est pas une revue de format 1", () => {
    expect(() => depuisJson("{\"format\": 2, \"titre\": \"x\"}")).toThrow(/champ « format » invalide.*champ « auteur » absent/);
    expect(() => depuisJson("[1, 2]")).toThrow(/pas un objet JSON/);
    expect(() => depuisJson(versJson(revueEssai()).slice(0, 500))).toThrow(/JSON tronqué ou invalide/);
  });

  it("revue enregistrée avec l'ancien statut « à suivre » : drapeau posé, justifiée si le texte n'est pas vide ; « justifié » sans texte = accepté", () => {
    const base = revueEssai();
    // Commentaire tel qu'enregistré avant le drapeau : ni `suivi` ni `accepte`.
    const ancien = (texte: string, statut: string) => ({ ...Object.fromEntries(Object.entries(base.commentaires[0]).filter(([k]) => k !== "suivi" && k !== "accepte")), texte, statut });
    const texte = JSON.stringify({ ...base, commentaires: [ancien("Relancé", "aSuivre"), ancien("", "aSuivre"), ancien("", "justifie"), ancien("Vu", "justifie"), ancien("", "aJustifier")] });
    expect(depuisJson(texte).commentaires.map((c) => [c.statut, c.suivi, c.accepte])).toEqual([["justifie", true, false], ["aJustifier", true, false], ["justifie", false, true], ["justifie", false, false], ["aJustifier", false, false]]);
  });

  it("noms de colonnes bruts d'une revue ancienne (« CàT _x000a_(M€ courants) ») : ramenés à la règle du module lecture partout, rien de perdu", () => {
    const brut = "CàT _x000a_(M€ courants)", net = "CàT (M€ courants)";
    const base = revueEssai();
    const c = base.comparaisons[0];
    const ancienne = { ...base, comparaisons: [{ ...c, pivot: [brut], reglages: { [brut]: c.reglages.CAT }, parVersion: { v09: { tableau: "T_CAT", correspondance: { liens: [{ principale: brut, comparee: "CàT _x000A_(M€ courants)", ignoree: false, confiance: "exacte" as const }], orphelines: [brut] } } }, affichage: { ...c.affichage, groupes: { lignes: [], colonnes: [brut] }, tri: { colonne: brut, sens: "croissant" as const }, filtres: { [brut]: ["1"] } }, annotations: [{ ...c.annotations[0], colonne: brut }] }], commentaires: base.commentaires.map((m) => ({ ...m, colonne: m.colonne && brut })), pages: [{ ...base.pages[0], widgets: [{ ...base.pages[0].widgets[0], reglages: { colonne: brut, regroupement: brut, colonnes: JSON.stringify([brut, "Lot"]) } }] }] };
    const relue = depuisJson(versJson(ancienne));
    const r = relue.comparaisons[0];
    expect([r.pivot, Object.keys(r.reglages), r.parVersion.v09.correspondance.liens[0].principale, r.parVersion.v09.correspondance.liens[0].comparee, r.parVersion.v09.correspondance.orphelines, r.affichage.groupes?.colonnes, r.affichage.tri?.colonne, Object.keys(r.affichage.filtres ?? {}), r.annotations[0].colonne]).toEqual([[net], [net], net, net, [net], [net], net, [net], net]);
    expect(relue.commentaires.map((m) => m.colonne)).toEqual(base.commentaires.map((m) => m.colonne && net));
    expect(relue.pages[0].widgets[0].reglages).toEqual({ colonne: net, regroupement: net, colonnes: JSON.stringify([net, "Lot"]) });
    expect(r.reglages[net]).toEqual(c.reglages.CAT);
  });
});


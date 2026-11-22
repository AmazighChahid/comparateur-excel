// Classeur à structure protégée, dossier avec droit d'écriture : la revue s'enregistre dans « <nom>.revue.json » du dossier, et la fiche du classeur la rouvre.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { candidatsPivot, proposerCorrespondance, proposerReglages } from "../comparaison";
import { lireTableau } from "../lecture";
import { depuisJson, ecrireRevue, lireRevue, nouvelleRevue } from "../revue";
import type { Dossier, Revue, VersionRef } from "../types";
import { cleTableau } from "./contrat";
import type { Interne } from "./interne";
import { creerParcours } from "./parcours";
import { revueDuClasseur } from "./revues";

const EXEMPLE = join(process.env.COMPARATEUR_PROJET ?? "", "essais", "jeu-essai");
// Principal et comparé pris parmi les classeurs du jeu d'essai qui ne portent pas déjà une revue (celui d'octobre en porte une depuis la démonstration du 19/11).
const OCTOBRE = "Suivi coûts projet ATLAS - 2026-09.xlsx";
const SEPTEMBRE = "Suivi coûts projet ATLAS - 2026-08.xlsx";
const JSON_OCTOBRE = "Suivi coûts projet ATLAS - 2026-09.revue.json";

const VIDE: Interne = { dossier: null, entrees: [], revue: null, ecran: "revue", vue: "tableau", presentation: false, comparaison: null, version: null, cible: null, enregistrement: "brouillon", lectureSeule: false, palette: false, passe: [], futur: [], tableaux: {}, lus: null, chargement: null, question: null, incident: null, montage: null };

/** Même classeur, structure protégée (Révision > Protéger le classeur). */
function proteger(octets: Uint8Array): Uint8Array {
  const parties = unzipSync(octets);
  parties["xl/workbook.xml"] = strToU8(strFromU8(parties["xl/workbook.xml"]).replace("<sheets>", "<workbookProtection lockStructure=\"1\"/><sheets>"));
  return zipSync(parties);
}

describe("structure protégée (etat/sauvegarde.ts, etat/revues.ts)", () => {
  it("avec le droit d'écriture, la revue va dans « <nom>.revue.json » du dossier, l'état est enregistré, et la fiche du classeur la rouvre", async () => {
    const fichiers = new Map<string, Uint8Array>([[OCTOBRE, proteger(new Uint8Array(readFileSync(join(EXEMPLE, OCTOBRE))))], [SEPTEMBRE, new Uint8Array(readFileSync(join(EXEMPLE, SEPTEMBRE)))]]);
    const ecrits: string[] = [];
    const dossier: Dossier = { libelle: "Essai", mode: "choix", lister: async () => [...fichiers.keys()].map((nom) => ({ nom, taille: fichiers.get(nom)?.length ?? 0, modifie: 0 })), lire: async (nom) => { const o = fichiers.get(nom); if (!o) throw new Error(`« ${nom} » absent`); return o; }, ecrire: async (nom, octets) => { ecrits.push(nom); fichiers.set(nom, octets); } };
    let etat: Interne = { ...VIDE, dossier };
    const messages: string[] = [];
    const parcours = creerParcours({ lire: () => etat, poser: (maj) => { etat = maj(etat); }, dire: (texte) => messages.push(texte), modifierRevue: () => undefined, brouillon: () => undefined });
    const principal = await parcours.lireClasseur(OCTOBRE), comparee = await parcours.lireClasseur(SEPTEMBRE);
    const p = lireTableau(principal, "T_CAT"), c = lireTableau(comparee, "T_CAT");
    const correspondance = proposerCorrespondance(p, c);
    const pivot = candidatsPivot(p, c, correspondance)[0].colonnes;
    const octobre: VersionRef = { id: "v10", classeur: OCTOBRE, libelle: "Octobre 2026", regle: null };
    const septembre: VersionRef = { id: "v09", classeur: SEPTEMBRE, libelle: "Septembre 2026", regle: null };
    const revue: Revue = { ...nouvelleRevue(octobre, "Essai"), versions: [septembre], comparaisons: [{ id: "c1", tableau: "T_CAT", pivot, parVersion: { v09: { tableau: "T_CAT", correspondance } }, reglages: proposerReglages(p, pivot), affichage: { zoom: 1, ecartsSeuls: false, supprimeesMasquees: false, fidele: false, groupes: null }, annotations: [] }] };
    etat = { ...etat, revue, tableaux: { [cleTableau(OCTOBRE, "T_CAT")]: p, [cleTableau(SEPTEMBRE, "T_CAT")]: c }, lus: principal.octets, comparaison: "c1", version: "v09" };

    await parcours.enregistrer();

    expect(ecrits).toEqual([JSON_OCTOBRE]);
    expect(lireRevue(fichiers.get(OCTOBRE) ?? new Uint8Array())).toBeNull();
    const ecrite = depuisJson(strFromU8(fichiers.get(JSON_OCTOBRE) ?? new Uint8Array()));
    expect({ etat: etat.enregistrement, incident: etat.incident, date: etat.revue?.enregistree }).toEqual({ etat: "propre", incident: null, date: ecrite.enregistree });
    expect(messages.some((m) => m.includes("ne peut pas recevoir la revue") && m.includes(JSON_OCTOBRE))).toBe(true);

    const trouvee = await revueDuClasseur(OCTOBRE, fichiers.get(OCTOBRE) ?? new Uint8Array(), await dossier.lister(), dossier.lire);
    expect({ source: trouvee?.source, date: trouvee?.revue.enregistree, autre: trouvee?.autre }).toEqual({ source: JSON_OCTOBRE, date: ecrite.enregistree, autre: null });
  });

  it("revue dans le classeur et dans son « .revue.json » : la plus récente est proposée, l'autre mentionnée", async () => {
    const octets = new Uint8Array(readFileSync(join(EXEMPLE, OCTOBRE)));
    const base = nouvelleRevue({ id: "v10", classeur: OCTOBRE, libelle: "Octobre 2026", regle: null }, "Essai");
    const ancienne = { ...base, titre: "Dans le classeur", enregistree: "2026-11-01T10:00:00.000Z" };
    const recente = { ...base, titre: "À côté", enregistree: "2026-11-02T10:00:00.000Z" };
    const avecRevue = ecrireRevue(octets, ancienne, []);
    const json = strToU8(JSON.stringify(recente));
    const trouvee = await revueDuClasseur(OCTOBRE, avecRevue, [{ nom: OCTOBRE, taille: 0, modifie: 0 }, { nom: JSON_OCTOBRE, taille: 0, modifie: 0 }], async () => json);
    expect({ titre: trouvee?.revue.titre, source: trouvee?.source, autre: trouvee?.autre }).toEqual({ titre: "À côté", source: JSON_OCTOBRE, autre: { source: OCTOBRE, enregistree: "2026-11-01T10:00:00.000Z" } });
  });
});

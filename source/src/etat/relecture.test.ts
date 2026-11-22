// Relecture de l'interface (revue de code) : l'enregistrement par le parcours de l'état, sur le jeu d'essai ; chaque essai pose la règle attendue et échoue tant que le défaut demeure.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { candidatsPivot, proposerCorrespondance, proposerReglages } from "../comparaison";
import { lireTableau } from "../lecture";
import { lireRevue, nouvelleRevue } from "../revue";
import type { Commentaire, Dossier, Revue, VersionRef } from "../types";
import { cleTableau } from "./contrat";
import type { Interne } from "./interne";
import { creerParcours } from "./parcours";

const EXEMPLE = join(process.env.COMPARATEUR_PROJET ?? "", "essais", "jeu-essai");
const OCTOBRE = "Suivi coûts projet ATLAS - 2026-10.xlsx";
const SEPTEMBRE = "Suivi coûts projet ATLAS - 2026-09.xlsx";

const VIDE: Interne = { dossier: null, entrees: [], revue: null, ecran: "revue", vue: "tableau", presentation: false, comparaison: null, version: null, cible: null, enregistrement: "brouillon", lectureSeule: false, palette: false, passe: [], futur: [], tableaux: {}, lus: null, chargement: null, question: null, incident: null, montage: null };

const commentaire = (id: string, cle: string, principal: VersionRef, version: VersionRef): Commentaire => ({ id, comparaison: "c1", cle, colonne: "CAT", periode: principal.id, version: version.id, libellePrincipal: principal.libelle, libelleVersion: version.libelle, avant: null, apres: null, ecart: null, texte: `Essai ${id}`, cause: null, statut: "justifie", suivi: false, accepte: false, auteur: "Relecture", date: "2026-11-18T10:00:00.000Z" });

/** Session de revue ouverte sur T_CAT d'octobre face à septembre, dans un dossier en mémoire ; `ecrire` null = dossier lu par son chemin, sans droit d'écriture. */
async function session(ecriture: "permise" | "absente", pendantEcriture?: (poser: (maj: (e: Interne) => Interne) => void) => void) {
  const fichiers = new Map<string, Uint8Array>([OCTOBRE, SEPTEMBRE].map((nom) => [nom, new Uint8Array(readFileSync(join(EXEMPLE, nom)))]));
  const brouillons: string[] = [];
  let etat: Interne = VIDE;
  const poser = (maj: (e: Interne) => Interne) => { etat = maj(etat); };
  const ecrire = async (nom: string, octets: Uint8Array) => {
    pendantEcriture?.(poser);
    fichiers.set(nom, octets);
  };
  const dossier: Dossier = { libelle: "Essai", mode: "choix", lister: async () => [...fichiers.keys()].map((nom) => ({ nom, taille: fichiers.get(nom)?.length ?? 0, modifie: 0 })), lire: async (nom) => { const octets = fichiers.get(nom); if (!octets) throw new Error(`« ${nom} » absent`); return octets; }, ecrire: ecriture === "permise" ? ecrire : null };
  etat = { ...etat, dossier };
  const parcours = creerParcours({ lire: () => etat, poser, dire: () => 0, modifierRevue: () => undefined, brouillon: (quand) => { brouillons.push(quand); } });
  const principal = await parcours.lireClasseur(OCTOBRE);
  const comparee = await parcours.lireClasseur(SEPTEMBRE);
  const p = lireTableau(principal, "T_CAT"), c = lireTableau(comparee, "T_CAT");
  const correspondance = proposerCorrespondance(p, c);
  const pivot = candidatsPivot(p, c, correspondance)[0].colonnes;
  const octobre: VersionRef = { id: "v10", classeur: OCTOBRE, libelle: "Octobre 2026", regle: null };
  const septembre: VersionRef = { id: "v09", classeur: SEPTEMBRE, libelle: "Septembre 2026", regle: null };
  const revue: Revue = { ...nouvelleRevue(octobre, "Relecture"), versions: [septembre], comparaisons: [{ id: "c1", tableau: "T_CAT", pivot, parVersion: { v09: { tableau: "T_CAT", correspondance } }, reglages: proposerReglages(p, pivot), affichage: { zoom: 1, ecartsSeuls: false, supprimeesMasquees: false, fidele: false, groupes: null }, annotations: [] }], commentaires: [commentaire("m1", "atl-1", octobre, septembre)] };
  // Un pas d'annulation avant l'enregistrement : la revue sans son commentaire.
  etat = { ...etat, revue, passe: [{ ...revue, commentaires: [] }], tableaux: { [cleTableau(OCTOBRE, "T_CAT")]: p, [cleTableau(SEPTEMBRE, "T_CAT")]: c }, lus: principal.octets, comparaison: "c1", version: "v09" };
  return { parcours, fichiers, brouillons, lire: () => etat, octobre, septembre };
}

describe("enregistrement de la revue (etat/parcours.ts)", () => {
  it("après l'enregistrement, le classeur relu par le parcours porte la revue écrite (cache des classeurs ouverts)", async () => {
    const s = await session("permise");
    await s.parcours.enregistrer();
    expect(s.lire().enregistrement).toBe("propre");
    expect(lireRevue(s.fichiers.get(OCTOBRE) ?? new Uint8Array())).not.toBeNull();
    // Le montage (Montage.tsx) relit la revue que porte la référence par lireClasseur : il doit voir celle qui vient d'être écrite.
    const relu = await s.parcours.lireClasseur(OCTOBRE);
    expect(lireRevue(relu.octets)?.commentaires.length ?? 0).toBe(1);
  });

  it("une modification faite pendant l'écriture n'est pas marquée « propre » sans avoir été écrite", async () => {
    // Même transformation que Fournisseur.remplacer (Fournisseur.tsx:57) : la revue change, l'état « enCours » est gardé.
    const s = await session("permise", (poser) => poser((e) => (e.revue ? { ...e, revue: { ...e.revue, commentaires: [...e.revue.commentaires, commentaire("m2", "atl-2", e.revue.principal, e.revue.versions[0])] }, enregistrement: e.enregistrement === "enCours" ? "enCours" : "brouillon" } : e)));
    await s.parcours.enregistrer();
    const ecrite = lireRevue(s.fichiers.get(OCTOBRE) ?? new Uint8Array());
    const enMemoire = s.lire().revue?.commentaires.length;
    expect({ etat: s.lire().enregistrement, brouillonAnnule: s.brouillons.includes("annuler"), ecrits: ecrite?.commentaires.length, enMemoire }).toEqual({ etat: "brouillon", brouillonAnnule: false, ecrits: 1, enMemoire: 2 });
  });

  it("après l'enregistrement, Ctrl+Z ne rend pas une revue datée d'avant (le brouillon serait écarté à la réouverture)", async () => {
    const s = await session("permise");
    await s.parcours.enregistrer();
    const ecrite = lireRevue(s.fichiers.get(OCTOBRE) ?? new Uint8Array());
    // Fournisseur.annuler rend `passe.at(-1)` telle quelle ; l'accueil (accueil/Revues.tsx) ne propose un brouillon que si sa date d'enregistrement est celle du classeur.
    expect(s.lire().passe.at(-1)?.enregistree).toBe(ecrite?.enregistree);
  });

  it("sans droit d'écriture, la revue en mémoire porte la date du classeur complété proposé au téléchargement", async () => {
    const s = await session("absente");
    await s.parcours.enregistrer();
    const replis = s.lire().incident?.replis;
    expect(replis?.octets).toBeTruthy();
    const telechargee = lireRevue(replis?.octets ?? new Uint8Array());
    expect(s.lire().revue?.enregistree).toBe(telechargee?.enregistree);
  });
});

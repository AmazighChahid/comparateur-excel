// Essais des segments : tuiles tirées des cellules (dates regroupées par année, trimestre, mois ; catégories dans leur ordre), état d'une tuile, effet d'un clic et d'un Ctrl+clic, nombres de lignes, résumé replié.
import { describe, expect, test } from "vitest";
import type { Affichage, CelluleLue, Nature, StyleCellule } from "../../types";
import type { LigneAffichee } from "../tableau";
import { serieDe } from "../tableau/regles";
import { apresClic, basculerSegment, comptesParTexte, compteTuile, etatTuile, poserTextes, resumeSegment, tuilesDe } from "./modele";

const style: StyleCellule = { police: null, taille: null, gras: false, italique: false, souligne: false, barre: false, couleur: null, fond: null, bordures: { haut: null, droite: null, bas: null, gauche: null }, alignH: "auto", alignV: "bas", renvoi: false, retrait: 0 };
const cellule = (valeur: CelluleLue["valeur"], nature: Nature, texte: string): CelluleLue => ({ valeur, nature, texte, format: "General", formule: null, lien: null, note: null, style, mfc: null });
const date = (iso: string) => cellule({ t: "nombre", v: serieDe(iso) }, "date", `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`);
const texte = (v: string) => cellule({ t: "texte", v }, "texte", v);
const ligne = (cle: string, cellules: (CelluleLue | null)[]): LigneAffichee => ({ cle, numero: null, hauteur: 19, niveau: 0, masquee: false, ton: "normale", cellules });

// Colonne 0 : fins prévues ; colonne 1 : statut.
const LIGNES = [
  ligne("a", [date("2026-11-03"), texte("En cours")]),
  ligne("b", [date("2026-11-20"), texte("Terminé")]),
  ligne("c", [date("2026-12-15"), texte("En cours")]),
  ligne("d", [date("2027-02-01"), texte("En retard")]),
  ligne("e", [null, texte("En cours")]),
  ligne("f", [texte("à définir"), texte("Terminé")]),
];

describe("tuiles d'une colonne", () => {
  test("dates regroupées par mois (défaut), trimestre, année ; textes des cellules du groupe ; cellules sans date après, vides en dernier", () => {
    expect(tuilesDe(LIGNES, 0, "mois", []).map((t) => [t.libelle, t.textes])).toEqual([["nov. 2026", ["03/11/2026", "20/11/2026"]], ["déc. 2026", ["15/12/2026"]], ["févr. 2027", ["01/02/2027"]], ["à définir", ["à définir"]], ["(Vides)", [""]]]);
    expect(tuilesDe(LIGNES, 0, "trimestre", []).map((t) => t.libelle)).toEqual(["T4 2026", "T1 2027", "à définir", "(Vides)"]);
    expect(tuilesDe(LIGNES, 0, "annee", []).map((t) => [t.libelle, t.textes.length])).toEqual([["2026", 3], ["2027", 1], ["à définir", 1], ["(Vides)", 1]]);
  });
  test("autre colonne : une tuile par texte, ordre d'Excel, ou ordre réglé d'une catégorie", () => {
    expect(tuilesDe(LIGNES, 1, null, []).map((t) => t.cle)).toEqual(["En cours", "En retard", "Terminé"]);
    expect(tuilesDe(LIGNES, 1, null, ["Terminé", "En cours", "En retard"]).map((t) => t.cle)).toEqual(["Terminé", "En cours", "En retard"]);
  });
});

describe("état et clics", () => {
  const tuiles = tuilesDe(LIGNES, 1, null, []);
  const [enCours, enRetard, termine] = tuiles;
  const mois = tuilesDe(LIGNES, 0, "mois", []);
  test("sans filtre, toutes les tuiles sont retenues ; un groupe à moitié retenu est partiel", () => {
    expect(tuiles.map((t) => etatTuile(t, null))).toEqual(["oui", "oui", "oui"]);
    expect(tuiles.map((t) => etatTuile(t, new Set(["Terminé"])))).toEqual(["non", "non", "oui"]);
    expect(etatTuile(mois[0], new Set(["20/11/2026"]))).toBe("partiel");
  });
  test("clic : cette valeur seule ; clic sur la seule retenue : filtre effacé", () => {
    expect(apresClic(termine, tuiles, null, false)).toEqual(new Set(["Terminé"]));
    expect(apresClic(enCours, tuiles, new Set(["Terminé"]), false)).toEqual(new Set(["En cours"]));
    expect(apresClic(termine, tuiles, new Set(["Terminé"]), false)).toBeNull();
    expect(apresClic(termine, tuiles, new Set(["Terminé", "En cours"]), false)).toEqual(new Set(["Terminé"]));
  });
  test("Ctrl+clic : ajoute ou retire ; tout retenu ou plus rien : filtre effacé", () => {
    expect(apresClic(enCours, tuiles, new Set(["Terminé"]), true)).toEqual(new Set(["Terminé", "En cours"]));
    expect(apresClic(termine, tuiles, new Set(["Terminé", "En cours"]), true)).toEqual(new Set(["En cours"]));
    expect(apresClic(enRetard, tuiles, null, true)).toEqual(new Set(["En cours", "Terminé"]));
    expect(apresClic(enRetard, tuiles, new Set(["Terminé", "En cours"]), true)).toBeNull();
    expect(apresClic(termine, tuiles, new Set(["Terminé"]), true)).toBeNull();
  });
  test("clic sur un groupe de dates : tous les textes de ses cellules", () => {
    expect(apresClic(mois[0], mois, null, false)).toEqual(new Set(["03/11/2026", "20/11/2026"]));
    expect(apresClic(mois[1], mois, new Set(["03/11/2026", "20/11/2026"]), true)).toEqual(new Set(["03/11/2026", "20/11/2026", "15/12/2026"]));
  });
});

describe("nombres et résumé", () => {
  test("lignes d'une tuile parmi celles qui passent les autres filtres ; tuile sans ligne à zéro", () => {
    const comptes = comptesParTexte(LIGNES, [0, 1, 2], 1);
    const tuiles = tuilesDe(LIGNES, 1, null, []);
    expect(tuiles.map((t) => compteTuile(t, comptes))).toEqual([2, 0, 1]);
    const mois = tuilesDe(LIGNES, 0, "mois", []);
    expect(mois.map((t) => compteTuile(t, comptesParTexte(LIGNES, [0, 1, 2, 3, 4, 5], 0)))).toEqual([2, 1, 1, 1, 1]);
  });
  test("résumé replié : tout, une valeur, n valeurs", () => {
    const tuiles = tuilesDe(LIGNES, 1, null, []);
    expect(resumeSegment(tuiles, null)).toBe("tout");
    expect(resumeSegment(tuiles, new Set(["Terminé"]))).toBe("Terminé");
    expect(resumeSegment(tuiles, new Set(["Terminé", "En cours"]))).toBe("2 valeurs");
  });
  test("segment ajouté au bout, ou retiré", () => {
    expect(basculerSegment([{ colonne: "Statut" }], "Fin")).toEqual([{ colonne: "Statut" }, { colonne: "Fin" }]);
    expect(basculerSegment([{ colonne: "Statut" }, { colonne: "Fin", niveau: "annee" }], "Statut")).toEqual([{ colonne: "Fin", niveau: "annee" }]);
  });
});

test("le segment écrit le filtre de textes de la colonne et lui ôte sa règle ; les autres colonnes gardent les leurs", () => {
  const a: Affichage = { zoom: 1, ecartsSeuls: false, supprimeesMasquees: false, fidele: false, groupes: null, filtres: { Statut: ["Terminé"] }, regles: { Fin: { op: "periode", unite: "mois", decalage: 0 }, Montant: { op: "superieur", valeur: 10 } } };
  expect(poserTextes(a, "Fin", new Set(["03/11/2026"]))).toEqual({ filtres: { Statut: ["Terminé"], Fin: ["03/11/2026"] }, regles: { Montant: { op: "superieur", valeur: 10 } } });
  expect(poserTextes(a, "Statut", null)).toEqual({ filtres: {}, regles: a.regles });
});

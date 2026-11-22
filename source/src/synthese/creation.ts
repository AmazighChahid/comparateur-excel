// Création des widgets : source proposée d'après la revue (tableau et version affichés, colonne qui porte le plus d'écarts), compositions prêtes à poser sur une page vide.
import { nouvelId } from "../etat";
import type { SorteWidget, Widget } from "../types";
import { lignesSommables } from "../comparaison";
import type { Contexte } from "./donnees";
import { FICHES, PAGE, type Plat } from "./modele";

/** Tableau et version de départ : ceux affichés dans la revue, sinon les premiers. */
export interface Depart { comparaison: string | null; version: string | null }

/** Source proposée : colonne numérique aux écarts significatifs les plus nombreux, regroupement par la première colonne de texte à 2 à 12 valeurs sur les lignes sommables. */
export function sourceProposee(ctx: Contexte, depart: Depart): Plat {
  const c = ctx.comparaisons.find((x) => x.comparaison.id === depart.comparaison) ?? ctx.comparaisons[0];
  if (!c) return {};
  const v = c.versions.find((x) => x.ref.id === depart.version) ?? c.versions[0];
  const numeriques = c.principale.colonnes.filter((col) => c.comparaison.reglages[col.nom]?.type === "nombre").map((col) => col.nom);
  const compte = (nom: string) => v?.resultat.ecarts.filter((e) => e.colonne === nom && e.significatif).length ?? 0;
  const colonne = [...numeriques].sort((a, b) => compte(b) - compte(a))[0] ?? "";
  const lignes = lignesSommables(c.principale);
  const regroupement = c.principale.colonnes.find((col, j) => {
    const type = c.comparaison.reglages[col.nom]?.type;
    if (c.comparaison.pivot.includes(col.nom) || (type !== "texte" && type !== "categorie")) return false;
    const valeurs = new Set(lignes.map((i) => c.principale.lignes[i].cellules[j].texte.trim()).filter(Boolean));
    return valeurs.size >= 2 && valeurs.size <= 12;
  })?.nom ?? "";
  return { comparaison: c.comparaison.id, version: v?.ref.id ?? "", colonne, regroupement };
}

/** Widget neuf de la sorte, à la position donnée (coin haut gauche, en px de la page), borné à la page. */
export function nouveauWidget(sorte: SorteWidget, x: number, y: number, ctx: Contexte, depart: Depart, reglages: Plat = {}): Widget {
  const fiche = FICHES[sorte];
  const source = fiche.donnees ? sourceProposee(ctx, depart) : {};
  return { id: nouvelId("w"), sorte, x: Math.min(Math.max(0, x), PAGE.largeur - fiche.largeur), y: Math.min(Math.max(0, y), PAGE.hauteur - fiche.hauteur), largeur: fiche.largeur, hauteur: fiche.hauteur, reglages: { ...source, ...reglages } };
}

export interface Composition { id: string; titre: string; detail: string; widgets: (ctx: Contexte, depart: Depart) => Widget[] }

/** Widget d'une composition : sorte, rectangle en px de la page, réglages propres. */
function place(sorte: SorteWidget, x: number, y: number, largeur: number, hauteur: number, ctx: Contexte, depart: Depart, reglages: Plat = {}): Widget {
  return { ...nouveauWidget(sorte, x, y, ctx, depart, reglages), x, y, largeur, hauteur };
}

const titre = (texte: string, ctx: Contexte, depart: Depart) => place("texte", 48, 32, 880, 56, ctx, depart, { texte, taille: 30, graisse: "forte" });
const sousTitre = (ctx: Contexte, depart: Depart) => {
  const c = ctx.comparaisons.find((x) => x.comparaison.id === depart.comparaison) ?? ctx.comparaisons[0];
  const v = c?.versions.find((x) => x.ref.id === depart.version) ?? c?.versions[0];
  return place("texte", 48, 88, 880, 32, ctx, depart, { texte: `${c?.comparaison.tableau ?? ""} · ${ctx.revue.principal.libelle} face à ${v?.ref.libelle ?? "la version comparée"}`, taille: 15, graisse: "normale", couleur: "encre-2" });
};

export const COMPOSITIONS: Composition[] = [
  {
    id: "ecarts", titre: "Synthèse des écarts", detail: "Indicateurs, pont et principaux écarts",
    widgets: (ctx, d) => [titre("Synthèse des écarts", ctx, d), sousTitre(ctx, d), place("indicateur", 48, 144, 280, 160, ctx, d), place("jauge", 48, 320, 280, 224, ctx, d), place("pont", 344, 144, 488, 400, ctx, d), place("principaux", 848, 144, 384, 400, ctx, d), place("forme", 48, 584, 1184, 8, ctx, d, { forme: "trait", couleur: "marque", epaisseur: 3 })],
  },
  {
    id: "tendance", titre: "Tendance", detail: "Courbe sur les versions, total et répartition",
    widgets: (ctx, d) => [titre("Tendance sur les versions", ctx, d), sousTitre(ctx, d), place("tendance", 48, 144, 784, 400, ctx, d), place("indicateur", 848, 144, 384, 160, ctx, d), place("barres", 848, 320, 384, 224, ctx, d, { mode: "ecarts", horizontal: true })],
  },
  {
    id: "attention", titre: "Points d'attention", detail: "Écarts à justifier, extrait du tableau",
    widgets: (ctx, d) => [titre("Points d'attention", ctx, d), sousTitre(ctx, d), place("principaux", 48, 144, 560, 296, ctx, d, { nombre: 6 }), place("jauge", 624, 144, 272, 296, ctx, d), place("texte", 912, 144, 320, 296, ctx, d, { texte: "Décisions attendues\n\n• …\n• …", taille: 16, graisse: "normale" }), place("tableau", 48, 456, 1184, 232, ctx, d)],
  },
];

// Noms de colonnes d'une revue mis à la règle du module lecture : une revue enregistrée avant le décodage des `_xHHHH_` en minuscules porte encore les noms bruts.
import type { Comparaison, Revue, Widget } from "../types";

/** Nom de colonne tel que le module lecture le rend : `_xHHHH_` décodés (majuscules ou minuscules, de gauche à droite), saut de ligne et espaces voisines → une espace, bords retirés. */
export const nomColonne = (nom: string): string => nom.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))).replace(/\s*[\r\n]+\s*/g, " ").trim();

/** Clés renommées ; deux clés qui deviennent le même nom : la valeur déjà sous le nom actuel l'emporte. */
function cles<T>(table: Record<string, T>): Record<string, T> {
  const sortie: Record<string, T> = {};
  for (const [nom, valeur] of Object.entries(table)) if (!(nomColonne(nom) in sortie) || nom === nomColonne(nom)) sortie[nomColonne(nom)] = valeur;
  return sortie;
}

/** Liste JSON de noms (réglage « colonnes » de l'extrait) ; texte rendu tel quel s'il n'en est pas une. */
function listeJson(texte: string): string {
  try {
    const lu: unknown = JSON.parse(texte);
    return Array.isArray(lu) && lu.every((x) => typeof x === "string") ? JSON.stringify(lu.map(nomColonne)) : texte;
  } catch {
    // Pas une liste JSON (texte vide, réglage libre) : rien à renommer.
    return texte;
  }
}

function comparaison(c: Comparaison): Comparaison {
  const a = c.affichage;
  const parVersion = Object.fromEntries(Object.entries(c.parVersion).map(([v, p]) => [v, { ...p, correspondance: { liens: p.correspondance.liens.map((l) => ({ ...l, principale: nomColonne(l.principale), comparee: l.comparee === null ? null : nomColonne(l.comparee) })), orphelines: p.correspondance.orphelines.map(nomColonne) } }]));
  const affichage = { ...a, groupes: a.groupes && { ...a.groupes, colonnes: a.groupes.colonnes.map(nomColonne) }, ...(a.tri ? { tri: { ...a.tri, colonne: nomColonne(a.tri.colonne) } } : {}), ...(a.filtres ? { filtres: cles(a.filtres) } : {}), ...(a.regles ? { regles: cles(a.regles) } : {}), ...(a.segments ? { segments: a.segments.map((s) => ({ ...s, colonne: nomColonne(s.colonne) })) } : {}),...(a.masquees ? { masquees: a.masquees.map(nomColonne) } : {}), ...(a.figees ? { figees: a.figees.map(nomColonne) } : {}) };
  return { ...c, pivot: c.pivot.map(nomColonne), parVersion, reglages: cles(c.reglages), affichage, annotations: c.annotations.map((x) => ({ ...x, colonne: nomColonne(x.colonne) })) };
}

/** Réglages d'un widget qui nomment une colonne : `colonne`, `regroupement`, et la liste JSON `colonnes`. */
function widget(w: Widget): Widget {
  const r = { ...w.reglages };
  for (const cle of ["colonne", "regroupement"]) if (typeof r[cle] === "string") r[cle] = nomColonne(String(r[cle]));
  if (typeof r.colonnes === "string") r.colonnes = listeJson(r.colonnes);
  return { ...w, reglages: r };
}

/** Revue dont chaque nom de colonne (commentaires, comparaisons, réglages, correspondances, pivot, affichage, annotations, widgets) suit la règle du module lecture. */
export function normaliserColonnes(revue: Revue): Revue {
  return { ...revue, comparaisons: revue.comparaisons.map(comparaison), commentaires: revue.commentaires.map((c) => (c.colonne === null ? c : { ...c, colonne: nomColonne(c.colonne) })), pages: revue.pages.map((p) => ({ ...p, widgets: p.widgets.map(widget) })) };
}

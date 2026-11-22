// Modifications pures des pages de synthèse : widgets ajoutés, modifiés, retirés et remis, empilement, alignement, répartition ; pages ajoutées, renommées, dupliquées, retirées, déplacées.
import { nouvelId } from "../etat";
import type { PageSynthese, Revue, Widget } from "../types";
import { borner } from "./modele";

/** Revue dont la page `id` est passée par `maj` ; la même revue si rien ne change. */
export function majPage(revue: Revue, id: string, maj: (page: PageSynthese) => PageSynthese): Revue {
  const page = revue.pages.find((p) => p.id === id);
  if (!page) throw new Error(`Page de synthèse «\u00a0${id}\u00a0» absente de la revue «\u00a0${revue.titre}\u00a0».`);
  const nouvelle = maj(page);
  return nouvelle === page ? revue : { ...revue, pages: revue.pages.map((p) => (p === page ? nouvelle : p)) };
}

export const ajouterWidgets = (page: PageSynthese, widgets: Widget[]): PageSynthese => ({ ...page, widgets: [...page.widgets, ...widgets] });

/** Changements de position, de taille ou de réglages, par identifiant ; les réglages se fusionnent ; un widget sort borné à la page. */
export function modifierWidgets(page: PageSynthese, changements: Record<string, Partial<Widget>>): PageSynthese {
  if (!page.widgets.some((w) => changements[w.id])) return page;
  return { ...page, widgets: page.widgets.map((w) => {
    const c = changements[w.id];
    if (!c) return w;
    return { ...w, ...c, ...borner({ ...w, ...c }), reglages: c.reglages ? { ...w.reglages, ...c.reglages } : w.reglages };
  }) };
}

/** Page sans les widgets `ids`, et la remise qui les replace à leur rang d'empilement. */
export function retirerWidgets(page: PageSynthese, ids: string[]): { page: PageSynthese; remise: (p: PageSynthese) => PageSynthese } {
  const retires = page.widgets.flatMap((w, rang) => (ids.includes(w.id) ? [{ w, rang }] : []));
  const remise = (p: PageSynthese) => {
    const widgets = [...p.widgets];
    for (const { w, rang } of retires) if (!widgets.some((x) => x.id === w.id)) widgets.splice(Math.min(rang, widgets.length), 0, w);
    return { ...p, widgets };
  };
  return { page: { ...page, widgets: page.widgets.filter((w) => !ids.includes(w.id)) }, remise };
}

/** Copies des widgets, décalées de `decalage` px, avec de nouveaux identifiants. */
export const copier = (widgets: Widget[], decalage: number): Widget[] => widgets.map((w) => ({ ...w, ...borner({ ...w, x: w.x + decalage, y: w.y + decalage }), id: nouvelId("w"), reglages: { ...w.reglages } }));

export type Empilement = "devant" | "derriere" | "avancer" | "reculer";

/** Empilement : l'ordre des widgets dans la page fait la profondeur, le dernier est au premier plan. */
export function empiler(page: PageSynthese, ids: string[], sens: Empilement): PageSynthese {
  const choisis = page.widgets.filter((w) => ids.includes(w.id)), autres = page.widgets.filter((w) => !ids.includes(w.id));
  if (sens === "devant") return { ...page, widgets: [...autres, ...choisis] };
  if (sens === "derriere") return { ...page, widgets: [...choisis, ...autres] };
  const widgets = [...page.widgets];
  const rangs = widgets.flatMap((w, i) => (ids.includes(w.id) ? [i] : []));
  // Chaque widget choisi passe d'un cran devant (ou derrière) son voisin non choisi.
  for (const i of sens === "avancer" ? rangs.reverse() : rangs) {
    const j = i + (sens === "avancer" ? 1 : -1);
    if (j < 0 || j >= widgets.length || ids.includes(widgets[j].id)) continue;
    [widgets[i], widgets[j]] = [widgets[j], widgets[i]];
  }
  return { ...page, widgets };
}

export type Alignement = "gauche" | "centreH" | "droite" | "haut" | "centreV" | "bas";

/** Positions alignées sur la boîte qui englobe la sélection. */
export function aligner(widgets: Widget[], bord: Alignement): Record<string, Partial<Widget>> {
  const gauche = Math.min(...widgets.map((w) => w.x)), droite = Math.max(...widgets.map((w) => w.x + w.largeur));
  const haut = Math.min(...widgets.map((w) => w.y)), bas = Math.max(...widgets.map((w) => w.y + w.hauteur));
  const place: Record<Alignement, (w: Widget) => Partial<Widget>> = {
    gauche: () => ({ x: gauche }), droite: (w) => ({ x: droite - w.largeur }), centreH: (w) => ({ x: Math.round((gauche + droite - w.largeur) / 2) }),
    haut: () => ({ y: haut }), bas: (w) => ({ y: bas - w.hauteur }), centreV: (w) => ({ y: Math.round((haut + bas - w.hauteur) / 2) }),
  };
  return Object.fromEntries(widgets.map((w) => [w.id, place[bord](w)]));
}

/** Espaces égaux entre les widgets, les deux extrêmes ne bougent pas. */
export function repartir(widgets: Widget[], axe: "x" | "y"): Record<string, Partial<Widget>> {
  const taille = (w: Widget) => (axe === "x" ? w.largeur : w.hauteur);
  const tries = [...widgets].sort((a, b) => a[axe] - b[axe]);
  const debut = tries[0][axe], fin = Math.max(...tries.map((w) => w[axe] + taille(w)));
  const espace = (fin - debut - tries.reduce((s, w) => s + taille(w), 0)) / (tries.length - 1);
  let curseur = debut;
  return Object.fromEntries(tries.map((w) => {
    const position = Math.round(curseur);
    curseur += taille(w) + espace;
    return [w.id, axe === "x" ? { x: position } : { y: position }];
  }));
}

/* ───────── Pages ───────── */

export const ajouterPage = (revue: Revue, page: PageSynthese, rang = revue.pages.length): Revue => ({ ...revue, pages: [...revue.pages.slice(0, rang), page, ...revue.pages.slice(rang)] });

/** Nom libre de la forme « Page n ». */
export function nomLibre(revue: Revue, base = "Page"): string {
  let n = revue.pages.length + 1;
  while (revue.pages.some((p) => p.nom === `${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Copie d'une page : nouveaux identifiants, nom suivi de « (copie) ». */
export const copiePage = (page: PageSynthese): PageSynthese => ({ id: nouvelId("p"), nom: `${page.nom} (copie)`, widgets: copier(page.widgets, 0) });

/** Revue sans la page, et la remise qui la replace à son rang. */
export function retirerPage(revue: Revue, id: string): { revue: Revue; remise: (r: Revue) => Revue } {
  const rang = revue.pages.findIndex((p) => p.id === id);
  if (rang < 0) throw new Error(`Page de synthèse «\u00a0${id}\u00a0» absente de la revue «\u00a0${revue.titre}\u00a0».`);
  const page = revue.pages[rang];
  return { revue: { ...revue, pages: revue.pages.filter((p) => p.id !== id) }, remise: (r) => (r.pages.some((p) => p.id === id) ? r : ajouterPage(r, page, Math.min(rang, r.pages.length))) };
}

/** Pages remises dans l'ordre des identifiants. */
export function ordonnerPages(revue: Revue, ordre: string[]): Revue {
  if (ordre.every((id, i) => revue.pages[i]?.id === id)) return revue;
  return { ...revue, pages: ordre.flatMap((id) => revue.pages.filter((p) => p.id === id)) };
}

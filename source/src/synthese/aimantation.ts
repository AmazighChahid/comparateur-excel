// Aimantation d'un widget qu'on déplace ou qu'on étire : bords et centres des voisins et de la page d'abord, grille de 8 px sinon ; guides à tracer.
import { GRILLE, PAGE } from "./modele";

export interface Rect { x: number; y: number; largeur: number; hauteur: number }
/** Guide d'alignement : trait vertical (`axe` x) ou horizontal (`axe` y) à `position`, de `debut` à `fin`. */
export interface Guide { axe: "x" | "y"; position: number; debut: number; fin: number }

const PAGE_RECT: Rect = { x: 0, y: 0, largeur: PAGE.largeur, hauteur: PAGE.hauteur };

/** Repères d'un rectangle sur un axe : bord de début, centre, bord de fin. */
const reperes = (r: Rect, axe: "x" | "y") => (axe === "x" ? [r.x, r.x + r.largeur / 2, r.x + r.largeur] : [r.y, r.y + r.hauteur / 2, r.y + r.hauteur]);

/** Guides des repères de `r` qui tombent exactement sur ceux des voisins ou de la page ; un guide par position, étendu à tous les voisins alignés. */
export function guidesDe(r: Rect, voisins: Rect[]): Guide[] {
  const guides: Guide[] = [];
  const ajouter = (g: Guide) => {
    const meme = guides.find((x) => x.axe === g.axe && x.position === g.position);
    if (!meme) guides.push(g);
    else Object.assign(meme, { debut: Math.min(meme.debut, g.debut), fin: Math.max(meme.fin, g.fin) });
  };
  for (const axe of ["x", "y"] as const) {
    const travers = axe === "x" ? (q: Rect) => [q.y, q.y + q.hauteur] : (q: Rect) => [q.x, q.x + q.largeur];
    for (const q of [PAGE_RECT, ...voisins]) {
      for (const position of reperes(r, axe)) {
        if (!reperes(q, axe).some((p) => Math.abs(p - position) < 0.5)) continue;
        const bornes = q === PAGE_RECT ? travers(r) : [...travers(r), ...travers(q)];
        ajouter({ axe, position, debut: Math.min(...bornes), fin: Math.max(...bornes) });
      }
    }
  }
  return guides;
}

/** Décalage qui amène un des repères de `r` sur le repère voisin le plus proche à `seuil` près ; null sinon. */
function accroche(r: Rect, voisins: Rect[], axe: "x" | "y", seuil: number): number | null {
  let meilleur: number | null = null;
  for (const q of [PAGE_RECT, ...voisins]) {
    for (const cible of reperes(q, axe)) {
      for (const repere of reperes(r, axe)) {
        const d = cible - repere;
        if (Math.abs(d) <= seuil && (meilleur === null || Math.abs(d) < Math.abs(meilleur))) meilleur = d;
      }
    }
  }
  return meilleur;
}

/** Position aimantée d'un rectangle déplacé : repère voisin à `seuil` px près, sinon grille ; la page le borne. */
export function aimanter(r: Rect, voisins: Rect[], seuil: number): { x: number; y: number; guides: Guide[] } {
  const dx = accroche(r, voisins, "x", seuil), dy = accroche(r, voisins, "y", seuil);
  // Arrondi au demi-pixel : le pointeur, divisé par le zoom, laisse des restes de flottants (40,000000000000014).
  const net = (v: number) => Math.round(v * 2) / 2;
  const x = Math.min(Math.max(0, dx !== null ? net(r.x + dx) : Math.round(r.x / GRILLE) * GRILLE), PAGE.largeur - r.largeur);
  const y = Math.min(Math.max(0, dy !== null ? net(r.y + dy) : Math.round(r.y / GRILLE) * GRILLE), PAGE.hauteur - r.hauteur);
  return { x, y, guides: guidesDe({ ...r, x, y }, voisins) };
}

/** Tailles où s'arrête un bord qu'on étire : bords et centres des voisins et de la page, puis lignes de la grille ; une ligne de grille cède à `seuil` px d'un repère voisin. `fixe` : le bord opposé, qui ne bouge pas ; `sens` 1 vers la droite ou le bas, -1 vers la gauche ou le haut ; `etendue` : taille de la page sur l'axe. */
export function arretsDeTaille(fixe: number, sens: 1 | -1, cibles: number[], etendue: number, seuil: number): number[] {
  const valide = (t: number) => t > 0 && fixe + sens * t >= 0 && fixe + sens * t <= etendue;
  const voisines = cibles.map((c) => (c - fixe) * sens).filter(valide);
  const grille = Array.from({ length: Math.floor(etendue / GRILLE) + 1 }, (_, k) => (k * GRILLE - fixe) * sens).filter((t) => valide(t) && !voisines.some((v) => Math.abs(v - t) <= seuil));
  return [...new Set([...voisines, ...grille])].sort((a, b) => a - b);
}

/** Repères des voisins et de la page sur un axe, pour `arretsDeTaille`. */
export const ciblesDe = (voisins: Rect[], axe: "x" | "y") => [PAGE_RECT, ...voisins].flatMap((q) => reperes(q, axe));

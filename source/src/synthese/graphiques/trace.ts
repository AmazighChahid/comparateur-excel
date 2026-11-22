// Tracé d'une courbe : chemin SVG coupé aux valeurs absentes, et passage d'un tracé au suivant point par point.

/** Point d'une courbe, repéré par sa clé (la catégorie) ; `y` nul : valeur absente, la courbe s'interrompt. */
export interface Point { cle: string; x: number; y: number | null }

const entre = (a: number, b: number, t: number) => a + (b - a) * t;

/** Tronçons continus d'une courbe : les valeurs absentes la coupent. */
function troncons(points: Point[]): { x: number; y: number }[][] {
  const liste: { x: number; y: number }[][] = [[]];
  for (const p of points) {
    if (p.y === null) liste.push([]);
    else liste[liste.length - 1].push({ x: p.x, y: p.y });
  }
  return liste.filter((t) => t.length > 0);
}

/** Chemin SVG de la courbe. */
export const chemin = (points: Point[]): string => troncons(points).map((t) => t.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("")).join("");

/** Chemin SVG de l'aire sous la courbe, fermée sur l'ordonnée `fond`. */
export const cheminAire = (points: Point[], fond: number): string => troncons(points).map((t) => `M${t[0].x.toFixed(1)} ${fond.toFixed(1)}${t.map((p) => `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("")}L${t[t.length - 1].x.toFixed(1)} ${fond.toFixed(1)}Z`).join("");

/** Tracé intermédiaire à l'avancement `t` (0 : `avant`, 1 : `apres`) : un point ajouté sort de son voisin, un point retiré rentre dans le sien, un premier tracé monte depuis `fond`. */
export function melanger(avant: Point[], apres: Point[], t: number, fond: number): Point[] {
  const depuis = new Map(avant.map((p) => [p.cle, p])), vers = new Map(apres.map((p) => [p.cle, p]));
  // Voisin le plus proche qui existe des deux côtés : d'abord avant, puis après, dans l'ordre de la liste.
  const voisin = (liste: Point[], i: number, garde: Map<string, Point>) => liste.slice(0, i).reverse().find((p) => garde.has(p.cle)) ?? liste.slice(i + 1).find((p) => garde.has(p.cle));
  const resultat = apres.map((b, i): Point => {
    const a = depuis.get(b.cle) ?? depuis.get(voisin(apres, i, depuis)?.cle ?? "") ?? { cle: b.cle, x: b.x, y: fond };
    if (b.y === null) return { cle: b.cle, x: entre(a.x, b.x, t), y: null };
    return { cle: b.cle, x: entre(a.x, b.x, t), y: entre(a.y ?? b.y, b.y, t) };
  });
  if (t >= 1) return resultat;
  // Points retirés : glissent vers la place finale de leur voisin, insérés à leur rang d'origine.
  avant.forEach((a, i) => {
    if (vers.has(a.cle)) return;
    const cible = vers.get(voisin(avant, i, vers)?.cle ?? "") ?? { cle: a.cle, x: a.x, y: fond };
    const precedent = avant.slice(0, i).reverse().find((p) => resultat.some((r) => r.cle === p.cle));
    const rang = precedent ? resultat.findIndex((r) => r.cle === precedent.cle) + 1 : 0;
    resultat.splice(rang, 0, { cle: a.cle, x: entre(a.x, cible.x, t), y: a.y === null ? null : entre(a.y, cible.y ?? a.y, t) });
  });
  return resultat;
}

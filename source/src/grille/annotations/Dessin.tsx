// Tracé d'une annotation en SVG : rectangle, ellipse ou flèche au trait de sa couleur ; trait large et transparent pour la prise à la souris.
import type { Sorte } from "./modele";

const POINTE = { longueur: 13, largeur: 11 };

/** Forme dessinée dans une boîte de `largeur` × `hauteur` px ; une flèche va de la queue (signes de `sens`) à la pointe. Une zone de texte n'a pas de tracé. */
export function Dessin({ sorte, largeur, hauteur, sens }: { sorte: Sorte; largeur: number; hauteur: number; sens: { x: number; y: number } }) {
  if (sorte === "texte") return null;
  const l = Math.max(0, largeur), h = Math.max(0, hauteur);
  if (sorte === "fleche") {
    const x1 = sens.x < 0 ? l : 0, y1 = sens.y < 0 ? h : 0, x2 = l - x1, y2 = h - y1;
    const angle = Math.atan2(y2 - y1, x2 - x1), longueur = Math.hypot(x2 - x1, y2 - y1);
    // La ligne s'arrête à la base de la pointe : son bout carré ne dépasse pas.
    const recul = Math.min(POINTE.longueur, longueur), bx = x2 - Math.cos(angle) * recul, by = y2 - Math.sin(angle) * recul;
    const nx = -Math.sin(angle) * (POINTE.largeur / 2), ny = Math.cos(angle) * (POINTE.largeur / 2);
    return (
      <svg className="an-svg" width={l} height={h} aria-hidden="true">
        <line className="an-prise" x1={x1} y1={y1} x2={x2} y2={y2} />
        <line className="an-trait an-ligne" x1={x1} y1={y1} x2={bx} y2={by} />
        <polygon className="an-pointe" points={`${x2},${y2} ${bx + nx},${by + ny} ${bx - nx},${by - ny}`} />
      </svg>
    );
  }
  const forme = sorte === "rectangle"
    ? (classe: string) => <rect className={classe} x={1} y={1} width={Math.max(0, l - 2)} height={Math.max(0, h - 2)} rx={6} />
    : (classe: string) => <ellipse className={classe} cx={l / 2} cy={h / 2} rx={Math.max(0, l / 2 - 1)} ry={Math.max(0, h / 2 - 1)} />;
  return (
    <svg className="an-svg" width={l} height={h} aria-hidden="true">
      {forme("an-prise")}
      {forme("an-trait")}
    </svg>
  );
}

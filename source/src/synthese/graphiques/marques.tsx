// Marques animées : barre arrondie côté valeur, lien de pont, étiquette de valeur dont le nombre défile.
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import { useCoordonnees } from "./anime";
import { couleurTon, signer, type Ton } from "./modele";
import { courbeEntree, duree } from "./mouvement";
import { mesurer, police } from "./texte";

/** Chemin d'une barre : de `base` à `fin` le long de l'axe des valeurs, de `a0` à `a1` en travers ; coins de 4 px du côté de la valeur, carrés sur la base. */
function cheminBarre(horizontal: boolean, a0: number, a1: number, base: number, fin: number): string {
  const sens = Math.sign(fin - base), r = Math.max(0, Math.min(4, Math.abs(fin - base), (a1 - a0) / 2));
  const pt = (a: number, v: number) => (horizontal ? `${v.toFixed(2)} ${a.toFixed(2)}` : `${a.toFixed(2)} ${v.toFixed(2)}`);
  return `M${pt(a0, base)}L${pt(a0, fin - sens * r)}Q${pt(a0, fin)} ${pt(a0 + r, fin)}L${pt(a1 - r, fin)}Q${pt(a1, fin)} ${pt(a1, fin - sens * r)}L${pt(a1, base)}Z`;
}

/** Barre : pousse depuis sa base à l'entrée, glisse vers sa nouvelle valeur, rentre dans sa base à la sortie. */
export function Barre({ horizontal, a0, a1, base, fin, couleur, retard, instantane }: { horizontal: boolean; a0: number; a1: number; base: number; fin: number; couleur: string; retard: number; instantane: boolean }) {
  const { valeurs, opacite } = useCoordonnees([a0, a1, base, fin], [a0, a1, base, base], retard, instantane);
  const d = useTransform(valeurs, ([x0, x1, b, f]: number[]) => cheminBarre(horizontal, x0, x1, b, f));
  return <motion.path d={d} fill={couleur} style={{ opacity: opacite }} />;
}

/** Lien horizontal du pont entre deux pas : se tire de gauche à droite. */
export function Lien({ x1, x2, y, retard, instantane }: { x1: number; x2: number; y: number; retard: number; instantane: boolean }) {
  const { valeurs, opacite } = useCoordonnees([x1, x2, y], [x1, x1, y], retard, instantane);
  return <motion.line className="g-lien" x1={valeurs[0]} x2={valeurs[1]} y1={valeurs[2]} y2={valeurs[2]} style={{ opacity: opacite }} />;
}

const fleches = { hausse: "M5 8.5V1M1.5 4.5L5 1L8.5 4.5", baisse: "M5 1V8.5M1.5 5L5 8.5L8.5 5", egal: "M1.5 3.5H8.5M1.5 6.5H8.5" };

/** Flèche de tendance d'un écart : le sens de la valeur, la couleur de sa lecture. */
function Fleche({ x, delta, ton }: { x: number; delta: number; ton: Ton }) {
  return <path className="g-fleche" d={fleches[delta > 0 ? "hausse" : delta < 0 ? "baisse" : "egal"]} transform={`translate(${x} -9)`} stroke={couleurTon[ton]} />;
}

/** Valeur au bout d'une marque : part de `depart` avec la marque, son nombre défile jusqu'à la valeur exacte sans la dépasser ; `ton` : écart signé précédé de sa flèche. */
export function Etiquette({ x, y, depart, valeur, format, ancre, ton, famille, retard, instantane }: { x: number; y: number; depart: [number, number]; valeur: number; format: (n: number) => string; ancre: "start" | "middle" | "end"; ton?: Ton; famille: string; retard: number; instantane: boolean }) {
  const reduit = useReducedMotion() ?? false;
  const ecrire = ton ? signer(format) : format;
  const { valeurs, opacite } = useCoordonnees([x, y], depart, retard, instantane);
  // Le nombre court en fondu sortant et non en ressort : un ressort afficherait un instant une valeur au-delà de la vraie.
  const nombre = useMotionValue(reduit ? valeur : 0), premier = useRef(true);
  useEffect(() => {
    if (reduit) nombre.jump(valeur);
    else animate(nombre, valeur, { duration: duree.defilement, ease: courbeEntree, delay: premier.current ? retard : 0 });
    premier.current = false;
  }, [valeur]);
  const texte = useTransform(nombre, ecrire);
  // La flèche précède le texte ; la largeur se prend sur la valeur finale, le défilement ne la change guère.
  const largeur = ton ? 14 + mesurer(ecrire(valeur), police(famille, 12, 600)) : 0;
  const debut = ancre === "start" ? 0 : ancre === "end" ? -largeur : -largeur / 2;
  return (
    <motion.g style={{ x: valeurs[0], y: valeurs[1] }} initial={reduit ? false : { opacity: 0 }} animate={{ opacity: 1, transition: { duration: duree.standard, delay: retard } }} exit={{ opacity: 0, transition: { duration: duree.instant } }}>
      <motion.g style={{ opacity: opacite }}>
        {ton && <Fleche x={debut} delta={valeur} ton={ton} />}
        <motion.text className="g-valeur" x={ton ? debut + 14 : 0} textAnchor={ton ? "start" : ancre}>{texte}</motion.text>
      </motion.g>
    </motion.g>
  );
}

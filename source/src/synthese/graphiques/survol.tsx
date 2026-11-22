// Survol et clavier des graphiques : bande de la colonne active, cibles atteignables aux flèches, infobulle qui glisse d'une colonne à l'autre.
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { duree, ressortFerme } from "./mouvement";

/** Rectangle en coordonnées du SVG. */
export interface Zone { x: number; y: number; largeur: number; hauteur: number }
/** Ligne d'infobulle : la valeur prime, le nom suit ; `couleur` trace la clé de la série. */
export interface LigneInfobulle { nom: string; valeur: string; couleur?: string }
/** Colonne survolable : `zone` reçoit le pointeur, `ancre` place l'infobulle à sa droite. */
export interface Colonne { cle: string; zone: Zone; ancre: Zone; titre: string; lignes: LigneInfobulle[] }

/** Bande de fond de la colonne active : glisse d'une colonne à la voisine. */
export function Bande({ zone }: { zone: Zone | null }) {
  const reduit = useReducedMotion() ?? false;
  const x = useMotionValue(0), y = useMotionValue(0), largeur = useMotionValue(0), hauteur = useMotionValue(0);
  const visible = useRef(false);
  useLayoutEffect(() => {
    if (!zone) {
      visible.current = false;
      return;
    }
    const cibles: [typeof x, number][] = [[x, zone.x], [y, zone.y], [largeur, zone.largeur], [hauteur, zone.hauteur]];
    cibles.forEach(([valeur, cible]) => (visible.current && !reduit ? animate(valeur, cible, ressortFerme) : valeur.jump(cible)));
    visible.current = true;
  }, [zone?.x, zone?.y, zone?.largeur, zone?.hauteur]);
  return <motion.rect className="g-bande" rx={6} x={x} y={y} width={largeur} height={hauteur} initial={false} animate={{ opacity: zone ? 1 : 0 }} transition={{ duration: duree.rapide }} />;
}

/** Infobulle d'une colonne, à droite de son ancre (à gauche près du bord) ; d'une colonne à l'autre, elle glisse. */
function Bulle({ colonne, svg }: { colonne: Colonne; svg: SVGSVGElement }) {
  const reduit = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0), y = useMotionValue(0);
  const placee = useRef(false);
  useLayoutEffect(() => {
    const boite = ref.current;
    if (!boite) return;
    // Sur un canevas zoomé, le SVG est agrandi par une transformation : l'ancre, en px du SVG, suit l'échelle affichée.
    const cadre = svg.getBoundingClientRect(), echelle = svg.clientWidth > 0 ? cadre.width / svg.clientWidth : 1, largeur = boite.offsetWidth, hauteur = boite.offsetHeight;
    const a = { x: colonne.ancre.x * echelle, y: colonne.ancre.y * echelle, largeur: colonne.ancre.largeur * echelle };
    const droite = cadre.left + a.x + a.largeur + 12, gauche = cadre.left + a.x - largeur - 12;
    const cx = droite + largeur <= window.innerWidth - 8 ? droite : Math.max(8, gauche);
    const cy = Math.min(Math.max(8, cadre.top + a.y), window.innerHeight - hauteur - 8);
    if (placee.current && !reduit) {
      animate(x, cx, ressortFerme);
      animate(y, cy, ressortFerme);
    } else {
      x.jump(cx);
      y.jump(cy);
    }
    placee.current = true;
  }, [colonne]);
  return (
    <motion.div ref={ref} className="g-infobulle" aria-hidden="true" style={{ x, y }} initial={{ opacity: 0, scale: reduit ? 1 : 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: reduit ? 1 : 0.98 }} transition={{ duration: duree.rapide }}>
      <p className="g-infobulle-titre">{colonne.titre}</p>
      {colonne.lignes.map((ligne, i) => (
        <div key={i} className="g-infobulle-ligne">
          <span>
            {ligne.couleur && <i className="g-cle trait" style={{ background: ligne.couleur }} />}
            {ligne.nom}
          </span>
          <b>{ligne.valeur}</b>
        </div>
      ))}
    </motion.div>
  );
}

const suivante: Record<string, (i: number, n: number) => number> = {
  ArrowRight: (i, n) => Math.min(n - 1, i + 1), ArrowDown: (i, n) => Math.min(n - 1, i + 1),
  ArrowLeft: (i) => Math.max(0, i - 1), ArrowUp: (i) => Math.max(0, i - 1),
  Home: () => 0, End: (_, n) => n - 1,
};

/** Cibles des colonnes, au-dessus des marques : survol, focus au clavier (une seule tabulation, puis les flèches), Échap ferme l'infobulle. */
export function Cibles({ colonnes, actif, choisir }: { colonnes: Colonne[]; actif: number | null; choisir: (i: number | null) => void }) {
  const groupe = useRef<SVGGElement>(null);
  const cibles = useRef<(SVGRectElement | null)[]>([]);
  const dernier = useRef(0);
  if (actif !== null) dernier.current = actif;
  const focale = Math.min(dernier.current, colonnes.length - 1);
  const touche = (event: React.KeyboardEvent, i: number) => {
    if (event.key === "Escape") {
      choisir(null);
      return;
    }
    const aller = suivante[event.key];
    if (!aller) return;
    event.preventDefault();
    cibles.current[aller(i, colonnes.length)]?.focus();
  };
  const svg = groupe.current?.ownerSVGElement ?? null;
  return (
    <g ref={groupe} onPointerLeave={() => choisir(null)} onBlur={() => choisir(null)}>
      {colonnes.map((c, i) => (
        <rect
          key={c.cle} ref={(element) => { cibles.current[i] = element; }} className="g-cible" rx={6}
          x={c.zone.x} y={c.zone.y} width={Math.max(0, c.zone.largeur)} height={Math.max(0, c.zone.hauteur)}
          tabIndex={i === focale ? 0 : -1} role="img" aria-label={`${c.titre}\u00a0: ${c.lignes.map((l) => `${l.nom} ${l.valeur}`).join(", ")}`}
          onPointerEnter={() => choisir(i)} onFocus={() => choisir(i)} onKeyDown={(event) => touche(event, i)}
        />
      ))}
      {createPortal(<AnimatePresence>{actif !== null && colonnes[actif] && svg && <Bulle key="bulle" colonne={colonnes[actif]} svg={svg} />}</AnimatePresence>, document.body)}
    </g>
  );
}

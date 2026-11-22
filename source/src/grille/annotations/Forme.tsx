// Une annotation posée sur le tableau : suit sa cellule d'ancrage, se déplace et se redimensionne (react-rnd), texte modifié sur place, sélection et pose animées.
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Rnd } from "react-rnd";
import type { Annotation } from "../../types";
import { echelleSouleve, naissance, ressortFerme, transitionRebond, transitionSortie, transitionSouple, useMouvementReduit } from "../../ui";
import type { Rectangle } from "../tableau";
import { Dessin } from "./Dessin";
import { LIBELLES, styleCouleur, type Boite } from "./modele";

/** Gestes d'une annotation, menés par le calque ; une boîte est à l'endroit, en px du contenu (zoom compris). */
export interface RappelsForme {
  choisir(id: string): void;
  editer(id: string | null): void;
  poser(id: string, boite: Boite): void;
  ecrire(id: string, texte: string): void;
  toucher(id: string, evenement: KeyboardEvent<HTMLDivElement>): void;
  menu(id: string, x: number, y: number): void;
}

interface Proprietes { a: Annotation; ancre: Rectangle; zoom: number; choisie: boolean; edition: boolean; editable: boolean; nee: boolean; rappels: RappelsForme }

const TOUS = ["top", "right", "bottom", "left", "topRight", "bottomRight", "bottomLeft", "topLeft"] as const;
/** Après un geste, la cellule d'ancrage peut changer : l'ancre saute alors à sa place au lieu d'y glisser. */
const APRES_GESTE = 400;

export function Forme({ a, ancre, zoom, choisie, edition, editable, nee, rappels }: Proprietes) {
  const reduit = useMouvementReduit();
  const [souleve, setSouleve] = useState(false);
  // Forme soulevée : la barre d'outils s'efface, par un attribut de la page (un sélecteur :has sur body ralentit tout défilement).
  useEffect(() => {
    if (!souleve) return;
    document.documentElement.dataset.formeSoulevee = "";
    return () => { delete document.documentElement.dataset.formeSoulevee; };
  }, [souleve]);
  const [saisie, setSaisie] = useState(a.texte);
  const geste = useRef(0);
  const zoomAvant = useRef(zoom);
  // L'ancre suit la cellule : elle glisse quand les lignes glissent (tri, repli), elle saute après un geste ou un zoom.
  const ax = useMotionValue(ancre.x), ay = useMotionValue(ancre.y);
  useLayoutEffect(() => {
    const sauter = reduit || zoomAvant.current !== zoom || Date.now() - geste.current < APRES_GESTE;
    zoomAvant.current = zoom;
    if (sauter) {
      ax.jump(ancre.x);
      ay.jump(ancre.y);
      return;
    }
    const mouvements = [animate(ax, ancre.x, ressortFerme), animate(ay, ancre.y, ressortFerme)];
    return () => mouvements.forEach((m) => m.stop());
  }, [ancre.x, ancre.y, zoom]);
  useLayoutEffect(() => { if (edition) setSaisie(a.texte); }, [edition]);

  const largeur = Math.abs(a.largeur) * zoom, hauteur = Math.abs(a.hauteur) * zoom;
  const sens = { x: a.largeur < 0 ? -1 : 1, y: a.hauteur < 0 ? -1 : 1 };
  // Une flèche se redimensionne par ses deux bouts : le coin de la queue et celui de la pointe.
  const queue = `${sens.y < 0 ? "bottom" : "top"}${sens.x < 0 ? "Right" : "Left"}`, pointe = `${sens.y < 0 ? "top" : "bottom"}${sens.x < 0 ? "Left" : "Right"}`;
  const poignees = choisie && editable && !edition ? Object.fromEntries(TOUS.map((d) => [d, a.sorte !== "fleche" || d === queue || d === pointe])) : false;
  const valider = () => {
    rappels.editer(null);
    if (saisie !== a.texte) rappels.ecrire(a.id, saisie);
  };
  const libelle = a.texte || (a.sorte === "texte" ? "Texte" : "");

  return (
    <motion.div className="an-ancre" style={{ x: ax, y: ay }}>
      <Rnd
        className="an-rnd" data-cadre={a.id} position={{ x: a.dx * zoom, y: a.dy * zoom }} size={{ width: largeur, height: hauteur }} minWidth={a.sorte === "fleche" ? 0 : 12} minHeight={a.sorte === "fleche" ? 0 : 12}
        disableDragging={!editable || edition} enableResizing={poignees} resizeHandleWrapperClass="an-poignees" resizeHandleComponent={Object.fromEntries(TOUS.map((d) => [d, <span className={`an-poignee ${d}`} />]))}
        onDragStart={() => { rappels.choisir(a.id); setSouleve(true); }}
        onDragStop={(_e, d) => {
          setSouleve(false);
          if (Math.abs(d.x - a.dx * zoom) < 1 && Math.abs(d.y - a.dy * zoom) < 1) return;
          geste.current = Date.now();
          rappels.poser(a.id, { x: ancre.x + d.x, y: ancre.y + d.y, largeur, hauteur });
        }}
        onResizeStop={(_e, _direction, element, _delta, position) => {
          geste.current = Date.now();
          rappels.poser(a.id, { x: ancre.x + position.x, y: ancre.y + position.y, largeur: element.offsetWidth, hauteur: element.offsetHeight });
        }}
      >
        <motion.div
          className={`an-forme sorte-${a.sorte}`} data-annotation={a.id} data-sorte={a.sorte} data-ancre={`${a.cle}|${a.colonne}`} data-choisie={choisie || undefined} data-souleve={souleve || undefined} tabIndex={editable ? 0 : -1} role="group" aria-roledescription="annotation" aria-label={`${LIBELLES[a.sorte]}${a.texte ? ` : ${a.texte}` : ""}`}
          style={{ ...styleCouleur(a.couleur), fontSize: 13 * zoom }}
          initial={nee ? { opacity: 0.7, scale: 1.04 } : { opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: souleve ? echelleSouleve : 1 }} exit={{ opacity: 0, scale: 0.85, transition: transitionSortie }} transition={souleve ? transitionSouple : transitionRebond}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (!editable || e.button !== 0) return;
            rappels.choisir(a.id);
            e.currentTarget.focus({ preventScroll: true });
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (editable) rappels.menu(a.id, e.clientX, e.clientY);
          }}
          onDoubleClick={(e) => { e.stopPropagation(); if (editable && a.sorte !== "fleche") rappels.editer(a.id); }}
          onKeyDown={(e) => { if (!edition) rappels.toucher(a.id, e); }}
        >
          <Dessin sorte={a.sorte} largeur={largeur} hauteur={hauteur} sens={sens} />
          {edition ? (
            <textarea
              className="an-saisie" data-essai="saisie-annotation" aria-label="Texte de l'annotation" value={saisie} autoFocus placeholder="Texte"
              onFocus={(e) => e.currentTarget.select()} onChange={(e) => setSaisie(e.target.value)} onBlur={valider} onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") { e.preventDefault(); setSaisie(a.texte); rappels.editer(null); }
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.blur(); }
              }}
            />
          ) : libelle && <span className={`an-texte${a.texte ? "" : " vide"}`}>{libelle}</span>}
          <AnimatePresence>{choisie && <motion.span key="choix" className="an-choix" variants={naissance} initial="cache" animate="visible" exit="sortie" />}</AnimatePresence>
        </motion.div>
      </Rnd>
    </motion.div>
  );
}

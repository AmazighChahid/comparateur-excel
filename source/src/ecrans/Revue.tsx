// Écran de revue, les données d'abord : barre de 44 px, tableau ou synthèse (bascule par transition de vue, posée par l'état), pied de 30 px ; volet en vue Tableau seulement (rail, ou à côté s'il est ancré) ; mode épuré ; focus au tableau à l'ouverture ; nom de l'auteur demandé au premier commentaire ; chaque partie dans sa limite d'erreur ; Ctrl+S (même en présentation), Ctrl+Z, Ctrl+Y.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useActions, useParcours, useSession } from "../etat";
import { Grille } from "../grille";
import { Presentation } from "../presentation";
import { Synthese } from "../synthese";
import { transitionFerme, useRaccourci, usePreference } from "../ui";
import { Volet } from "../volet";
import { Limite } from "./Limite";
import { FenetreAuteur } from "./revue/Auteur";
import { Barre, TOUCHE_EPURE } from "./revue/Barre";
import { ChargementRevue } from "./revue/Chargement";
import { Incident } from "./revue/Incident";
import { Pied } from "./revue/Pied";

/** Largeur du rail du volet fermé, en px : seule place qu'il prend au tableau quand il n'est pas ancré. */
const RAIL = 40;

export function Revue() {
  const session = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const [epure, setEpure] = usePreference("revue.epure", false);
  const [ancre] = usePreference("volet.ancre", false);
  const [revele, setRevele] = useState(false);
  const editable = session.revue !== null && !session.lectureSeule;
  const actif = editable && !session.presentation;
  // La saisie en séance modifie la revue : Ctrl+S reste actif pendant la présentation.
  useRaccourci("Ctrl+S", () => void actions.enregistrer(), { dansLesChamps: true, actif: editable });
  useRaccourci("Ctrl+Z", actions.annuler, { actif });
  useRaccourci("Ctrl+Y", actions.retablir, { actif });
  useRaccourci("Ctrl+Maj+Z", actions.retablir, { actif });
  useRaccourci(TOUCHE_EPURE, () => setEpure(!epure), { actif: session.revue !== null && !session.presentation });
  useRaccourci("Échap", () => setEpure(false), { actif: epure && !session.presentation && !session.palette });

  // Mode épuré : la barre revient quand la souris touche le haut de l'écran, et repart quand elle la quitte.
  useEffect(() => {
    if (!epure) {
      setRevele(false);
      return;
    }
    const suivre = (evenement: MouseEvent) => { if (evenement.clientY <= 4) setRevele(true); };
    window.addEventListener("mousemove", suivre);
    return () => window.removeEventListener("mousemove", suivre);
  }, [epure]);

  // À l'ouverture de la revue, le focus va au tableau (sauf s'il est déjà ailleurs) : les flèches y agissent sans détour.
  const prete = session.revue !== null && !parcours.chargement;
  useEffect(() => {
    if (!prete) return;
    let essais = 40;
    let image = 0;
    const viser = () => {
      const tableau = document.querySelector<HTMLElement>(".rv-vue .te-defilement");
      const libre = document.activeElement === null || document.activeElement === document.body;
      if (tableau && libre) tableau.focus({ preventScroll: true });
      else if (!tableau && libre && --essais > 0) image = requestAnimationFrame(viser);
    };
    image = requestAnimationFrame(viser);
    return () => cancelAnimationFrame(image);
  }, [prete]);

  const revue = session.revue;
  if (!revue || parcours.chargement) return <ChargementRevue />;
  const tableau = session.vue === "tableau";
  const barreCachee = epure && !revele;
  return (
    <div className={`ec rv${epure ? " epure" : ""}`} data-epure={epure} data-vue={session.vue}>
      <motion.div className="rv-haut" initial={false} animate={{ height: epure ? 0 : 44 }} transition={transitionFerme}>
        <motion.header className="rv-haut-barre" initial={false} animate={{ y: barreCachee ? -48 : 0, opacity: barreCachee ? 0 : 1 }} transition={transitionFerme} onMouseLeave={() => setRevele(false)} aria-hidden={barreCachee || undefined}>
          <Barre revue={revue} />
        </motion.header>
      </motion.div>
      <div className="rv-corps">
        <AnimatePresence initial={false}>
          {tableau && !epure && (
            <motion.div key="volet" className={`rv-place-volet${ancre ? " ancre" : ""}`} initial={{ width: 0, opacity: 0 }} animate={{ width: ancre ? "auto" : RAIL, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={transitionFerme}>
              <Limite nom="Volet des écarts"><Volet /></Limite>
            </motion.div>
          )}
        </AnimatePresence>
        <main className="rv-centre vue-ecran">
          <div key={session.vue} className="rv-vue">
            {tableau ? <Limite nom="Tableau"><Grille /></Limite> : <Limite nom="Synthèse"><Synthese /></Limite>}
          </div>
        </main>
        <Incident />
      </div>
      <motion.div className="rv-bas" initial={false} animate={{ height: epure ? 0 : 30 }} transition={transitionFerme}>
        <motion.div className="rv-bas-pied" initial={false} animate={{ y: epure ? 32 : 0, opacity: epure ? 0 : 1 }} transition={transitionFerme}>
          <Pied revue={revue} />
        </motion.div>
      </motion.div>
      <AnimatePresence>{session.presentation && <Limite key="presentation" nom="Présentation"><Presentation /></Limite>}</AnimatePresence>
      <FenetreAuteur />
    </div>
  );
}

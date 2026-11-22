// Panneau latéral repliable en rail, et poignée de redimensionnement entre deux panneaux ; largeur et repli retenus.
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { BoutonIcone } from "./Bouton";
import { apparition, transitionFerme, transitionImmediate } from "./mouvement";
import { usePreference } from "./preferences";

/** Largeur du rail d'un tiroir replié, en px. */
export const largeurRail = 48;

export interface ProprietesSeparateur {
  /** Largeur du panneau qu'il redimensionne, en px. */
  valeur: number;
  onChange: (valeur: number) => void;
  min: number;
  max: number;
  /** Côté du panneau redimensionné : à gauche, tirer vers la droite l'élargit. */
  cote?: "gauche" | "droite";
  libelle: string;
  /** Appelé au début et à la fin d'un glissement : le panneau suit alors la souris sans ressort. */
  onGlisse?: (enCours: boolean) => void;
}

/** Poignée verticale : souris (glisser), clavier (← → par 16 px, Maj par 64, Début, Fin). */
export function Separateur({ valeur, onChange, min, max, cote = "gauche", libelle, onGlisse }: ProprietesSeparateur) {
  const depart = useRef<{ x: number; valeur: number } | null>(null);
  const [glisse, setGlisse] = useState(false);
  const borner = (n: number) => Math.round(Math.min(max, Math.max(min, n)));
  const sens = cote === "gauche" ? 1 : -1;
  const changerGlisse = (etat: boolean) => {
    setGlisse(etat);
    onGlisse?.(etat);
  };
  const saisir = (evenement: PointerEvent<HTMLDivElement>) => {
    evenement.currentTarget.setPointerCapture(evenement.pointerId);
    depart.current = { x: evenement.clientX, valeur };
    changerGlisse(true);
  };
  const deplacer = (evenement: PointerEvent<HTMLDivElement>) => {
    if (depart.current) onChange(borner(depart.current.valeur + sens * (evenement.clientX - depart.current.x)));
  };
  const lacher = () => {
    depart.current = null;
    changerGlisse(false);
  };
  const toucher = (evenement: KeyboardEvent<HTMLDivElement>) => {
    const pas = evenement.shiftKey ? 64 : 16;
    const cibles: Record<string, number> = { ArrowLeft: valeur - sens * pas, ArrowRight: valeur + sens * pas, Home: min, End: max };
    if (!(evenement.key in cibles)) return;
    evenement.preventDefault();
    onChange(borner(cibles[evenement.key]));
  };
  return (
    <div role="separator" aria-orientation="vertical" aria-label={libelle} aria-valuenow={valeur} aria-valuemin={min} aria-valuemax={max} tabIndex={0} className={`separateur${glisse ? " glisse" : ""}`} onPointerDown={saisir} onPointerMove={deplacer} onPointerUp={lacher} onPointerCancel={lacher} onKeyDown={toucher} />
  );
}

export interface ProprietesTiroir {
  /** Clé des préférences retenues : `<cle>.largeur` et `<cle>.replie`. */
  cle: string;
  titre: string;
  cote?: "gauche" | "droite";
  largeurDefaut?: number;
  min?: number;
  max?: number;
  /** Boutons de l'en-tête, à côté du bouton de repli. */
  actions?: ReactNode;
  /** Contenu du rail quand le tiroir est replié (boutons d'icône). */
  rail?: ReactNode;
  children: ReactNode;
}

export function Tiroir({ cle, titre, cote = "gauche", largeurDefaut = 320, min = 240, max = 560, actions, rail, children }: ProprietesTiroir) {
  const [largeur, setLargeur] = usePreference(`${cle}.largeur`, largeurDefaut);
  const [replie, setReplie] = usePreference(`${cle}.replie`, false);
  const [glisse, setGlisse] = useState(false);
  const iconeRepli = cote === "gauche" ? "panneauGauche" : "panneauDroit";
  return (
    <motion.aside className={`tiroir ${cote}${replie ? " replie" : ""}`} aria-label={titre} initial={false} animate={{ width: replie ? largeurRail : largeur }} transition={glisse ? transitionImmediate : transitionFerme}>
      <div className="tiroir-cadre">
        <AnimatePresence initial={false} mode="popLayout">
          {replie ? (
            <motion.div key="rail" className="tiroir-rail" variants={apparition} initial="cache" animate="visible" exit="sortie">
              <BoutonIcone icone={iconeRepli} libelle={`Déplier ${titre.toLowerCase()}`} placementInfobulle={cote === "gauche" ? "right" : "left"} onClick={() => setReplie(false)} />
              {rail}
            </motion.div>
          ) : (
            <motion.div key="contenu" className="tiroir-contenu" style={{ width: largeur }} variants={apparition} initial="cache" animate="visible" exit="sortie">
              <header className="tiroir-entete">
                <h2>{titre}</h2>
                <div className="tiroir-actions">
                  {actions}
                  <BoutonIcone icone={iconeRepli} libelle={`Replier ${titre.toLowerCase()}`} onClick={() => setReplie(true)} />
                </div>
              </header>
              <div className="tiroir-corps">{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {!replie && <Separateur valeur={largeur} onChange={setLargeur} min={min} max={max} cote={cote} libelle={`Largeur de ${titre.toLowerCase()}`} onGlisse={setGlisse} />}
    </motion.aside>
  );
}

// Choix : interrupteur au bouton qui rebondit, choix segmenté à pastille glissante ; clavier par flèches.
import { motion } from "motion/react";
import { useId, useRef, type KeyboardEvent } from "react";
import { Icone, type NomIcone } from "./icones";
import { echelleAppui, transitionFerme, transitionRebond } from "./mouvement";

// Course du bouton : piste de 34 px, marges de 2 px, bouton de 16 px (controles.css). Un déplacement en `x`, et non une animation de disposition : le bouton ne bouge qu'au changement d'état, jamais quand la page déplace sa piste. L'appui se lit sur la piste : un geste Motion posé sur le bouton le rendrait focalisable (deux arrêts de tabulation).
const courseBouton = 14;

export interface ProprietesBascule {
  active: boolean;
  onChange: (active: boolean) => void;
  libelle: string;
  aide?: string;
  desactive?: boolean;
}

export function Bascule({ active, onChange, libelle, aide, desactive }: ProprietesBascule) {
  const id = useId();
  return (
    <div className={`bascule${desactive ? " desactive" : ""}`}>
      <motion.button id={id} type="button" role="switch" aria-checked={active} aria-describedby={aide ? `${id}-aide` : undefined} disabled={desactive} className={`bascule-piste${active ? " active" : ""}`} onClick={() => onChange(!active)} whileTap={desactive ? undefined : { scale: echelleAppui }} transition={transitionFerme}>
        <motion.span className="bascule-bouton" initial={false} animate={{ x: active ? courseBouton : 0 }} transition={transitionRebond} />
      </motion.button>
      <label htmlFor={id} className="bascule-texte">
        <span>{libelle}</span>
        {aide && <small id={`${id}-aide`}>{aide}</small>}
      </label>
    </div>
  );
}

export interface OptionSegmente<T extends string> {
  valeur: T;
  libelle: string;
  icone?: NomIcone;
  /** Nombre affiché après le libellé (écarts, commentaires…). */
  compte?: number;
}

export interface ProprietesSegmente<T extends string> {
  valeur: T;
  options: OptionSegmente<T>[];
  onChange: (valeur: T) => void;
  /** Nom du groupe pour les lecteurs d'écran. */
  libelle: string;
  taille?: "petit" | "moyen";
}

export function Segmente<T extends string>({ valeur, options, onChange, libelle, taille = "moyen" }: ProprietesSegmente<T>) {
  const pastille = useId();
  const boutons = useRef<Array<HTMLButtonElement | null>>([]);
  const rang = Math.max(0, options.findIndex((option) => option.valeur === valeur));
  const toucher = (evenement: KeyboardEvent<HTMLDivElement>) => {
    const cibles: Record<string, number> = { ArrowLeft: rang - 1, ArrowUp: rang - 1, ArrowRight: rang + 1, ArrowDown: rang + 1, Home: 0, End: options.length - 1 };
    if (!(evenement.key in cibles)) return;
    evenement.preventDefault();
    const suivant = (cibles[evenement.key] + options.length) % options.length;
    onChange(options[suivant].valeur);
    boutons.current[suivant]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={libelle} className={`segmente ${taille}`} onKeyDown={toucher}>
      {options.map((option, i) => {
        const choisie = option.valeur === valeur;
        return (
          <button key={option.valeur} ref={(noeud) => { boutons.current[i] = noeud; }} type="button" role="radio" aria-checked={choisie} tabIndex={i === rang ? 0 : -1} className={choisie ? "choisie" : undefined} onClick={() => onChange(option.valeur)}>
            {choisie && <motion.span layoutId={pastille} layoutDependency={valeur} className="segmente-pastille" transition={transitionFerme} />}
            <span className="segmente-texte">
              {option.icone && <Icone nom={option.icone} taille={16} />}
              {option.libelle}
              {option.compte !== undefined && <em className="chiffres">{option.compte}</em>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

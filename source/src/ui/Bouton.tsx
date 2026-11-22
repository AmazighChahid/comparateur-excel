// Boutons : principal, secondaire, discret, danger, marque ; chargement, coche de réussite, secousse de refus ; bouton d'icône avec infobulle et raccourci.
import { useMergeRefs, type Placement } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode, type Ref } from "react";
import { Coche, Icone, type NomIcone } from "./icones";
import { Infobulle } from "./Infobulle";
import { echange, echelleAppui, soulevementSurvol, transitionFerme, useSecousse } from "./mouvement";
import { Touche } from "./Touche";

export type VarianteBouton = "principal" | "secondaire" | "discret" | "danger" | "marque";
export type TailleBouton = "petit" | "moyen" | "grand";
/** État d'une action : « succes » trace une coche, le passage à « refus » secoue le bouton. */
export type EtatBouton = "repos" | "chargement" | "succes" | "refus";

// Motion réserve ces gestionnaires à ses propres gestes.
type AttributsBouton = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart" | "onAnimationEnd" | "onAnimationIteration" | "children">;

export interface ProprietesBouton extends AttributsBouton {
  variante?: VarianteBouton;
  taille?: TailleBouton;
  icone?: NomIcone;
  iconeFin?: NomIcone;
  etat?: EtatBouton;
  /** Raccourci affiché dans le bouton (« Ctrl+S »). */
  raccourci?: string;
  ref?: Ref<HTMLButtonElement>;
  children?: ReactNode;
}

const tailleIcone = (taille: TailleBouton) => (taille === "grand" ? 18 : 16);

export function Bouton({ variante = "secondaire", taille = "moyen", icone, iconeFin, etat = "repos", raccourci, ref, className, disabled, type = "button", children, ...autres }: ProprietesBouton) {
  const [portee, secouer] = useSecousse<HTMLButtonElement>();
  const fusion = useMergeRefs([portee, ref]);
  useEffect(() => {
    if (etat === "refus") secouer();
  }, [etat]);
  const inactif = disabled || etat === "chargement";
  const indicateur = etat === "chargement" ? <span className="rond" /> : etat === "succes" ? <Coche taille={tailleIcone(taille)} /> : null;
  const superpose = indicateur !== null && !icone;
  return (
    <motion.button ref={fusion} type={type} className={`bouton ${variante} ${taille}${className ? ` ${className}` : ""}`} disabled={inactif} aria-busy={etat === "chargement" || undefined} data-superpose={superpose || undefined} whileHover={inactif || variante === "discret" ? undefined : { y: soulevementSurvol }} whileTap={inactif ? undefined : { scale: echelleAppui }} transition={transitionFerme} {...autres}>
      <span className="bouton-contenu">
        {icone && (
          <span className="bouton-icone">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={indicateur ? etat : "icone"} variants={echange} initial="cache" animate="visible" exit="sortie">
                {indicateur ?? <Icone nom={icone} taille={tailleIcone(taille)} />}
              </motion.span>
            </AnimatePresence>
          </span>
        )}
        {children !== undefined && <span className="bouton-texte">{children}</span>}
        {raccourci && <Touche raccourci={raccourci} discret />}
        {iconeFin && <Icone nom={iconeFin} taille={tailleIcone(taille)} />}
      </span>
      {superpose && <span className="bouton-superpose">{indicateur}</span>}
    </motion.button>
  );
}

export interface ProprietesBoutonIcone extends AttributsBouton {
  icone: NomIcone;
  /** Nom de l'action : infobulle et libellé lu par les lecteurs d'écran. */
  libelle: string;
  raccourci?: string;
  variante?: "discret" | "secondaire" | "principal";
  taille?: TailleBouton;
  /** Bouton bascule : enfoncé ou non (aria-pressed). */
  actif?: boolean;
  placementInfobulle?: Placement;
  ref?: Ref<HTMLButtonElement>;
}

export function BoutonIcone({ icone, libelle, raccourci, variante = "discret", taille = "moyen", actif, placementInfobulle, ref, className, type = "button", disabled, ...autres }: ProprietesBoutonIcone) {
  return (
    <Infobulle contenu={libelle} raccourci={raccourci} placement={placementInfobulle}>
      <motion.button ref={ref} type={type} className={`bouton-icone-seul ${variante} ${taille}${actif ? " actif" : ""}${className ? ` ${className}` : ""}`} aria-label={libelle} aria-pressed={actif} disabled={disabled} whileTap={disabled ? undefined : { scale: echelleAppui }} transition={transitionFerme} {...autres}>
        <Icone nom={icone} taille={tailleIcone(taille)} />
      </motion.button>
    </Infobulle>
  );
}

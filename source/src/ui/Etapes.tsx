// Fil d'étapes d'un assistant : étapes faites cochées, anneau de l'étape courante qui glisse, liens qui se remplissent.
import { motion } from "motion/react";
import { useId, type ReactNode } from "react";
import { Coche } from "./icones";
import { transitionFerme, transitionSouple } from "./mouvement";

export interface Etape {
  id: string;
  libelle: string;
  detail?: string;
}

export interface ProprietesEtapes {
  etapes: Etape[];
  courante: string;
  /** Retour à une étape faite ; sans lui, le fil se lit seulement. */
  onChoisir?: (id: string) => void;
  libelle?: string;
}

export function Etapes({ etapes, courante, onChoisir, libelle = "Étapes" }: ProprietesEtapes) {
  const anneau = useId();
  const rang = etapes.findIndex((etape) => etape.id === courante);
  return (
    <ol className="etapes" aria-label={libelle}>
      {etapes.map((etape, i) => {
        const etat = i < rang ? "faite" : i === rang ? "courante" : "a-venir";
        const contenu: ReactNode = (
          <>
            <span className="etape-rond">
              {etat === "courante" && <motion.span layoutId={anneau} layoutDependency={courante} className="etape-anneau" transition={transitionFerme} />}
              {etat === "faite" ? <Coche taille={14} /> : <span className="chiffres">{i + 1}</span>}
            </span>
            <span className="etape-texte">
              <span>{etape.libelle}</span>
              {etape.detail && <small>{etape.detail}</small>}
            </span>
          </>
        );
        return (
          <li key={etape.id} className={`etape ${etat}`} aria-current={etat === "courante" ? "step" : undefined}>
            {onChoisir && etat === "faite" ? <button type="button" className="etape-bouton" onClick={() => onChoisir(etape.id)}>{contenu}</button> : <div className="etape-bouton">{contenu}</div>}
            {i < etapes.length - 1 && (
              <span className="etape-lien" aria-hidden="true">
                <motion.span className="etape-lien-plein" initial={false} animate={{ scaleX: i < rang ? 1 : 0 }} transition={transitionSouple} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

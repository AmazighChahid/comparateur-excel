// Chargement : squelette à reflet à la forme du contenu, barre d'avancement qui nomme l'étape réelle, anneau d'avancement.
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { apparition, transitionImmediate, transitionSouple, useMouvementReduit } from "./mouvement";
import { Compteur, type Ton } from "./Retours";

export interface ProprietesSquelette {
  largeur?: number | string;
  hauteur?: number | string;
  forme?: "ligne" | "bloc" | "cercle";
  /** Paragraphe de lignes, la dernière plus courte. */
  lignes?: number;
}

/** Forme grise à reflet qui tient la place d'un contenu en cours de lecture ; décorative pour les lecteurs d'écran. */
export function Squelette({ largeur, hauteur, forme = "ligne", lignes }: ProprietesSquelette) {
  if (lignes) {
    return (
      <span className="squelette-lignes" aria-hidden="true" style={{ width: largeur }}>
        {Array.from({ length: lignes }, (_, i) => <span key={i} className="squelette ligne" style={{ width: i === lignes - 1 ? "62%" : "100%" }} />)}
      </span>
    );
  }
  return <span className={`squelette ${forme}`} aria-hidden="true" style={{ width: largeur, height: hauteur }} />;
}

const borne = (part: number) => Math.min(1, Math.max(0, part));

export interface ProprietesProgression {
  /** Part faite, de 0 à 1 ; null : durée inconnue, la barre va et vient. */
  valeur: number | null;
  /** Étape en cours, nommée (« Lecture de T_CAT… ») ; son changement s'anime. */
  libelle?: string;
  detail?: ReactNode;
}

export function Progression({ valeur, libelle, detail }: ProprietesProgression) {
  const pourcent = valeur === null ? undefined : Math.round(borne(valeur) * 100);
  return (
    <div className="progression" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcent} aria-valuetext={libelle}>
      <div className="progression-tete">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={libelle ?? ""} className="progression-libelle" variants={apparition} initial="cache" animate="visible" exit="sortie">{libelle}</motion.span>
        </AnimatePresence>
        {pourcent !== undefined && <Compteur valeur={pourcent} unite="%" />}
      </div>
      <div className="progression-piste">
        {valeur === null ? <span className="progression-indeterminee" /> : <motion.span className="progression-barre" initial={{ scaleX: 0 }} animate={{ scaleX: borne(valeur) }} transition={transitionSouple} />}
      </div>
      {detail && <div className="progression-detail">{detail}</div>}
    </div>
  );
}

export interface ProprietesAnneau {
  /** Part faite, de 0 à 1. */
  valeur: number;
  libelle: string;
  taille?: number;
  epaisseur?: number;
  ton?: Extract<Ton, "accent" | "favorable" | "avertissement" | "defavorable">;
  /** Contenu du centre ; par défaut le pourcentage. */
  children?: ReactNode;
}

export function Anneau({ valeur, libelle, taille = 64, epaisseur = 6, ton = "accent", children }: ProprietesAnneau) {
  const reduit = useMouvementReduit();
  const rayon = (taille - epaisseur) / 2;
  const pourcent = Math.round(borne(valeur) * 100);
  return (
    <div className={`anneau ${ton}`} role="progressbar" aria-label={libelle} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pourcent} style={{ width: taille, height: taille }}>
      <svg width={taille} height={taille} viewBox={`0 0 ${taille} ${taille}`} aria-hidden="true">
        <circle className="anneau-piste" cx={taille / 2} cy={taille / 2} r={rayon} strokeWidth={epaisseur} />
        <motion.circle className="anneau-trait" cx={taille / 2} cy={taille / 2} r={rayon} strokeWidth={epaisseur} transform={`rotate(-90 ${taille / 2} ${taille / 2})`} initial={reduit ? false : { pathLength: 0 }} animate={{ pathLength: borne(valeur) }} transition={reduit ? transitionImmediate : transitionSouple} />
      </svg>
      <span className="anneau-centre">{children ?? <Compteur valeur={pourcent} unite="%" />}</span>
    </div>
  );
}

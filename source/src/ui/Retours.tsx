// Lecture d'un état ou d'un écart : pastille par ton (forme et couleur), tendance avec sa lecture, nombre qui défile vers sa valeur.
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, type ReactNode } from "react";
import { Icone, type NomIcone } from "./icones";
import { duree, courbeEntree, useMouvementReduit } from "./mouvement";
import { formaterNombre, type OptionsNombre } from "./nombres";

export type Ton = "favorable" | "defavorable" | "neutre" | "avertissement" | "info" | "accent" | "discret";

/** Couleur CSS d'un jeton enregistré dans une revue ou une préférence ; le jeton « marque » se lit `--signal`. */
export const varCouleur = (jeton: string): string => `var(--${jeton === "marque" ? "signal" : jeton})`;

// Une forme par ton : la couleur n'est jamais seule à porter le sens.
const MARQUES: Record<Ton, string> = {
  favorable: "M6 .5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM5.2 8.7 2.8 6.3l.8-.8 1.6 1.6 3.2-3.2.8.8Z",
  defavorable: "M6 .5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM3.9 3.2 6 5.3l2.1-2.1.7.7L6.7 6l2.1 2.1-.7.7L6 6.7 3.9 8.8l-.7-.7L5.3 6 3.2 3.9Z",
  avertissement: "M6 .8 11.6 11H.4ZM5.4 4.2h1.2v3.6H5.4Zm0 4.5h1.2v1.2H5.4Z",
  info: "M6 .5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM5.3 5h1.4v4H5.3Zm0-2h1.4v1.3H5.3Z",
  neutre: "M6 .5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Zm0 1.8a3.7 3.7 0 1 1 0 7.4 3.7 3.7 0 0 1 0-7.4Z",
  accent: "M6 .3 11.7 6 6 11.7.3 6Z",
  discret: "M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
};

/** Marque d'un ton, 12 px : forme pleine dans la couleur du ton. */
export function MarqueTon({ ton, taille = 12 }: { ton: Ton; taille?: number }) {
  return (
    <svg className={`marque-ton ${ton}`} width={taille} height={taille} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d={MARQUES[ton]} fillRule="evenodd" />
    </svg>
  );
}

/** Étiquette d'un état : la marque du ton, ou une icône, puis le libellé. */
export function Pastille({ ton = "discret", icone, children }: { ton?: Ton; icone?: NomIcone; children: ReactNode }) {
  return (
    <span className={`pastille ${ton}`}>
      {icone ? <Icone nom={icone} taille={14} /> : <MarqueTon ton={ton} />}
      {children}
    </span>
  );
}

export type Sens = "hausse" | "baisse" | "egal" | "plusTot" | "plusTard";
export type Lecture = "favorable" | "defavorable" | "neutre";
const LIBELLES_SENS: Record<Sens, string> = { hausse: "Hausse", baisse: "Baisse", egal: "Égal", plusTot: "Plus tôt", plusTard: "Plus tard" };

export interface ProprietesTendance {
  sens: Sens;
  /** Ce que vaut le sens pour la colonne : il colore la tendance. */
  lecture: Lecture;
  /** Écart déjà formaté, signe compris (« +12 j », « −5,2 % ») ; le signe se lit toujours avec l'icône. */
  valeur?: string;
  /** « pastille » : sur fond teinté ; « texte » : en ligne. */
  forme?: "texte" | "pastille";
}

/** Flèche de tendance avec sa lecture : icône, signe et valeur ; la lecture est dite aux lecteurs d'écran. */
export function Tendance({ sens, lecture, valeur, forme = "texte" }: ProprietesTendance) {
  return (
    <span className={`tendance ${lecture} forme-${forme}`}>
      <Icone nom={sens} taille={forme === "pastille" ? 12 : 14} />
      {valeur && <span className="chiffres">{valeur}</span>}
      <span className="lecteur">{`${LIBELLES_SENS[sens]}, ${lecture === "favorable" ? "favorable" : lecture === "defavorable" ? "défavorable" : "neutre"}`}</span>
    </span>
  );
}

export interface ProprietesCompteur extends OptionsNombre {
  valeur: number;
  /** Mise en forme propre, à la place de formaterNombre. */
  format?: (valeur: number) => string;
}

/** Nombre qui défile vers sa valeur, à chaque changement ; la valeur finale seule est lue par les lecteurs d'écran. */
export function Compteur({ valeur, format, decimales, signe, unite }: ProprietesCompteur) {
  const reduit = useMouvementReduit();
  const courant = useMotionValue(reduit ? valeur : 0);
  const ecrire = (n: number) => (format ? format(n) : formaterNombre(n, { decimales, signe, unite }));
  const texte = useTransform(courant, ecrire);
  useEffect(() => {
    if (reduit) {
      courant.jump(valeur);
      return;
    }
    const defilement = animate(courant, valeur, { duration: duree.defilement, ease: courbeEntree });
    return () => defilement.stop();
  }, [valeur]);
  return (
    <span className="compteur chiffres">
      <motion.span aria-hidden="true">{texte}</motion.span>
      <span className="lecteur">{ecrire(valeur)}</span>
    </span>
  );
}

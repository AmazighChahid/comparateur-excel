// Briques de la galerie : section titrée, carte d'exemple, rangée, bouton d'habillage.
import { motion } from "motion/react";
import type { MouseEvent, ReactNode } from "react";
import { Bouton, BoutonIcone } from "../Bouton";
import { useDire } from "../Messages";
import { basculerHabillage, cascade, useHabillage } from "../mouvement";

export function Section({ id, titre, texte, children }: { id: string; titre: string; texte: string; children: ReactNode }) {
  return (
    <section id={id} className="galerie-section" aria-labelledby={`${id}-titre`}>
      <header>
        <h2 id={`${id}-titre`}>{titre}</h2>
        <p>{texte}</p>
      </header>
      <div className="galerie-grille">{children}</div>
    </section>
  );
}

/** Carte d'exemple : `large` occupe toute la largeur de la grille. */
export function Exemple({ titre, note, large = false, rang = 0, children }: { titre: string; note?: string; large?: boolean; rang?: number; children: ReactNode }) {
  return (
    <motion.article className={`galerie-exemple${large ? " large" : ""}`} variants={cascade} custom={rang} initial="cache" whileInView="visible" viewport={{ once: true, margin: "-40px" }}>
      <h3>{titre}</h3>
      {note && <p className="galerie-note">{note}</p>}
      <div className="galerie-demo">{children}</div>
    </motion.article>
  );
}

export const Rangee = ({ children, colonne = false }: { children: ReactNode; colonne?: boolean }) => <div className={`galerie-rangee${colonne ? " colonne" : ""}`}>{children}</div>;

/** Bascule d'habillage partie du centre du bouton ; un échec est dit, pas tu. */
export function BoutonHabillage({ texte = false }: { texte?: boolean }) {
  const dire = useDire();
  const habillage = useHabillage();
  const libelle = habillage === "sombre" ? "Passer en habillage clair" : "Passer en habillage sombre";
  const basculer = (evenement: MouseEvent<HTMLButtonElement>) => {
    const cadre = evenement.currentTarget.getBoundingClientRect();
    basculerHabillage({ x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 }).catch((raison: unknown) => dire(`Bascule d'habillage impossible : ${raison instanceof Error ? raison.message : String(raison)}`, { ton: "erreur" }));
  };
  const icone = habillage === "sombre" ? "soleil" : "lune";
  return texte ? <Bouton icone={icone} data-essai="basculer-habillage" onClick={basculer}>{libelle}</Bouton> : <BoutonIcone icone={icone} libelle={libelle} placementInfobulle="bottom" data-essai="habillage-entete" onClick={basculer} />;
}

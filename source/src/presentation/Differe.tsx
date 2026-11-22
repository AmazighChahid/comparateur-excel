// Contenu d'une carte qui change de forme (ouverture, page de synthèse, écart) : masqué tant que la carte prend sa nouvelle taille, puis en fondu ; deux contenus ne se superposent jamais.
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { duree, fondu } from "../ui";

/** Temps de la métamorphose d'une carte (ressort de la carte, puis fondu du contenu), en ms. */
const METAMORPHOSE = (duree.ample + duree.standard) * 1000;

export function ContenuDiffere({ className, children }: { className: string; children: ReactNode }) {
  return <motion.div className={className} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { ...fondu, delay: duree.standard } }}>{children}</motion.div>;
}

/** Faux tant que la carte qui vient de naître se métamorphose : ses blocs ne suivent pas encore la disposition (`layout`), sinon ils glisseraient depuis la carte précédente, éparpillés. */
export function useApresMetamorphose(): boolean {
  const [pret, setPret] = useState(false);
  useEffect(() => {
    const minuterie = window.setTimeout(() => setPret(true), METAMORPHOSE);
    return () => window.clearTimeout(minuterie);
  }, []);
  return pret;
}

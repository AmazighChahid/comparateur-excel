// Valeur affichée d'un pas à l'autre : un texte qui porte un seul nombre défile vers le nouveau, un autre texte est remplacé sur place.
import { animate, AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { apparition, courbeEntree, duree, formaterNombre, useMouvementReduit } from "../ui";

interface NombreLu { prefixe: string; signe: string; valeur: number; decimales: number; suffixe: string }

// Un seul nombre, signe compris, groupé par espaces (U+00A0, U+202F) ou non, virgule décimale : « +60,4 k€ », « 1 750,2 », « +7 pts ».
const MOTIF = /^([^\d+−-]*?)([+−-]?)(\d{1,3}(?:[\u00a0\u202f ]\d{3})+|\d+)(?:,(\d+))?([^\d]*)$/;

function lire(texte: string): NombreLu | null {
  const m = MOTIF.exec(texte);
  if (!m) return null;
  const absolu = Number(`${m[3].replace(/[\u00a0\u202f ]/g, "")}.${m[4] ?? "0"}`);
  return { prefixe: m[1], signe: m[2], valeur: m[2] === "-" || m[2] === "−" ? -absolu : absolu, decimales: m[4]?.length ?? 0, suffixe: m[5] };
}

const ecrire = (modele: NombreLu, n: number): string => `${modele.prefixe}${n < 0 ? (modele.signe === "-" ? "-" : "−") : modele.signe === "+" ? "+" : ""}${formaterNombre(Math.abs(n), { decimales: modele.decimales })}${modele.suffixe}`;

/** Texte d'une valeur : défile depuis la valeur précédente quand les deux portent un nombre, sinon glisse en place. */
export function Defilant({ texte, className }: { texte: string; className?: string }) {
  const reduit = useMouvementReduit();
  const [affiche, setAffiche] = useState(texte);
  const precedent = useRef(texte);
  const [cle, setCle] = useState(0);
  useEffect(() => {
    if (precedent.current === texte) return;
    const avant = lire(precedent.current);
    const apres = lire(texte);
    precedent.current = texte;
    if (!avant || !apres || reduit) {
      setAffiche(texte);
      setCle((k) => k + 1);
      return;
    }
    const defilement = animate(avant.valeur, apres.valeur, { duration: duree.defilement, ease: courbeEntree, onUpdate: (n) => setAffiche(ecrire(apres, n)), onComplete: () => setAffiche(texte) });
    return () => defilement.stop();
  }, [texte]);
  return (
    <span className={`pr-defilant chiffres${className ? ` ${className}` : ""}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={cle} variants={apparition} initial="cache" animate="visible" exit="sortie" aria-hidden="true">{affiche}</motion.span>
      </AnimatePresence>
      <span className="lecteur">{texte}</span>
    </span>
  );
}

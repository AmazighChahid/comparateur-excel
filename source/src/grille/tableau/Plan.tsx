// Marges du plan, comme Excel : crochets des groupes, boutons + et − sur la ligne ou colonne de synthèse, boutons de niveau 1, 2, 3.
import type { CSSProperties } from "react";
import type { MarquePlan } from "./modele";

type Sens = "lignes" | "colonnes";

/** Place d'un niveau sur l'axe de la marge, au milieu de sa piste. */
const piste = (niveau: number, pas: number) => (niveau - 1) * pas + pas / 2;

/** Le geste sur un bouton du plan ne doit pas commencer une sélection de cellules. */
const garder = (evenement: { stopPropagation(): void }) => evenement.stopPropagation();

export function MargePlan<T>({ marque, sens, pas, surBascule }: { marque: MarquePlan<T> | undefined; sens: Sens; pas: number; surBascule(id: T, ouvrir: boolean): void }) {
  if (!marque) return null;
  const lignes = sens === "lignes";
  const trait = (niveau: number): CSSProperties => {
    const p = piste(niveau, pas), ouvre = marque.debuts.includes(niveau) ? "50%" : 0, ferme = marque.fins.includes(niveau) ? "50%" : 0;
    return lignes ? { left: p, top: ouvre, bottom: ferme } : { top: p, left: ouvre, right: ferme };
  };
  const bout = (niveau: number): CSSProperties => (lignes ? { left: piste(niveau, pas), top: "50%", width: pas / 2 } : { top: piste(niveau, pas), left: "50%", height: pas / 2 });
  return (
    <>
      {marque.traits.map((n) => <span key={`t${n}`} className={`te-plan-trait ${sens}`} style={trait(n)} />)}
      {[...marque.debuts, ...marque.fins].map((n, i) => <span key={`b${i}`} className={`te-plan-bout ${sens}`} style={bout(n)} />)}
      {marque.boutons.map((b) => (
        <button key={`p${b.niveau}`} type="button" tabIndex={-1} className={`te-plan-bouton ${sens}`} style={lignes ? { left: piste(b.niveau, pas) } : { top: piste(b.niveau, pas) }} aria-expanded={b.ouvert} aria-label={b.ouvert ? "Réduire le groupe" : "Développer le groupe"} title={b.ouvert ? "Réduire le groupe (−)" : "Développer le groupe (+)"} onPointerDown={garder} onClick={() => surBascule(b.id, !b.ouvert)}>
          {b.ouvert ? "−" : "+"}
        </button>
      ))}
    </>
  );
}

/** Boutons de niveau : 1 = synthèse seule, le dernier = tout le détail. */
export function Niveaux({ nombre, sens, pas, surNiveau }: { nombre: number; sens: Sens; pas: number; surNiveau(niveau: number): void }) {
  return (
    <>
      {Array.from({ length: nombre }, (_, k) => (
        <button key={k} type="button" className={`te-plan-niveau ${sens}`} style={sens === "lignes" ? { left: piste(k + 1, pas) } : { top: piste(k + 1, pas) }} aria-label={`Afficher le niveau ${k + 1} du plan des ${sens}`} title={`Niveau ${k + 1} du plan des ${sens}`} onPointerDown={garder} onClick={() => surNiveau(k + 1)}>
          {k + 1}
        </button>
      ))}
    </>
  );
}

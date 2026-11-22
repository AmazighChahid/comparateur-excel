// Ligne du corps (ou ligne de total) : marge du plan, numéro, cellules rendues ; elle glisse à sa place quand l'ordre change, jamais pendant le défilement.
import { motion } from "motion/react";
import { memo, type ReactNode } from "react";
import type { ColonneLue } from "../../types";
import { transitionImmediate, transitionSouple } from "../../ui";
import { Cellule } from "./Cellule";
import type { Decor, LigneAffichee } from "./contrat";
import type { Disposition } from "./disposition";
import type { MarquePlan } from "./modele";
import { MargePlan } from "./Plan";
import type { Palette } from "./rendu";

export interface ProprietesLigne {
  ligne: LigneAffichee;
  colonnes: ColonneLue[];
  /** Rang d'affichage (attribut data-r du réticule). */
  rang: number;
  y: number;
  hauteur: number;
  dispo: Disposition;
  palette: Palette;
  bande: string | null;
  rendues: number[];
  /** Sélection qui coupe la ligne, en rangs visibles de colonnes : « c1:c2:haut:bas » ; null hors sélection. */
  selection: string | null;
  /** Rang visible de la colonne active si la cellule active est sur cette ligne, sinon −1. */
  active: number;
  marque: MarquePlan<number> | undefined;
  surBascule(id: number, ouvrir: boolean): void;
  /** Colonnes trouvées par la recherche, « j,j » ; colonne du résultat courant ou −1. */
  trouvees: string;
  courante: number;
  pulsation: { j: number; n: number } | null;
  decor?(ligne: LigneAffichee, colonne: ColonneLue): Decor | null;
  anime: boolean;
  /** Ligne retirée par un repli ou un filtre : elle s'efface à sa place le temps du mouvement. */
  sortante: boolean;
  /** Ligne de total : ni clé ni colonne sur ses cellules, ce ne sont pas des données. */
  total: boolean;
  idCellule(rang: number, j: number): string;
  decorLigne?(ligne: LigneAffichee): ReactNode;
  /** Ligne de synthèse d'un groupe du plan : en gras et teintée dans la vue lisible. */
  synthese: boolean;
}

function LigneTableau(p: ProprietesLigne) {
  const { ligne, dispo, palette, rendues } = p;
  const [c1, c2, haut, bas] = p.selection ? p.selection.split(":").map(Number) : [-1, -1, 0, 0];
  const trouvees = p.trouvees ? p.trouvees.split(",").map(Number) : [];
  const cases: ReactNode[] = [];
  let fin = 0;
  for (const j of rendues) {
    // Colonnes non rendues (virtualisées) : une cale garde la place.
    if (dispo.gauches[j] > fin) cases.push(<div key={`cale${j}`} className="te-cale" style={{ width: dispo.gauches[j] - fin }} />);
    fin = dispo.gauches[j + 1];
    const colonne = p.colonnes[j], v = dispo.rangs[j];
    // Colonne cachée : rang −1, hors de toute sélection (une ligne non choisie porte aussi −1).
    const choisie = v >= 0 && v >= c1 && v <= c2;
    const classes = [choisie && "te-sel", choisie && haut && "te-sh", choisie && bas && "te-sb", choisie && v === c1 && "te-sg", choisie && v === c2 && "te-sd", v >= 0 && v === p.active && "te-active", j === dispo.derniereFigee && "te-derniere-figee", j === dispo.visibles[0] && "te-libelle", trouvees.includes(j) && "te-trouvee", j === p.courante && "te-courante", !dispo.largeurs[j] && "te-cachee"].filter(Boolean).join(" ");
    const donnees = p.total ? {} : { "data-cle": ligne.cle, "data-colonne": colonne.nom, id: p.idCellule(p.rang, j), role: "gridcell", "aria-colindex": v + 1, "aria-selected": choisie };
    cases.push(<Cellule key={j} cellule={ligne.cellules[j]} bande={p.bande} palette={palette} aligne={dispo.alignements?.[j]} largeur={dispo.largeurs[j]} debord={dispo.largeurs[j]} collante={dispo.collantes[j]} classe={classes} data-x={j} decor={p.total ? null : p.decor?.(ligne, colonne)} pulsation={p.pulsation?.j === j ? p.pulsation.n : null} {...donnees} />);
  }
  return (
    <motion.div className={`te-l${p.total ? " te-total" : ""}${p.synthese ? " te-synthese" : ""}`} data-r={p.total ? undefined : p.rang} data-ton={ligne.ton} role="row" aria-rowindex={p.total ? undefined : p.rang + 1} data-niveau={ligne.niveau || undefined} style={{ height: p.hauteur, width: dispo.largeurTotale }} initial={p.anime ? { opacity: 0, y: p.y } : false} animate={{ opacity: p.sortante ? 0 : 1, y: p.y }} transition={p.anime ? transitionSouple : transitionImmediate} aria-hidden={p.sortante || undefined}>
      {dispo.margeLignes > 0 && (
        <div className="te-marge" style={{ width: dispo.margeLignes }}>
          <MargePlan marque={p.marque} sens="lignes" pas={dispo.pas} surBascule={p.surBascule} />
        </div>
      )}
      {/* Repères masqués : la case du numéro, sans largeur, garde l'ancre de la ligne et sa marque (filet à gauche). */}
      <div className={`te-num${c1 >= 0 ? " te-num-sel" : ""}${dispo.largeurNumeros > 0 ? "" : " te-num-nul"}`} style={{ width: dispo.largeurNumeros, left: dispo.margeLignes }} data-numero={p.total ? undefined : ligne.cle}>{dispo.reperes && ligne.numero}{!p.total && p.decorLigne?.(ligne)}</div>
      {cases}
    </motion.div>
  );
}

export const Ligne = memo(LigneTableau);

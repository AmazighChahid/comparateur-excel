// Cellule du tableau : texte affiché, barre de données, icône, note, décor de l'appelant, bordures, pulsation quand on l'atteint.
import { motion } from "motion/react";
import type { HTMLAttributes, ReactNode } from "react";
import type { CelluleLue } from "../../types";
import { duree, courbeEntree } from "../../ui";
import type { Decor } from "./contrat";
import { IconeMfc } from "./IconesMfc";
import { alignement, apparence, apparenceVide, largeurTexte, type Alignement, type Palette } from "./rendu";

const NUMERIQUES = new Set(["nombre", "taux", "date", "heure", "duree"]);

export interface ProprietesCellule extends HTMLAttributes<HTMLDivElement> {
  cellule: CelluleLue | null;
  bande: string | null;
  palette: Palette;
  /** Largeur de la case et largeur sur laquelle son texte peut déborder, en px. */
  largeur: number;
  debord: number;
  /** Position collante à gauche (colonne figée), en px ; null : la cellule défile. */
  collante: number | null;
  classe?: string;
  decor?: Decor | null;
  /** Alignement de la colonne dans la vue lisible (choix de l'utilisateur ou selon le contenu). */
  aligne?: Alignement;
  /** Numéro de pulsation : chaque nouveau numéro rejoue l'anneau. */
  pulsation?: number | null;
  children?: ReactNode;
}

export function Cellule({ cellule, bande, palette, largeur, debord, collante, classe = "", decor, aligne, pulsation, children, style, ...attributs }: ProprietesCellule) {
  const ap = cellule ? apparence(cellule, bande, palette, aligne) : apparenceVide(bande, palette);
  const mfc = cellule?.mfc, z = palette.zoom;
  const barre = mfc?.barreDonnees;
  // Barre de données : couleur d'Excel en vue fidèle, celle de l'application en vue lisible ; son dégradé s'éteint vers la surface de la feuille.
  const teinte = barre ? (palette.lisible ? "var(--grille-barre)" : barre.couleur) : "", eteinte = palette.lisible ? palette.feuille : "white";
  const deborde = debord > largeur;
  const aligneGauche = cellule ? (palette.lisible && aligne ? aligne : alignement(cellule, palette.lisible)) === "gauche" : true;
  // Texte sur une ligne : l'espace insécable devient une espace simple, sans effet sur la coupure ; Arial Narrow gras, qui remplace Aptos Narrow, la rend deux fois trop large.
  const texte = !cellule || cellule.style.renvoi ? cellule?.texte : cellule.texte.replace(/\u00a0/g, " ");
  // Nombre ou date trop large pour la case : des « # » à sa largeur, comme Excel ; la valeur entière en infobulle.
  const place = largeur - (palette.lisible ? 16 : 6) * z - (mfc?.icone ? 17 * z : 0);
  const dieses = cellule && texte && largeur > 0 && NUMERIQUES.has(cellule.nature) && !cellule.style.renvoi && !mfc?.valeurMasquee && largeurTexte(cellule, texte, z, palette.lisible) > place ? "#".repeat(Math.max(1, Math.floor(place / largeurTexte(cellule, "#", z, palette.lisible)))) : null;
  return (
    <div className={`te-c ${ap}${collante === null ? "" : " te-figee"}${deborde ? " te-deborde" : ""}${pulsation ? " te-visee" : ""}${decor?.classe ? " " + decor.classe : ""} ${classe}`} style={{ width: largeur, left: collante ?? undefined, ...style }} {...attributs}>
      {barre && <span className={`te-barre${barre.negatif ? " negative" : ""}`} style={{ width: `calc(${barre.part * 100}% - 4px)`, background: barre.degrade ? `linear-gradient(90deg, ${teinte}, color-mix(in srgb, ${teinte} 12%, ${eteinte}))` : teinte, borderColor: teinte }} />}
      {mfc?.icone && (
        <span className="te-icone-mfc" style={{ marginRight: aligneGauche ? 3 * z : "auto" }}>
          <IconeMfc jeu={mfc.icone.jeu} rang={mfc.icone.rang} sur={mfc.icone.sur} taille={Math.round(14 * z)} />
        </span>
      )}
      {cellule && !mfc?.valeurMasquee && <span className="te-t" style={deborde ? { width: debord - 6 * z } : undefined} title={dieses ? texte : undefined}>{dieses ?? texte}</span>}
      {cellule?.note && <span className="te-note" title={cellule.note} />}
      {decor?.marqueur && <span className="te-marqueur">{decor.marqueur}</span>}
      <span className="te-bords" />
      {pulsation ? <motion.span key={pulsation} className="te-pulsation" initial={{ opacity: 0, scale: 1.3 }} animate={{ opacity: [0, 1, 0.25, 1, 0], scale: [1.3, 1, 1.12, 1, 1] }} transition={{ duration: duree.ample * 3.5, ease: courbeEntree, times: [0, 0.25, 0.5, 0.75, 1] }} /> : null}
      {children}
    </div>
  );
}

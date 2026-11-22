// Bandeau des segments au-dessus du tableau : un segment par colonne, dans l'ordre d'ajout ; replié, une ligne qui dit la sélection de chacun et se déplie d'un clic.
import { AnimatePresence, motion } from "motion/react";
import { Fragment, useMemo } from "react";
import type { Affichage, ColonneLue, ReglageColonne, SegmentColonne } from "../../types";
import { BoutonIcone, Icone, transitionSouple } from "../../ui";
import type { LigneAffichee } from "../tableau";
// Modules purs importés directement : l'index de tableau\ charge les composants et leurs feuilles de style.
import { filtrer } from "../tableau/modele";
import { testeur, type Testeur } from "../tableau/regles";
import { familleDe, textesQuiPassent } from "../tableau/valeurs";
import { comptesParTexte, poserTextes, resumeSegment, tuilesDe } from "./modele";
import { Segment } from "./Segment";
import "./segments.css";

export interface ProprietesSegments {
  affichage: Affichage;
  modifier(patch: Partial<Affichage>): void;
  /** Lignes de la grille (filtres de lignes appliqués) : valeurs des tuiles et nombres de lignes. */
  lignes: LigneAffichee[];
  colonnes: ColonneLue[];
  reglages: Record<string, ReglageColonne>;
}

const AUCUN: SegmentColonne[] = [];

export function Segments({ affichage, modifier, lignes, colonnes, reglages }: ProprietesSegments) {
  const segments = affichage.segments ?? AUCUN, replies = !!affichage.segmentsReplies;
  // Par segment : tuiles, textes retenus (une règle de l'en-tête s'y lit en valeurs) et lignes de chaque texte sous les filtres des autres colonnes.
  const vues = useMemo(() => {
    const index = new Map(colonnes.map((c, j) => [c.nom, j]));
    const textes = new Map<number, Set<string>>(), tests = new Map<number, Testeur>();
    for (const [nom, retenus] of Object.entries(affichage.filtres ?? {})) { const j = index.get(nom); if (j !== undefined) textes.set(j, new Set(retenus)); }
    for (const [nom, regle] of Object.entries(affichage.regles ?? {})) { const j = index.get(nom); if (j !== undefined) tests.set(j, testeur(regle, lignes.map((l) => l.cellules[j]))); }
    const tous = lignes.map((_, r) => r);
    const sauf = <T,>(carte: Map<number, T>, j: number) => new Map([...carte].filter(([k]) => k !== j));
    return segments.flatMap((s) => {
      const j = index.get(s.colonne);
      if (j === undefined) return [];
      const reglage = reglages[s.colonne], niveau = familleDe(reglage?.type) === "date" ? s.niveau ?? "mois" : null;
      const tuiles = tuilesDe(lignes, j, niveau, reglage?.type === "categorie" ? reglage.ordre : []);
      const passe = tests.get(j), retenus = passe ? textesQuiPassent(lignes, j, passe) : textes.get(j) ?? null;
      return [{ segment: s, niveau, tuiles, retenus, comptes: comptesParTexte(lignes, filtrer(tous, lignes, sauf(textes, j), sauf(tests, j)), j) }];
    });
  }, [segments, lignes, colonnes, reglages, affichage.filtres, affichage.regles]);
  const changerSegments = (suivants: SegmentColonne[]) => modifier({ segments: suivants });
  return (
    <AnimatePresence initial={false}>
      {vues.length > 0 && (
        <motion.div key="bandeau" className="sg-bandeau" data-essai="bandeau-segments" data-replie={replies || undefined} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionSouple}>
          <AnimatePresence initial={false}>
            {replies ? (
              <motion.button key="replie" type="button" className="sg-ligne" data-essai="segments-replies" aria-label="Déplier les segments" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionSouple} onClick={() => modifier({ segmentsReplies: false })}>
                <Icone nom="tableauDeBord" taille={14} />
                {vues.map((v, k) => <Fragment key={v.segment.colonne}>{k > 0 && <span className="sg-ligne-separateur" aria-hidden="true">·</span>}<span className="sg-ligne-segment"><b>{v.segment.colonne}</b>{` : ${resumeSegment(v.tuiles, v.retenus)}`}</span></Fragment>)}
                <Icone nom="chevronBas" taille={14} />
              </motion.button>
            ) : (
              <motion.div key="ouvert" className="sg-ouvert" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionSouple}>
                <div className="sg-rail">
                  <AnimatePresence initial={false} mode="popLayout">
                    {vues.map((v) => <Segment key={v.segment.colonne} colonne={v.segment.colonne} tuiles={v.tuiles} retenus={v.retenus} comptes={v.comptes} niveau={v.niveau} surFiltre={(retenus) => modifier(poserTextes(affichage, v.segment.colonne, retenus))} surNiveau={(niveau) => changerSegments(segments.map((s) => (s.colonne === v.segment.colonne ? { ...s, niveau } : s)))} retirer={() => changerSegments(segments.filter((s) => s.colonne !== v.segment.colonne))} />)}
                  </AnimatePresence>
                </div>
                <BoutonIcone icone="chevronHaut" taille="petit" libelle="Replier les segments" onClick={() => modifier({ segmentsReplies: true })} data-essai="replier-segments" />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

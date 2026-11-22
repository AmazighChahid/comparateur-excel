// Carte « Annoter » de la grille : zone de texte, rectangle, ellipse, flèche (l'outil choisi ferme la carte) ; annotations sans ancre.
import { AnimatePresence, motion } from "motion/react";
import type { Annotation } from "../../types";
import { BoutonIcone, Icone, Touche, apparition, type NomIcone } from "../../ui";
import { LIBELLES, TOUCHES, type Sorte } from "./modele";

const ICONES: Record<Sorte, NomIcone> = { texte: "zoneTexte", rectangle: "rectangle", ellipse: "ellipse", fleche: "fleche" };
const SORTES: Sorte[] = ["texte", "rectangle", "ellipse", "fleche"];

interface Proprietes {
  outil: Sorte | null; editable: boolean; orphelines: Annotation[];
  surOutil(sorte: Sorte): void;
  surSupprimer(id: string): void;
}

function SansAncre({ orphelines, editable, surSupprimer }: Pick<Proprietes, "orphelines" | "editable" | "surSupprimer">) {
  return (
    <div className="an-orphelines" data-essai="liste-sans-ancre">
      <h4>Annotations sans cellule</h4>
      <p>Leur cellule n'existe pas face à cette version : ligne absente ou colonne disparue.</p>
      <ul>
        <AnimatePresence initial={false}>
          {orphelines.map((a) => (
            <motion.li key={a.id} layout variants={apparition} initial="cache" animate="visible" exit="sortie">
              <Icone nom={ICONES[a.sorte]} taille={16} />
              <span className="an-orpheline-texte">{a.texte || LIBELLES[a.sorte]}<small>{`${a.cle.toUpperCase()} · ${a.colonne}`}</small></span>
              {editable && <BoutonIcone icone="supprimer" taille="petit" libelle="Supprimer l'annotation" onClick={() => surSupprimer(a.id)} />}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

/** Contenu de la carte « Annoter » : les quatre outils, puis les annotations sans ancre s'il y en a. */
export function OutilsAnnoter({ outil, editable, orphelines, surOutil, surSupprimer }: Proprietes) {
  return (
    <div className="an-annoter" data-essai="barre-annotations">
      {editable ? (
        <div className="an-outils-liste" role="group" aria-label="Outils d'annotation">
          {SORTES.map((s) => (
            <button key={s} type="button" className="an-outil" aria-pressed={outil === s} onClick={() => surOutil(s)} data-outil={s}>
              <Icone nom={ICONES[s]} taille={16} />
              <span>{LIBELLES[s]}</span>
              <Touche raccourci={TOUCHES[s]} discret />
            </button>
          ))}
        </div>
      ) : (
        <p className="an-annoter-vide">Annotations en lecture seule, ou masquées dans « Affichage ».</p>
      )}
      {orphelines.length > 0 && <SansAncre orphelines={orphelines} editable={editable} surSupprimer={surSupprimer} />}
    </div>
  );
}

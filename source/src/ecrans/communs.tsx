// Briques des écrans du parcours : liste à choix au clavier, aperçu d'un tableau, marque de l'outil, formats de date et de taille.
import { motion } from "motion/react";
import { useId, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import icone from "../icone.svg";
import type { ClasseurOuvert, ResumeTableau, TableauLu } from "../types";
import { cascade, formaterNombre, transitionFerme } from "../ui";

const FORMAT_HEURE = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

// La date en clair est la règle commune de l'état : un seul format pour tous les écrans.
export { dateLisible } from "../etat";

export const heureLisible = (iso: string): string => FORMAT_HEURE.format(new Date(iso));

export function tailleLisible(octets: number): string {
  if (octets < 1024) return formaterNombre(octets, { unite: "o" });
  if (octets < 1024 * 1024) return formaterNombre(octets / 1024, { decimales: 0, unite: "Ko" });
  return formaterNombre(octets / 1024 / 1024, { decimales: 1, unite: "Mo" });
}

export const pluriel = (n: number, mot: string, forme = `${mot}s`): string => `${formaterNombre(n)}\u00a0${n > 1 ? forme : mot}`;

/** Tableaux de données d'un classeur : sans `T_Revue`, le tableau de mémoire que l'outil écrit dans l'onglet Revue. */
export const tableauxDeDonnees = (classeur: ClasseurOuvert): ResumeTableau[] => classeur.tableaux.filter((t) => !/^T_Revue(_?\d+)?$/i.test(t.nom));

export const texteErreur = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Marque de l'outil en tête des écrans. */
export function Marque() {
  return (
    <div className="ec-marque">
      <img className="ec-logo" src={icone} alt="" width={30} height={30} />
      <b>Comparateur Excel</b>
    </div>
  );
}

export interface ProprietesListeChoix<T> {
  elements: T[];
  cle: (element: T) => string;
  choisi: string | null;
  onChoisir: (cle: string) => void;
  /** Entrée ou double-clic sur l'élément choisi. */
  onValider?: (cle: string) => void;
  libelle: string;
  rendu: (element: T, choisi: boolean) => ReactNode;
  /** Nom de transition de vue porté par l'élément choisi : il glisse vers sa place à l'écran suivant. */
  transition?: string;
  essai?: string;
}

/** Liste à choix unique : ↑ ↓ Début Fin déplacent le choix, Entrée valide ; le choix glisse d'un élément à l'autre. */
export function ListeChoix<T>({ elements, cle, choisi, onChoisir, onValider, libelle, rendu, transition, essai }: ProprietesListeChoix<T>) {
  const id = useId();
  const pastille = useId();
  const liste = useRef<HTMLDivElement>(null);
  const rang = elements.findIndex((e) => cle(e) === choisi);
  const toucher = (evenement: KeyboardEvent<HTMLDivElement>) => {
    const cibles: Record<string, number> = { ArrowDown: Math.min(elements.length - 1, rang + 1), ArrowUp: Math.max(0, rang - 1), Home: 0, End: elements.length - 1 };
    if (evenement.key in cibles && elements.length) {
      evenement.preventDefault();
      const suivant = cle(elements[cibles[evenement.key]]);
      onChoisir(suivant);
      liste.current?.querySelector(`[data-cle="${CSS.escape(suivant)}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (evenement.key === "Enter" && choisi !== null && onValider) {
      evenement.preventDefault();
      onValider(choisi);
    }
  };
  return (
    <div ref={liste} role="listbox" aria-label={libelle} tabIndex={0} className="ec-liste" aria-activedescendant={rang >= 0 ? `${id}-${rang}` : undefined} onKeyDown={toucher} data-essai={essai}>
      {elements.map((element, i) => {
        const c = cle(element);
        const actif = c === choisi;
        const style: CSSProperties | undefined = actif && transition ? { viewTransitionName: transition } : undefined;
        return (
          <motion.div key={c} id={`${id}-${i}`} role="option" aria-selected={actif} data-cle={c} className={`ec-option${actif ? " choisie" : ""}`} variants={cascade} custom={i} initial="cache" animate="visible" style={style} onClick={() => onChoisir(c)} onDoubleClick={() => onValider?.(c)}>
            {actif && <motion.span layoutId={pastille} className="ec-option-pastille" transition={transitionFerme} />}
            <div className="ec-option-corps">{rendu(element, actif)}</div>
          </motion.div>
        );
      })}
    </div>
  );
}

const ALIGNEES = new Set(["nombre", "taux", "date", "heure", "duree"]);

/** Aperçu des premières lignes d'un tableau lu : en-têtes figés, textes tels qu'Excel les affiche. */
export function Apercu({ tableau, total }: { tableau: TableauLu; total: number }) {
  return (
    <div className="ec-apercu">
      <div className="ec-apercu-defile">
        <table>
          <thead>
            <tr>{tableau.colonnes.map((c) => <th key={c.nom} scope="col">{c.nom}</th>)}</tr>
          </thead>
          <tbody>
            {tableau.lignes.map((ligne) => (
              <tr key={ligne.numero}>{ligne.cellules.map((cellule, j) => <td key={j} className={ALIGNEES.has(cellule.nature) ? "droite" : undefined}>{cellule.texte}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ec-apercu-pied">{tableau.lignes.length < total ? `${pluriel(tableau.lignes.length, "première ligne", "premières lignes")} sur ${formaterNombre(total)}` : pluriel(total, "ligne")}</p>
    </div>
  );
}

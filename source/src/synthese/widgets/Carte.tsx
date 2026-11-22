// Carte d'un widget de données : titre, source, corps ; source introuvable dite à la place du contenu, avec de quoi reconfigurer.
import { motion } from "motion/react";
import { useMemo, type ReactNode } from "react";
import { useComparaisons, useSession } from "../../etat";
import { apparition, Bouton, Icone } from "../../ui";
import { SourceAbsente, type Contexte } from "../donnees";
import type { Source } from "../modele";

/** Revue et comparaisons chargées : ce que lisent les widgets de données. */
export function useContexte(): Contexte {
  const { revue } = useSession();
  const comparaisons = useComparaisons();
  if (!revue) throw new Error("Widget de synthèse affiché sans revue ouverte.");
  return { revue, comparaisons };
}

/** Ligne de source sous le titre : tableau, principale face à la version. */
export function sourceEnTexte(ctx: Contexte, r: Pick<Source, "comparaison" | "version">): string {
  const tableau = ctx.comparaisons.find((c) => c.comparaison.id === r.comparaison)?.comparaison.tableau;
  const version = ctx.revue.versions.find((v) => v.id === r.version)?.libelle;
  return [tableau ?? "Toute la revue", version ? `${ctx.revue.principal.libelle} face à ${version}` : ""].filter(Boolean).join(" · ");
}

/** « de Septembre à Octobre » : libellés des deux versions, l'année commune retirée. */
export function deA(depart: string, arrivee: string): string {
  const annee = /\s(\d{4})$/;
  const a = annee.exec(depart)?.[1], b = annee.exec(arrivee)?.[1];
  return a && a === b ? `de ${depart.replace(annee, "")} à ${arrivee.replace(annee, "")}` : `de ${depart} à ${arrivee}`;
}

export function Carte({ titre, source, children, classe = "" }: { titre: string; source: string; children: ReactNode; classe?: string }) {
  return (
    <div className={`sy-w ${classe}`}>
      <header className="sy-w-tete">
        <h3 title={titre}>{titre}</h3>
        <p title={source}>{source}</p>
      </header>
      <div className="sy-w-corps">{children}</div>
    </div>
  );
}

/** Source introuvable : le widget le dit, en clair, et propose de le reconfigurer ; la page reste entière. */
export function Absent({ titre, message, onReconfigurer }: { titre: string; message: string; onReconfigurer: (() => void) | null }) {
  return (
    <div className="sy-w sy-absent" role="alert" data-essai="source-absente">
      <motion.div className="sy-absent-corps" variants={apparition} initial="cache" animate="visible">
        <Icone nom="avertissement" taille={22} />
        <strong>{titre}</strong>
        <p>{message}</p>
        {onReconfigurer && <Bouton taille="petit" icone="reglages" className="sy-sans-glisse" onClick={onReconfigurer}>Reconfigurer</Bouton>}
      </motion.div>
    </div>
  );
}

/** Ce dont dépendent les données d'un widget : ses réglages, les comparaisons chargées, les commentaires et les versions de la revue. Une modification étrangère (une page, un autre widget) ne les recalcule pas. */
export const dependancesDe = (ctx: Contexte, r: object): unknown[] => [r, ctx.comparaisons, ctx.revue.commentaires, ctx.revue.principal, ctx.revue.versions];

/** Calcule les données d'un widget une fois par changement de `deps` ; une source introuvable rend `Absent`, toute autre erreur remonte. Le rendu est gardé tant que les données ne changent pas : le widget ne se redessine pas à chaque modification de la revue. */
export function Donnees<T>({ titre, calcul, deps, onReconfigurer, children }: { titre: string; calcul: () => T; deps: unknown[]; onReconfigurer: (() => void) | null; children: (donnees: T) => ReactNode }) {
  const resultat = useMemo((): { donnees: T } | { absent: string } => {
    try {
      return { donnees: calcul() };
    } catch (erreur) {
      if (erreur instanceof SourceAbsente) return { absent: erreur.message };
      throw erreur;
    }
  }, deps);
  return useMemo(() => ("absent" in resultat ? <Absent titre={titre} message={resultat.absent} onReconfigurer={onReconfigurer} /> : <>{children(resultat.donnees)}</>), [resultat, titre, onReconfigurer]);
}

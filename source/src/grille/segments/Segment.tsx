// Un segment du bandeau : titre, « Effacer la sélection », « Retirer le segment », regroupement des dates, tuiles des valeurs avec leur nombre de lignes ; clic pour retenir une valeur, Ctrl+clic pour en ajouter.
import { motion } from "motion/react";
import { BoutonIcone, formaterNombre, Segmente, transitionSouple } from "../../ui";
import type { NiveauDate } from "../tableau/valeurs";
import { apresClic, compteTuile, etatTuile, type Tuile } from "./modele";

export interface ProprietesSegment {
  colonne: string;
  tuiles: Tuile[];
  /** Textes retenus de la colonne (ceux qui passent sa règle quand elle en porte une) ; null : aucun filtre. */
  retenus: ReadonlySet<string> | null;
  /** Lignes de chaque texte sous les filtres des autres colonnes. */
  comptes: Map<string, number>;
  /** Regroupement d'une colonne de dates ; null pour une autre colonne. */
  niveau: NiveauDate | null;
  surFiltre(retenus: Set<string> | null): void;
  surNiveau(niveau: NiveauDate): void;
  retirer(): void;
}

export function Segment({ colonne, tuiles, retenus, comptes, niveau, surFiltre, surNiveau, retirer }: ProprietesSegment) {
  return (
    <motion.section layout="position" className="sg-segment" aria-label={`Segment « ${colonne} »`} data-essai="segment" data-colonne={colonne} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={transitionSouple}>
      <header className="sg-tete">
        <span className="sg-titre" title="Clic : retenir une valeur · Ctrl+clic : en ajouter ou en retirer">{colonne}</span>
        <BoutonIcone icone="filtre" taille="petit" libelle="Effacer la sélection" disabled={!retenus} actif={!!retenus} onClick={() => surFiltre(null)} data-essai="effacer-segment" />
        <BoutonIcone icone="fermer" taille="petit" libelle="Retirer le segment" onClick={retirer} data-essai="retirer-segment" />
      </header>
      {niveau && <Segmente libelle="Regrouper par" taille="petit" valeur={niveau} onChange={surNiveau} options={[{ valeur: "annee", libelle: "Année" }, { valeur: "trimestre", libelle: "Trim." }, { valeur: "mois", libelle: "Mois" }]} />}
      <div className="sg-tuiles" role="group" aria-label={`Valeurs de « ${colonne} »`}>
        {tuiles.map((t) => {
          const etat = etatTuile(t, retenus), n = compteTuile(t, comptes);
          return (
            <motion.button key={t.cle} layout="position" type="button" className={`sg-tuile${etat === "oui" ? " retenue" : etat === "partiel" ? " partielle" : ""}${n ? "" : " sans"}`} data-cle={t.cle} aria-pressed={etat === "oui" ? true : etat === "partiel" ? "mixed" : false} title={t.libelle} onClick={(e) => surFiltre(apresClic(t, tuiles, retenus, e.ctrlKey || e.metaKey))} transition={transitionSouple}>
              <span className="sg-tuile-texte">{t.libelle}</span>
              <span className="sg-tuile-nombre chiffres">{formaterNombre(n)}</span>
            </motion.button>
          );
        })}
      </div>
    </motion.section>
  );
}

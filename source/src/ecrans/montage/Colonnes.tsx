// Correspondance des colonnes, à droite sous le bilan : écarts seuls à traiter (sans pendant, lien proche à valider), traités gardés en place ; colonnes rapprochées repliées en une ligne ; colonnes de la version comparée sans pendant.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { Correspondance, LienColonne, TableauLu } from "../../types";
import { Bascule, Bouton, cascade, Icone, Liste, Pastille } from "../../ui";
import { pluriel } from "../communs";

const AUCUNE = "∅";
export const aTraiter = (l: LienColonne) => !l.ignoree && (l.confiance === "aucune" || l.confiance === "proche");

/** Associe `principale` à `comparee` ; la colonne comparée quitte son ancien lien. Les orphelines sont recalculées. */
export function associer(c: Correspondance, principale: string, comparee: string | null, toutes: string[]): Correspondance {
  const liens = c.liens.map((l): LienColonne => {
    if (l.principale === principale) return { ...l, comparee, confiance: comparee === null ? "aucune" : "manuelle" };
    return comparee !== null && l.comparee === comparee ? { ...l, comparee: null, confiance: "aucune" } : l;
  });
  return { liens, orphelines: toutes.filter((nom) => !liens.some((l) => l.comparee === nom)) };
}

interface Proprietes { proposee: Correspondance; correspondance: Correspondance; comparee: TableauLu; version: string; onChange: (c: Correspondance) => void }

export function Colonnes({ proposee, correspondance, comparee, version, onChange }: Proprietes) {
  const [deplie, setDeplie] = useState(false);
  // Écarts de la proposition : ils restent sous les yeux une fois traités, pour qu'on voie ce qui a été décidé.
  const ecarts = new Set(proposee.liens.filter(aTraiter).map((l) => l.principale));
  const restants = correspondance.liens.filter((l) => ecarts.has(l.principale) && aTraiter(l)).length;
  const rapprochees = correspondance.liens.filter((l) => !ecarts.has(l.principale));
  const toutes = comparee.colonnes.map((c) => c.nom);
  const changer = (principale: string, maj: Partial<LienColonne>) => onChange({ ...correspondance, liens: correspondance.liens.map((x) => (x.principale === principale ? { ...x, ...maj } : x)) });

  const note = (l: LienColonne): string => (l.ignoree ? "Ignorée" : l.confiance === "aucune" ? `Sans pendant dans ${version}` : l.confiance === "proche" ? "En-tête voisin : à valider" : l.confiance === "manuelle" ? "Associée à la main" : "Même en-tête");
  const ligne = (l: LienColonne, i: number) => (
    <motion.div key={l.principale} className={`mo-col${l.ignoree ? " ignoree" : ""}${aTraiter(l) ? " alerte" : ""}`} variants={cascade} custom={i} initial="cache" animate="visible" layout="position" data-colonne={l.principale} data-confiance={l.confiance}>
      <div className="mo-col-tete">
        <span className={`mo-confiance ${l.ignoree ? "manuelle" : l.confiance}`}><Icone nom={aTraiter(l) ? "avertissement" : "coche"} taille={16} /></span>
        <span className="mo-col-nom"><b>{l.principale}</b><small>{note(l)}</small></span>
      </div>
      <Liste libelle={`Pendant de ${l.principale}`} libelleMasque valeur={l.comparee ?? AUCUNE} desactive={l.ignoree} options={[{ valeur: AUCUNE, libelle: "Aucune colonne" }, ...toutes.map((nom) => ({ valeur: nom, libelle: nom }))]} onChange={(choix) => onChange(associer(correspondance, l.principale, choix === AUCUNE ? null : choix, toutes))} />
      <div className="mo-col-actions">
        {l.confiance === "proche" && !l.ignoree && <Bouton variante="secondaire" taille="petit" icone="coche" onClick={() => changer(l.principale, { confiance: "manuelle" })}>Valider</Bouton>}
        <Bascule libelle="Ignorer" active={l.ignoree} onChange={(ignoree) => changer(l.principale, { ignoree })} />
      </div>
    </motion.div>
  );

  return (
    <section className="mo-volet" aria-label="Correspondance des colonnes" data-essai="correspondance">
      <header className="mo-volet-tete">
        <h2>Colonnes</h2>
        {restants > 0 ? <Pastille ton="avertissement" icone="avertissement">{pluriel(restants, "écart", "écarts")} à traiter</Pastille> : <Pastille ton="favorable" icone="coche">{ecarts.size ? "Écarts traités" : "Aucun écart"}</Pastille>}
      </header>
      {ecarts.size > 0 && <div className="mo-cols">{correspondance.liens.filter((l) => ecarts.has(l.principale)).map(ligne)}</div>}
      {correspondance.orphelines.length > 0 && (
        <div className="mo-orphelines" data-essai="orphelines">
          <h3>Seulement dans {version}</h3>
          <ul>{correspondance.orphelines.map((nom) => <li key={nom}><Pastille ton="discret" icone="colonnes">{nom}</Pastille></li>)}</ul>
          <p className="ac-note">Non comparées ; pour en rapprocher une, choisissez-la comme pendant ci-dessus.</p>
        </div>
      )}
      <button type="button" className="mo-replie" aria-expanded={deplie} onClick={() => setDeplie(!deplie)} data-essai="colonnes-rapprochees">
        <Icone nom={deplie ? "chevronBas" : "chevronDroite"} taille={16} />
        <span><b>{pluriel(rapprochees.length, "colonne rapprochée", "colonnes rapprochées")}</b> par leur en-tête</span>
      </button>
      <AnimatePresence initial={false}>
        {deplie && (
          <motion.div key="rapprochees" className="mo-cols mo-rapprochees" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            {rapprochees.map(ligne)}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

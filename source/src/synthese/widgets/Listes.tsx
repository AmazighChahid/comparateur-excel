// Widgets en liste : principaux écarts (un clic mène à la cellule) et extrait du tableau, écarts marqués.
import { motion } from "motion/react";
import { sensDe, SUIVI, useActions } from "../../etat";
import { cascade, Icone, Tendance } from "../../ui";
import { extrait, principaux } from "../donnees";
import type { ReglagesPrincipaux, ReglagesTableau } from "../modele";
import { Carte, dependancesDe, Donnees, sourceEnTexte, useContexte } from "./Carte";

type Reconfigurer = (() => void) | null;

export function Principaux({ r, onReconfigurer }: { r: ReglagesPrincipaux; onReconfigurer: Reconfigurer }) {
  const ctx = useContexte();
  const actions = useActions();
  const titre = r.titre || (r.colonne ? `Principaux écarts · ${r.colonne}` : "Principaux écarts");
  return (
    <Donnees titre={titre} calcul={() => principaux(ctx, r)} deps={dependancesDe(ctx, r)} onReconfigurer={onReconfigurer}>
      {(d) => (
        <Carte titre={titre} source={`${sourceEnTexte(ctx, r)} · ${d.elements.length} sur ${d.total}`}>
          {d.elements.length === 0 ? <p className="sy-rien">Aucun écart {r.significatifs ? "significatif " : ""}à montrer.</p> : (
            <ol className="sy-principaux">
              {d.elements.map(({ ecart: e, ligne, commentaire, suivi, justifie }, i) => (
                <motion.li key={`${e.cle}|${e.colonne}`} variants={cascade} custom={i} initial="cache" animate="visible">
                  <button type="button" className="sy-principal sy-sans-glisse" title="Aller à la cellule dans le tableau" onClick={() => { actions.afficher(r.comparaison, r.version); actions.viser({ cle: e.cle, colonne: e.colonne }); }}>
                    <span className="sy-principal-tete">
                      <strong>{ligne}</strong>
                      {suivi && <span className={`sy-statut ${SUIVI.ton}`} title={SUIVI.libelle}><Icone nom={SUIVI.icone} taille={12} /></span>}
                      {justifie && <span className="sy-statut favorable" title="Justifié"><Icone nom="coche" taille={12} /></span>}
                      <em>{e.colonne}</em>
                      <Tendance sens={sensDe(e) ?? "egal"} lecture={e.lecture} valeur={e.libelleRelatif ? `${e.libelle} (${e.libelleRelatif})` : e.libelle} />
                    </span>
                    <span className="sy-principal-valeurs">{e.avant || "vide"} <Icone nom="suivant" taille={12} /> {e.apres || "vide"}</span>
                    {commentaire && <span className="sy-principal-commentaire"><Icone nom="commentaire" taille={12} />{commentaire}</span>}
                  </button>
                </motion.li>
              ))}
            </ol>
          )}
        </Carte>
      )}
    </Donnees>
  );
}

const ETATS = { commune: "", ajoutee: "Ligne ajoutée", supprimee: "Ligne supprimée", nonRapprochee: "Ligne non rapprochée" } as const;

export function Extrait({ r, onReconfigurer }: { r: ReglagesTableau; onReconfigurer: Reconfigurer }) {
  const ctx = useContexte();
  const titre = r.titre || "Extrait du tableau";
  return (
    <Donnees titre={titre} calcul={() => extrait(ctx, r)} deps={dependancesDe(ctx, r)} onReconfigurer={onReconfigurer}>
      {(d) => (
        <Carte titre={titre} source={`${sourceEnTexte(ctx, r)} · ${d.lignes.length} lignes sur ${d.total}`} classe="sy-extrait">
          <div className="sy-extrait-cadre">
            <table>
              <thead><tr>{d.colonnes.map((nom) => <th key={nom} title={nom}>{nom}</th>)}</tr></thead>
              <tbody>
                {d.lignes.map((l, i) => (
                  <motion.tr key={l.cle} className={l.etat} title={ETATS[l.etat] || undefined} variants={cascade} custom={i} initial="cache" animate="visible">
                    {l.cellules.map((c, j) => (
                      <td key={j} className={c.ecart ? `ecart ${c.ecart.lecture}` : undefined} title={c.ecart ? `${c.ecart.avant || "vide"} → ${c.ecart.apres || "vide"} (${c.ecart.libelle})` : undefined}>{c.texte}</td>
                    ))}
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </Carte>
      )}
    </Donnees>
  );
}

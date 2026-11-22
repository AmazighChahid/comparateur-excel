// Ouverture de la présentation : titre de la revue, versions, bilan par tableau, jauge des écarts justifiés ; choix des écarts présentés, des lignes, de la lecture et de l'ordre de lecture ; filtres de la grille repris.
import { motion } from "motion/react";
import type { Revue } from "../types";
import { Anneau, Bascule, cascade, Compteur, Icone, Infobulle, MarqueTon, Segmente, Touche, transitionSouple, type NomIcone } from "../ui";
import { ContenuDiffere } from "./Differe";
import { basculer, LECTURES, LIBELLES_LECTURES, LIBELLES_ORDRES, LIBELLES_RETENUS, LIBELLES_SORTES, ORDRES, RETENUS, SORTES, type Choix, type Deroule, type SorteLigne } from "./deroule";

export interface ProprietesOuverture { revue: Revue; deroule: Deroule; choix: Choix; choisir: (c: Partial<Choix>) => void; avecPages: boolean; choisirPages: (avec: boolean) => void; pagesGarnies: boolean; libelleVersion: string }

const ICONES_SORTES: Record<SorteLigne, NomIcone> = { modifiees: "modifier", ajoutees: "ligneAjoutee", supprimees: "ligneSupprimee" };
const BULLES_SORTES: Record<SorteLigne, string> = { modifiees: "Écarts de cellule et lignes commentées", ajoutees: "Lignes ajoutées", supprimees: "Lignes supprimées" };
const AUCUNE = "Aucune cochée : toutes";

export function Ouverture({ revue, deroule, choix, choisir, avecPages, choisirPages, pagesGarnies, libelleVersion }: ProprietesOuverture) {
  const { bilans, comptes } = deroule;
  // Jauge : somme des `avancement` de chaque tableau face à sa version présentée (même règle que `avancementDeRevue`).
  const significatifs = bilans.reduce((n, b) => n + b.avancement.significatifs, 0);
  const justifies = bilans.reduce((n, b) => n + b.avancement.justifies, 0);
  const ecarts = deroule.pas.filter((p) => p.sorte === "ecart" || p.sorte === "ligne").length;
  const filtres = bilans.filter((b) => b.filtres.length);
  return (
    <motion.section layoutId="pr-carte" className="pr-ouverture" transition={transitionSouple} data-essai="ouverture-presentation">
      <ContenuDiffere className="pr-ouverture-contenu">
        <header className="pr-ouverture-tete">
          <p className="pr-surtitre">Revue de projet</p>
          <h1>{revue.titre}</h1>
          <p className="pr-versions"><b>{revue.principal.libelle}</b> comparée à <b>{libelleVersion}</b></p>
        </header>
        <div className="pr-ouverture-corps">
          <Anneau valeur={significatifs ? justifies / significatifs : 1} libelle="Écarts significatifs justifiés" taille={184} epaisseur={14} ton={justifies === significatifs ? "favorable" : "accent"}>
            <span className="pr-jauge"><Compteur valeur={significatifs ? Math.round((justifies / significatifs) * 100) : 100} unite="%" /><small>justifiés</small></span>
          </Anneau>
          <table className="pr-bilan" data-essai="bilan-presentation">
            <thead><tr><th scope="col">Tableau</th><th scope="col">Écarts significatifs</th><th scope="col">Lignes ajoutées</th><th scope="col">Lignes supprimées</th><th scope="col">Justifiés</th></tr></thead>
            <tbody>
              {bilans.map((b, i) => (
                <motion.tr key={b.tableau} variants={cascade} custom={i} initial="cache" animate="visible">
                  <th scope="row">{b.tableau}</th>
                  <td><Compteur valeur={b.avancement.significatifs} /></td>
                  <td><Compteur valeur={b.ajoutees} /></td>
                  <td><Compteur valeur={b.supprimees} /></td>
                  <td><Compteur valeur={b.avancement.justifies} /> <small>/ {b.avancement.significatifs}</small></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pr-reglages" data-essai="reglages-presentation">
          <div className="pr-reglages-colonne">
            <div className="pr-reglage">
              <span className="pr-reglage-nom">Écarts présentés</span>
              <Segmente libelle="Écarts présentés" taille="petit" valeur={choix.retenus} options={RETENUS.map((r) => ({ valeur: r, libelle: LIBELLES_RETENUS[r], compte: comptes.retenus[r] }))} onChange={(r) => choisir({ retenus: r })} />
            </div>
            <div className="pr-reglage">
              <span className="pr-reglage-nom">Lignes</span>
              <div className="pr-puces" role="group" aria-label="Lignes présentées">
                {SORTES.map((s) => (
                  <Infobulle key={s} contenu={BULLES_SORTES[s]}>
                    <button type="button" className="pr-puce" aria-pressed={choix.lignes.includes(s)} onClick={() => choisir({ lignes: basculer(choix.lignes, s) })}><Icone nom={ICONES_SORTES[s]} taille={14} />{LIBELLES_SORTES[s]}<span className="chiffres">{comptes.lignes[s]}</span></button>
                  </Infobulle>
                ))}
              </div>
              <span className="pr-aide">{choix.lignes.length ? "" : AUCUNE}</span>
            </div>
            <div className="pr-reglage">
              <span className="pr-reglage-nom">Lecture</span>
              <div className="pr-puces" role="group" aria-label="Lecture des écarts présentés">
                {LECTURES.map((l) => <button key={l} type="button" className="pr-puce" aria-pressed={choix.lectures.includes(l)} onClick={() => choisir({ lectures: basculer(choix.lectures, l) })}><MarqueTon ton={l} />{LIBELLES_LECTURES[l]}<span className="chiffres">{comptes.lectures[l]}</span></button>)}
              </div>
              <span className="pr-aide">{choix.lectures.length ? "Écarts de cellule seuls" : AUCUNE}</span>
            </div>
          </div>
          <div className="pr-reglages-colonne">
            <div className="pr-reglage">
              <span className="pr-reglage-nom">Ordre de lecture</span>
              <Segmente libelle="Ordre de lecture" taille="petit" valeur={choix.ordre} options={ORDRES.map((o) => ({ valeur: o, libelle: LIBELLES_ORDRES[o], icone: o === "ligne" ? "lignes" : "colonnes" }))} onChange={(o) => choisir({ ordre: o })} />
              <span className="pr-aide">{choix.ordre === "colonne" ? "Colonne après colonne, puis lignes ajoutées, supprimées et commentées" : "Ligne après ligne, de gauche à droite"}</span>
            </div>
            <div className="pr-reglage pr-reprise" data-essai="filtres-grille-presentation">
              <span className="pr-reglage-nom">Filtres de la grille</span>
              <div>{filtres.length ? filtres.map((b) => <p key={b.tableau}><b>{b.tableau}</b> · {b.filtres.join(" · ")}</p>) : <p>Aucun&nbsp;: toutes les lignes</p>}</div>
            </div>
          </div>
        </div>
        <footer className="pr-ouverture-pied">
          {pagesGarnies && <Bascule libelle="Pages de synthèse en tête" active={avecPages} onChange={choisirPages} />}
          <span className="pr-depart" data-essai="depart-presentation">{ecarts ? <>{ecarts} {ecarts > 1 ? "écarts" : "écart"} à présenter ·<Touche raccourci="→" /> pour commencer</> : "Aucun écart à présenter dans ce choix"}</span>
        </footer>
      </ContenuDiffere>
    </motion.section>
  );
}

// Carte d'un pas, lisible à 5 mètres : icônes d'état en haut (drapeau « à suivre », coche de justification), ligne et colonne en clair, valeur comparée → valeur principale, écart avec tendance et lecture, commentaire en grand, cause, statut, auteur ; elle se transforme d'un pas à l'autre.
import { AnimatePresence, motion, type Variants } from "motion/react";
import type { ReactNode } from "react";
import { dateLisible, sensDe, STATUTS, SUIVI, useActions } from "../etat";
import { libelleStatut, LIBELLES_CAUSE } from "../revue";
import type { CasEcart, Lecture, Statut } from "../types";
import { BoutonIcone, Coche, fondu, Icone, Pastille, transitionSortie, transitionSouple, type NomIcone } from "../ui";
import { Defilant } from "./Defilant";
import { ContenuDiffere, useApresMetamorphose } from "./Differe";
import type { PasEcart } from "./deroule";

const LECTURES: Record<Lecture, string> = { favorable: "Favorable", defavorable: "Défavorable", neutre: "Neutre" };
const CAS: Record<CasEcart, string> = { modifie: "Modifié", renseigne: "Renseigné", vide: "Vidé", erreurApparue: "Erreur apparue", erreurDisparue: "Erreur disparue", typeChange: "Type changé", lienModifie: "Lien modifié" };
/** Repères d'un statut : ceux de l'état, les mêmes que le volet et la grille. */
const repereDe = (statut: Statut) => STATUTS.find((s) => s.statut === statut) ?? STATUTS[0];

/** Ligne d'un pas sans écart de cellule : ajoutée, supprimée, ou commune portant un commentaire de ligne. */
const LIGNES: Record<"ajoutee" | "supprimee" | "autre", { titre: string; ton: string; icone: NomIcone }> = { ajoutee: { titre: "Ligne ajoutée", ton: "favorable", icone: "ligneAjoutee" }, supprimee: { titre: "Ligne supprimée", ton: "defavorable", icone: "ligneSupprimee" }, autre: { titre: "Ligne", ton: "neutre", icone: "lignes" } };

/** Au-delà de ces longueurs (valeurs comparée et principale ensemble, commentaire), le texte passe en corps plus petit pour que la carte ne couvre pas la cellule. */
const LONG = 48;
const COMMENTAIRE_LONG = 140;


/** Texte qui glisse depuis le côté du pas suivant ou précédent. */
const glissement: Variants = {
  cache: (sens: number) => ({ opacity: 0, x: 28 * sens }),
  visible: { opacity: 1, x: 0, transition: transitionSouple },
  sortie: (sens: number) => ({ opacity: 0, x: -20 * sens, transition: transitionSortie }),
};

/** Élément remplacé d'un pas à l'autre, glissé selon le sens du passage. */
function Glisse({ cle, sens, className, children }: { cle: string; sens: number; className?: string; children: ReactNode }) {
  return (
    <span className={`pr-glisse${className ? ` ${className}` : ""}`}>
      <AnimatePresence mode="popLayout" initial={false} custom={sens}>
        <motion.span key={cle} className="pr-glisse-contenu" custom={sens} variants={glissement} initial="cache" animate="visible" exit="sortie">{children}</motion.span>
      </AnimatePresence>
    </span>
  );
}


export interface ProprietesCarte { pas: PasEcart; rang: number; total: number; sens: number; principal: string; place: "haut" | "bas" | "gauche" | "droite"; saisie: ReactNode; lectureSeule: boolean }

/** Carte d'un écart ou d'une ligne ajoutée ou supprimée. */
export function Carte({ pas, rang, total, sens, principal, place, saisie, lectureSeule }: ProprietesCarte) {
  const { ecart, commentaire } = pas;
  const ligne = LIGNES[pas.etat === "ajoutee" || pas.etat === "supprimee" ? pas.etat : "autre"];
  const repere = repereDe(commentaire?.statut ?? "aJustifier");
  const actions = useActions();
  const justifie = commentaire?.statut === "justifie";
  const ancre = { comparaison: pas.comparaison, cle: pas.cle, colonne: pas.colonne, version: pas.version, avant: pas.ecart?.avant ?? null, apres: pas.ecart?.apres ?? null, ecart: pas.ecart?.libelle ?? null };
  const disposition = useApresMetamorphose() ? "position" : false;
  return (
    <motion.section layoutId="pr-carte" className="pr-carte" data-place={place} transition={transitionSouple} aria-live="polite" data-essai="carte" data-cle={pas.cle} data-colonne={pas.colonne ?? ""}>
      <ContenuDiffere className="pr-carte-contenu">
        <header className="pr-carte-tete">
          <span className="pr-source"><Icone nom="tableau" taille={16} /><Glisse cle={`${pas.tableau}${pas.libelleVersion}`} sens={sens}>{pas.tableau} · {principal} face à {pas.libelleVersion}</Glisse></span>
          <span className="pr-etat" data-essai="etat-pas">
            {lectureSeule ? (
              <>
                {commentaire?.suivi && <span className={`pr-etat-icone ${SUIVI.ton}`} title={SUIVI.libelle}><Icone nom={SUIVI.icone} taille={22} /></span>}
                {justifie && <motion.span className="pr-coche" title={commentaire ? libelleStatut(commentaire) : ""} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fondu}><Coche taille={22} /></motion.span>}
              </>
            ) : (
              <>
                <BoutonIcone taille="grand" raccourci="S" icone={SUIVI.icone} actif={commentaire?.suivi ?? false} className={commentaire?.suivi ? `pr-etat-icone ${SUIVI.ton}` : "pr-etat-icone"} libelle={commentaire?.suivi ? "Retirer le drapeau « à suivre »" : "Marquer à suivre"} onClick={() => actions.marquerSuivi(ancre)} data-essai="suivre-pas" />
                <BoutonIcone taille="grand" raccourci="A" icone={STATUTS[1].icone} actif={commentaire?.accepte ?? false} className={justifie ? "pr-etat-icone favorable" : "pr-etat-icone"} libelle={commentaire?.accepte ? "Lever l'acceptation" : justifie ? "Justifié par le commentaire" : "Accepter dans l'état"} onClick={() => actions.accepter(ancre)} data-essai="accepter-pas" />
              </>
            )}
          </span>
          <span className="pr-rang chiffres" data-essai="rang"><Defilant texte={String(rang)} /><span className="pr-rang-sur">/ {total}</span></span>
        </header>
        <h2 className="pr-titre">
          <Glisse cle={pas.cle} sens={sens} className="pr-nom">{pas.nom}{pas.designation && <span className="pr-designation">{pas.designation}</span>}</Glisse>
          <Icone nom="chevronDroite" taille={28} />
          <Glisse cle={pas.colonne ?? pas.etat} sens={sens} className="pr-colonne">{pas.colonne ?? ligne.titre}</Glisse>
        </h2>
        <div className="pr-corps">
          <motion.div layout={disposition} className="pr-valeurs" transition={transitionSouple}>
            {ecart ? (
              <>
                {ecart.diff ? (
                  <div className="pr-diff" data-essai="valeurs">
                    <p><span className="pr-etiquette">{pas.libelleVersion}</span>{ecart.diff.filter((s) => s.sorte !== "ajout").map((s, i) => <span key={i} className={`pr-diff-${s.sorte}`}>{s.texte}</span>)}</p>
                    <p><span className="pr-etiquette">{principal}</span>{ecart.diff.filter((s) => s.sorte !== "retrait").map((s, i) => <span key={i} className={`pr-diff-${s.sorte}`}>{s.texte}</span>)}</p>
                  </div>
                ) : (
                  <div className={`pr-face${ecart.avant.length + ecart.apres.length > LONG ? " long" : ""}`} data-essai="valeurs">
                    <span className="pr-version"><span className="pr-etiquette">{pas.libelleVersion}</span><Defilant texte={ecart.avant || "vide"} className="pr-avant" /></span>
                    <Icone nom="suivant" taille={32} />
                    <span className="pr-version"><span className="pr-etiquette">{principal}</span><Defilant texte={ecart.apres || "vide"} className="pr-apres" /></span>
                  </div>
                )}
                <div className={`pr-ecart ${ecart.lecture}`} data-essai="ecart">
                  <Icone nom={sensDe(ecart) ?? "comparer"} taille={36} />
                  {ecart.delta !== null ? <Defilant texte={ecart.libelle} className="pr-ecart-valeur" /> : <Glisse cle={ecart.cas} sens={sens} className="pr-ecart-valeur">{CAS[ecart.cas]}</Glisse>}
                  {ecart.libelleRelatif && <Defilant texte={ecart.libelleRelatif} className="pr-ecart-relatif" />}
                  <Glisse cle={ecart.lecture} sens={sens} className="pr-lecture">{LECTURES[ecart.lecture]}{!ecart.significatif && " · sous le seuil"}</Glisse>
                </div>
              </>
            ) : (
              <div className={`pr-ligne-etat ${ligne.ton}`} data-essai="valeurs">
                <span className="pr-ligne-marque"><Icone nom={ligne.icone} taille={36} />{pas.etat === "ajoutee" ? `Nouvelle dans ${principal}` : pas.etat === "supprimee" ? `Retirée depuis ${pas.libelleVersion}` : "La ligne entière"}</span>
                {pas.valeurs.length > 0 && <dl className="pr-ligne-valeurs">{pas.valeurs.map((v) => <div key={v.colonne}><dt>{v.colonne}</dt><dd className="chiffres">{v.texte}</dd></div>)}</dl>}
              </div>
            )}
          </motion.div>
          <motion.div layout={disposition} className="pr-justification" transition={transitionSouple} data-essai="justification">
            {saisie ?? (
              <AnimatePresence mode="popLayout" initial={false} custom={sens}>
                <motion.div key={`${pas.id}|${commentaire?.date ?? ""}`} className="pr-justification-contenu" custom={sens} variants={glissement} initial="cache" animate="visible" exit="sortie">
                  {commentaire?.texte ? <blockquote className={`pr-commentaire${commentaire.texte.length > COMMENTAIRE_LONG ? " long" : ""}`} data-essai="commentaire-pas">{commentaire.texte}</blockquote> : <p className="pr-sans-commentaire">Aucune justification{!lectureSeule && <> · <kbd className="touche">C</kbd> pour en saisir une</>}</p>}
                  <div className="pr-meta">
                    {commentaire?.cause && <Pastille ton="accent">{LIBELLES_CAUSE[commentaire.cause]}</Pastille>}
                    <Pastille ton={repere.ton} icone={repere.icone}>{commentaire ? libelleStatut(commentaire) : repere.libelle}</Pastille>
                    {commentaire?.suivi && <Pastille ton={SUIVI.ton} icone={SUIVI.icone}>{SUIVI.libelle}</Pastille>}
                    {commentaire && <span className="pr-auteur">{commentaire.auteur || "Auteur non renseigné"} · {dateLisible(commentaire.date)}</span>}
                  </div>
                </motion.div>
              </AnimatePresence>
            )}
          </motion.div>
        </div>
      </ContenuDiffere>
    </motion.section>
  );
}

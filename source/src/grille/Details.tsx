// Historique replié de la carte épinglée : version comparée (◀ ▶), valeur et écart face à chaque version, passages modifiés d'un texte, courbe des valeurs, commentaires antérieurs.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { dateLisible } from "../etat";
import { libelleStatut } from "../revue";
import { Etincelle } from "../synthese/graphiques";
import type { Commentaire, Ecart } from "../types";
import { BoutonIcone, Icone, transitionSouple, useMouvementReduit } from "../ui";
import type { Etape } from "./donnees";

export interface ProprietesDetails {
  etapes: Etape[];
  /** Rang de la version comparée montrée par la carte ; `changer` passe à la plus ancienne (1) ou à la plus récente (-1). */
  rang: number;
  changer(pas: 1 | -1): void;
  /** Valeur de la cellule dans le principal ; null pour une ligne. */
  valeurPrincipale: string | null;
  principal: string;
  /** Écart montré (passages modifiés d'un texte) ; valeurs pour la courbe, null sans courbe. */
  ecart: Ecart | null;
  courbe: (number | null)[] | null;
  anterieurs: Commentaire[];
}

/** Valeur d'une version, ou état de la ligne quand c'est une ligne. */
const valeurDe = (e: Etape, ligne: boolean): string => (ligne ? (e.ligne ? (e.ligne.etat === "ajoutee" ? "absente" : "présente") : "absente") : e.ecart?.avant ?? e.avant?.texte ?? "—");

export function Details({ etapes, rang, changer, valeurPrincipale, principal, ecart, courbe, anterieurs }: ProprietesDetails) {
  const [ouvert, setOuvert] = useState(false);
  const reduit = useMouvementReduit();
  const etape = etapes[rang];
  const ligne = valeurPrincipale === null;
  return (
    <div className="gr-details">
      <button type="button" className="gr-details-tete" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)} data-essai="carte-historique">
        <Icone nom={ouvert ? "chevronBas" : "chevronDroite"} taille={12} />
        {`Historique (${etapes.length + anterieurs.length})`}
      </button>
      <AnimatePresence initial={false}>
        {ouvert && (
          <motion.div key="corps" className="gr-details-corps" initial={reduit ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduit ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={transitionSouple}>
            {etapes.length > 1 && (
              <div className="gr-carte-versions" role="group" aria-label="Version comparée de la carte">
                <BoutonIcone icone="chevronGauche" taille="petit" libelle="Version précédente" raccourci="←" disabled={rang === etapes.length - 1} onClick={() => changer(1)} />
                <span data-essai="carte-version">face à <b>{etape.version.ref.libelle}</b></span>
                <BoutonIcone icone="chevronDroite" taille="petit" libelle="Version suivante" raccourci="→" disabled={rang === 0} onClick={() => changer(-1)} />
              </div>
            )}
            <ul className="gr-details-valeurs" aria-label="Valeurs par version">
              <li><span>{principal}</span><span className="chiffres">{ligne ? "présente" : valeurPrincipale || "—"}</span><span /></li>
              {etapes.map((e, k) => <li key={e.version.ref.id} className={k === rang ? "courante" : undefined}><span>{e.version.ref.libelle}</span><span className="chiffres">{valeurDe(e, ligne)}</span><span className="chiffres">{e.ecart?.libelle ?? ""}</span></li>)}
            </ul>
            {ecart?.diff && (
              <p className="gr-carte-diff" data-essai="carte-diff">
                {ecart.diff.map((s, k) => <span key={k} className={s.sorte}>{s.texte}</span>)}
              </p>
            )}
            {courbe && (
              <div className="gr-carte-courbe" aria-label="Valeurs sur les versions, de la plus ancienne à la principale">
                {/* Présence propre à la courbe : sa sortie en ressort ne retient pas la carte dans la page après sa fermeture. */}
                <AnimatePresence><Etincelle key="courbe" valeurs={courbe} ton={ecart?.lecture === "favorable" ? "favorable" : ecart?.lecture === "defavorable" ? "defavorable" : "neutre"} hauteur={32} /></AnimatePresence>
              </div>
            )}
            {anterieurs.length > 0 && (
              <ul className="gr-anterieurs" aria-label="Commentaires antérieurs">
                {anterieurs.map((c) => (
                  <li key={c.id}>
                    <span className="gr-anterieur-tete">{c.libellePrincipal}{c.libelleVersion ? ` face à ${c.libelleVersion}` : ""} · {libelleStatut(c)}{c.suivi ? " · à suivre" : ""}</span>
                    <span>{c.texte || "Sans texte"}</span>
                    <span className="gr-anterieur-pied">{[c.auteur, dateLisible(c.date)].filter(Boolean).join(", ")}{c.ecart ? ` · écart ${c.ecart}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

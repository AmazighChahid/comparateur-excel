// Actions groupées sur les écarts sélectionnés : acceptation, drapeau « à suivre », même cause, même commentaire, en un seul pas d'annulation.
import { motion } from "motion/react";
import { useState } from "react";
import { SUIVI, useActions, type ComparaisonChargee } from "../etat";
import { LIBELLES_CAUSE } from "../revue";
import { apparition, Bouton, BoutonIcone, Champ, Compteur, Fenetre, Menu, type ElementMenu } from "../ui";
import { saisieDe, type Element, type Maj } from "./modele";
import { CAUSES } from "./reperes";

interface Proprietes {
  chargee: ComparaisonChargee; version: string; elements: Element[]; onVider: () => void;
  /** Joue l'action et l'annonce, « Annuler » compris tant qu'elle reste le dernier pas (`useAnnonceAnnulable`). */
  annoncer: (faire: () => void, texte: string) => void;
}

export function Lot({ chargee, version, elements, onVider, annoncer }: Proprietes) {
  const actions = useActions();
  const [fenetre, setFenetre] = useState(false);
  const [texte, setTexte] = useState("");
  const n = elements.length;
  const nommer = `${n} ${n > 1 ? "écarts" : "écart"}`;
  const appliquer = (maj: Maj, message: string) => annoncer(() => actions.commenterEnLot(elements.map((e) => saisieDe(e, chargee.comparaison.id, version, maj))), `${message} sur ${nommer}.`);
  const statuts: ElementMenu[] = [{ libelle: "Accepter dans l'état", icone: "coche", action: () => appliquer({ accepte: true }, "Écarts acceptés") }, { libelle: "Lever l'acceptation", action: () => appliquer({ accepte: false }, "Acceptation levée") }, { type: "separateur" }, { libelle: "Marquer à suivre", icone: SUIVI.icone, action: () => appliquer({ suivi: true }, "Drapeau «\u00a0à suivre\u00a0» posé") }, { libelle: "Retirer le drapeau", action: () => appliquer({ suivi: false }, "Drapeau «\u00a0à suivre\u00a0» retiré") }];
  const causes: ElementMenu[] = [{ libelle: "Sans cause", action: () => appliquer({ cause: null }, "Cause retirée") }, ...CAUSES.map((c): ElementMenu => ({ libelle: LIBELLES_CAUSE[c], action: () => appliquer({ cause: c }, `Cause « ${LIBELLES_CAUSE[c]} » posée`) }))];
  const commenter = () => {
    appliquer({ texte: texte.trim() }, "Commentaire posé");
    setTexte("");
    setFenetre(false);
  };
  return (
    <motion.div className="vl-lot" role="toolbar" aria-label="Actions sur la sélection" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="lot">
      <span className="vl-lot-compte"><Compteur valeur={n} /> {n > 1 ? "sélectionnés" : "sélectionné"}</span>
      <Menu elements={statuts} placement="top-start"><Bouton taille="petit" variante="discret" data-essai="lot-statut">Statut</Bouton></Menu>
      <Menu elements={causes} placement="top-start"><Bouton taille="petit" variante="discret" data-essai="lot-cause">Cause</Bouton></Menu>
      <Bouton taille="petit" icone="commentaire" onClick={() => setFenetre(true)} data-essai="lot-commenter">Commenter</Bouton>
      <BoutonIcone icone="fermer" taille="petit" libelle="Vider la sélection" raccourci="Échap" onClick={onVider} />
      <Fenetre ouverte={fenetre} onFermer={() => setFenetre(false)} titre={`Commenter ${nommer}`} description="Le même commentaire est posé sur chaque écart sélectionné ; chaque écart commenté passe à « Justifié »." pied={<><Bouton variante="discret" onClick={() => setFenetre(false)}>Annuler</Bouton><Bouton variante="principal" disabled={!texte.trim()} onClick={commenter} data-essai="lot-valider">Commenter {nommer}</Bouton></>}>
        <Champ libelle="Commentaire" multiligne autoFocus valeur={texte} onChange={setTexte} placeholder="Justification commune" />
      </Fenetre>
    </motion.div>
  );
}

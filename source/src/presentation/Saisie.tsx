// Saisie en séance (touche C) : la décision prise en réunion complète le commentaire du pas, sans quitter la présentation ; un texte non vide justifie l'écart ; Ctrl+Entrée enregistre, Échap renonce.
import { motion } from "motion/react";
import { useState, type KeyboardEvent } from "react";
import { useActions } from "../etat";
import { apparition, Bouton, Champ, correspond } from "../ui";
import type { PasEcart } from "./deroule";

export function Saisie({ pas, fermer }: { pas: PasEcart; fermer: () => void }) {
  const actions = useActions();
  const [texte, setTexte] = useState(pas.commentaire?.texte ?? "");
  const enregistrer = () => {
    if (!texte.trim()) return;
    actions.commenter({ comparaison: pas.comparaison, cle: pas.cle, colonne: pas.colonne, version: pas.version, avant: pas.ecart?.avant ?? null, apres: pas.ecart?.apres ?? null, ecart: pas.ecart?.libelle ?? null, texte: texte.trim(), cause: pas.commentaire?.cause ?? null });
    fermer();
  };
  const toucher = (evenement: KeyboardEvent<HTMLElement>) => {
    if (correspond(evenement.nativeEvent, "Ctrl+Entrée")) {
      evenement.preventDefault();
      enregistrer();
    } else if (correspond(evenement.nativeEvent, "Échap")) {
      evenement.preventDefault();
      fermer();
    }
  };
  return (
    <motion.form className="pr-saisie" variants={apparition} initial="cache" animate="visible" exit="sortie" onKeyDown={toucher} onSubmit={(evenement) => { evenement.preventDefault(); enregistrer(); }} data-essai="saisie-seance">
      <Champ libelle="Décision ou justification" aide="Un texte justifie l'écart. Hors du champ, A l'accepte tel quel, S le marque à suivre." multiligne autoFocus valeur={texte} onChange={setTexte} placeholder="Ce qui a été décidé en séance" />
      <div className="pr-saisie-pied">
        <span className="pr-saisie-actions">
          <Bouton variante="discret" raccourci="Échap" onClick={fermer}>Annuler</Bouton>
          <Bouton type="submit" variante="principal" icone="coche" raccourci="Ctrl+Entrée" disabled={!texte.trim()} data-essai="enregistrer-seance">Enregistrer</Bouton>
        </span>
      </div>
    </motion.form>
  );
}

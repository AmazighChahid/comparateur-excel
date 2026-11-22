// Fenêtre de saisie d'un texte court (titre de la revue, libellé d'une version) : Entrée valide, Échap ferme.
import { useEffect, useState } from "react";
import { Bouton, Champ, Fenetre } from "../../ui";

export interface DemandeTexte { titre: string; libelle: string; valeur: string; valider: (texte: string) => void }

export function FenetreTexte({ demande, fermer }: { demande: DemandeTexte | null; fermer: () => void }) {
  const [saisie, setSaisie] = useState("");
  useEffect(() => {
    if (demande) setSaisie(demande.valeur);
  }, [demande]);
  const valider = () => {
    if (!demande || !saisie.trim()) return;
    demande.valider(saisie.trim());
    fermer();
  };
  return (
    <Fenetre ouverte={demande !== null} onFermer={fermer} titre={demande?.titre ?? ""} largeur={420} pied={<><Bouton variante="discret" onClick={fermer}>Annuler</Bouton><Bouton variante="principal" disabled={!saisie.trim()} onClick={valider}>Valider</Bouton></>}>
      <form onSubmit={(evenement) => { evenement.preventDefault(); valider(); }}>
        <Champ libelle={demande?.libelle ?? ""} valeur={saisie} onChange={setSaisie} erreur={saisie.trim() ? null : "Un texte est attendu."} />
      </form>
    </Fenetre>
  );
}

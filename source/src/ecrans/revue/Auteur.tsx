// Nom de l'auteur demandé une fois, au premier commentaire d'une session sans auteur connu : le commentaire est déjà posé, il est signé du nom saisi ; le nom est retenu dans les préférences.
import { useState } from "react";
import { useParcours, useSession } from "../../etat";
import { Bouton, Champ, Fenetre } from "../../ui";

export function FenetreAuteur() {
  const { auteurDemande, signer, signerPlusTard } = useParcours();
  const { presentation } = useSession();
  const [nom, setNom] = useState("");
  const valider = () => {
    if (nom.trim()) signer(nom.trim());
  };
  return (
    <Fenetre ouverte={!!auteurDemande && !presentation} onFermer={signerPlusTard} titre="Comment signer vos commentaires&nbsp;?" description="Votre commentaire est gardé. Votre nom l'accompagne, dans l'outil et dans l'onglet Revue du classeur&nbsp;; il est retenu pour les prochaines fois et se change dans les préférences." largeur={460} pied={<><Bouton variante="discret" onClick={signerPlusTard}>Plus tard</Bouton><Bouton variante="principal" icone="coche" disabled={!nom.trim()} onClick={valider} data-essai="signer">Signer</Bouton></>}>
      <form onSubmit={(evenement) => { evenement.preventDefault(); valider(); }} data-essai="fenetre-auteur">
        <Champ libelle="Votre nom" valeur={nom} onChange={setNom} placeholder="Prénom Nom" autoFocus />
      </form>
    </Fenetre>
  );
}

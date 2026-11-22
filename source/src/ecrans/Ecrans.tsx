// Écrans de l'application : accueil, montage ou revue selon la session ; palette de commandes et aide communes.
import { Aide } from "../aide";
import { Palette } from "../commandes";
import { useParcours, useSession } from "../etat";
import { Accueil } from "./Accueil";
import "./ecrans.css";
import { Montage } from "./Montage";
import { Revue } from "./Revue";

export function Ecrans() {
  const { ecran } = useSession();
  const { montage } = useParcours();
  return (
    <>
      {ecran === "accueil" && <Accueil />}
      {ecran === "montage" && montage && <Montage key={`${montage.mode}:${montage.principal}`} demande={montage} />}
      {ecran === "revue" && <Revue />}
      <Palette />
      <Aide />
    </>
  );
}

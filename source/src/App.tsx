// Application : session et écrans, dans le système d'interface et dans deux limites d'erreur (hors et dans la session) ; #galerie montre la galerie du système d'interface.
import { useEffect, useState } from "react";
import { Ecrans } from "./ecrans/Ecrans";
import { Limite, LimiteRacine } from "./ecrans/Limite";
import { FournisseurSession } from "./etat";
import { FournisseurInterface, Galerie } from "./ui";

export function App() {
  const [galerie, setGalerie] = useState(location.hash === "#galerie");
  useEffect(() => {
    const suivre = () => setGalerie(location.hash === "#galerie");
    window.addEventListener("hashchange", suivre);
    return () => window.removeEventListener("hashchange", suivre);
  }, []);
  return (
    <FournisseurInterface>
      {galerie ? <Galerie /> : (
        <LimiteRacine>
          <FournisseurSession>
            <Limite nom="Comparateur Excel">
              <Ecrans />
            </Limite>
          </FournisseurSession>
        </LimiteRacine>
      )}
    </FournisseurInterface>
  );
}

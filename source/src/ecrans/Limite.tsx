// Limites d'erreur : un écran en panne montre l'erreur à sa place, avec « Recharger » et la revue à télécharger, sans couper les autres écrans.
import { Component, type ReactNode } from "react";
import { useParcours, useSession } from "../etat";
import { Bouton, Erreur } from "../ui";

interface Proprietes { nom: string; children: ReactNode; secours?: ReactNode; onErreur?: () => void }

class Capteur extends Component<Proprietes, { erreur: Error | null }> {
  state: { erreur: Error | null } = { erreur: null };

  static getDerivedStateFromError(erreur: unknown) {
    return { erreur: erreur instanceof Error ? erreur : new Error(String(erreur)) };
  }

  componentDidCatch() {
    this.props.onErreur?.();
  }

  render() {
    const { erreur } = this.state;
    if (!erreur) return this.props.children;
    return (
      <div className="ec-limite" role="alert" data-essai="limite-erreur">
        <Erreur titre={`${this.props.nom}\u00a0: affichage interrompu`} message="Une erreur a arrêté l'affichage de cette partie&nbsp;; le reste de la revue reste utilisable et le brouillon est gardé." detail={`${erreur.name}\u00a0: ${erreur.message}\n${erreur.stack ?? ""}`} action={{ libelle: "Recharger la page", executer: () => location.reload() }} />
        {this.props.secours}
      </div>
    );
  }
}

/** Limite autour d'un écran ou d'un emplacement (grille, volet, synthèse, présentation) : brouillon gardé sur-le-champ, revue téléchargeable. */
export function Limite({ nom, children }: { nom: string; children: ReactNode }) {
  const { revue } = useSession();
  const parcours = useParcours();
  const secours = revue ? <Bouton variante="secondaire" icone="fichier" onClick={parcours.telechargerRevue}>Télécharger la revue (.revue.json)</Bouton> : null;
  return <Capteur nom={nom} secours={secours} onErreur={parcours.garderBrouillon}>{children}</Capteur>;
}

/** Limite autour de toute l'application, hors de la session : seul « Recharger » reste possible. */
export function LimiteRacine({ children }: { children: ReactNode }) {
  return <Capteur nom="Comparateur Excel">{children}</Capteur>;
}

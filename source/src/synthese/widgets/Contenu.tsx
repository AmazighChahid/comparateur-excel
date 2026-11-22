// Contenu d'un widget selon sa sorte, sur le canevas comme en lecture seule ; il ne se redessine que si ses réglages ou sa taille changent.
import { memo } from "react";
import type { SorteWidget } from "../../types";
import { reglagesDe, type Plat } from "../modele";
import { Indicateur, Jauge } from "./Chiffres";
import { WidgetBarres, WidgetPont, WidgetTendance } from "./Graphiques";
import { Forme, Texte, WidgetImage } from "./Libres";
import { Extrait, Principaux } from "./Listes";

/** Ce que le canevas offre aux widgets ; absent en lecture seule. */
export interface Rappels {
  regler(id: string, reglages: Plat): void;
  /** Aperçu d'une saisie en cours, sans entrée d'annulation ; null l'efface. */
  apercu(id: string, reglages: Plat | null): void;
  reconfigurer(id: string): void;
  /** Fin de la modification d'un texte : le texte à garder, ou null pour l'abandonner. */
  finirTexte(id: string, texte: string | null): void;
}

interface Proprietes { id: string; sorte: SorteWidget; reglages: Plat; largeur: number; hauteur: number; edition: boolean; rappels: Rappels | null }

export const Contenu = memo(function Contenu({ id, sorte, reglages, largeur, hauteur, edition, rappels }: Proprietes) {
  const reconfigurer = rappels ? () => rappels.reconfigurer(id) : null;
  switch (sorte) {
    case "indicateur": return <Indicateur r={reglagesDe("indicateur", reglages)} onReconfigurer={reconfigurer} />;
    case "barres": return <WidgetBarres r={reglagesDe("barres", reglages)} onReconfigurer={reconfigurer} />;
    case "pont": return <WidgetPont r={reglagesDe("pont", reglages)} onReconfigurer={reconfigurer} />;
    case "tendance": return <WidgetTendance r={reglagesDe("tendance", reglages)} onReconfigurer={reconfigurer} />;
    case "principaux": return <Principaux r={reglagesDe("principaux", reglages)} onReconfigurer={reconfigurer} />;
    case "jauge": return <Jauge r={reglagesDe("jauge", reglages)} hauteur={hauteur} onReconfigurer={reconfigurer} />;
    case "tableau": return <Extrait r={reglagesDe("tableau", reglages)} onReconfigurer={reconfigurer} />;
    case "texte": return <Texte r={reglagesDe("texte", reglages)} edition={edition && rappels !== null} onApercu={(texte) => rappels?.apercu(id, { texte })} onValider={(texte) => rappels?.finirTexte(id, texte)} />;
    case "forme": return <Forme r={reglagesDe("forme", reglages)} id={id} depart={{ largeur, hauteur }} />;
    case "image": return <WidgetImage r={reglagesDe("image", reglages)} lecture={rappels === null} onRegler={(r) => rappels?.regler(id, r)} />;
  }
});

// Filtres de lignes (gardés dans la revue), lecture retenue par la légende-filtre et couleurs des écarts : état, gestes, raccourcis Maj+M, A, S, N, X, C, V et demandes de la palette.
import { useEffect, useMemo, useState } from "react";
import type { Affichage, Lecture, ResultatComparaison } from "../types";
import { useRaccourci } from "../ui";
import { useCouleursDemandees, useFiltresDemandes, useVueDemandee } from "./demandes";
import { comptesFiltres, comptesLectures, filtresDe, type CategorieCouleur, type FiltreLignes } from "./donnees";

/** Filtres et couleurs de la grille : `affichage` (geste au rendu urgent), `differe` (calculs lourds), `modifierAffichage` pour les poser ; `actifs` : vue Tableau, hors présentation. */
export function useFiltresGrille(affichage: Affichage, differe: Affichage, modifierAffichage: (patch: Partial<Affichage>) => void, resultat: ResultatComparaison, actifs: boolean) {
  // Filtres de lignes (gardés dans la revue) et lecture retenue par la légende-filtre (le temps de la session) ; couleurs coupées par catégorie.
  const [filtreLecture, setFiltreLecture] = useState<Lecture | null>(null);
  const [couleursMasquees, setCouleursMasquees] = useState<ReadonlySet<CategorieCouleur>>(() => new Set());
  const filtresDifferes = useMemo(() => filtresDe(differe), [differe]);
  const filtres = filtresDe(affichage);
  const couleurs = affichage.couleursEcarts !== false;
  const comptes = useMemo(() => ({ lignes: comptesFiltres(resultat), lectures: comptesLectures(resultat) }), [resultat]);
  // Filtres de lignes, couleurs et vue : un geste chacun, au clavier comme dans « Affichage » et la palette.
  const basculerFiltre = (f: FiltreLignes) => modifierAffichage({ filtresLignes: filtres.includes(f) ? filtres.filter((x) => x !== f) : [...filtres, f], ecartsSeuls: false });
  const effacerFiltres = () => {
    setFiltreLecture(null);
    modifierAffichage({ filtresLignes: [], ecartsSeuls: false });
  };
  /** « Tout effacer » des pastilles : filtres de lignes, lecture retenue, textes retenus et règles des colonnes. */
  const toutEffacer = () => {
    setFiltreLecture(null);
    modifierAffichage({ filtresLignes: [], ecartsSeuls: false, filtres: {}, regles: {} });
  };
  const filtrerCategorie = (c: CategorieCouleur) => {
    if (c === "ajoutee" || c === "supprimee") return basculerFiltre(c === "ajoutee" ? "ajoutees" : "supprimees");
    setFiltreLecture((l) => (l === c ? null : c));
  };
  const basculerCouleur = (c: CategorieCouleur) => setCouleursMasquees((s) => new Set(s.has(c) ? [...s].filter((x) => x !== c) : [...s, c]));
  useRaccourci("Maj+M", () => basculerFiltre("modifiees"), { actif: actifs });
  useRaccourci("Maj+A", () => basculerFiltre("ajoutees"), { actif: actifs });
  useRaccourci("Maj+S", () => basculerFiltre("supprimees"), { actif: actifs });
  useRaccourci("Maj+N", () => basculerFiltre("nonRapprochees"), { actif: actifs });
  useRaccourci("Maj+X", effacerFiltres, { actif: actifs });
  useRaccourci("Maj+C", () => modifierAffichage({ couleursEcarts: !couleurs }), { actif: actifs });
  useRaccourci("Maj+V", () => modifierAffichage({ fidele: !affichage.fidele }), { actif: actifs });
  // Demandes de la palette : filtres de lignes, couleurs, vue ; prises dès que la vue Tableau est là.
  const [filtresDemandes, retirerFiltres] = useFiltresDemandes();
  const [couleursDemandees, retirerCouleurs] = useCouleursDemandees();
  const [vueDemandee, retirerVue] = useVueDemandee();
  useEffect(() => {
    if (!actifs || (filtresDemandes === null && couleursDemandees === null && vueDemandee === null)) return;
    if (filtresDemandes !== null) {
      retirerFiltres();
      setFiltreLecture(null);
      modifierAffichage({ filtresLignes: [...filtresDemandes], ecartsSeuls: false });
    }
    if (couleursDemandees !== null) {
      retirerCouleurs();
      modifierAffichage({ couleursEcarts: couleursDemandees });
    }
    if (vueDemandee !== null) {
      retirerVue();
      modifierAffichage({ fidele: vueDemandee === "fidele" });
    }
  }, [filtresDemandes, couleursDemandees, vueDemandee, actifs]);
  return { filtreLecture, setFiltreLecture, couleursMasquees, filtresDifferes, filtres, couleurs, comptes, basculerFiltre, effacerFiltres, toutEffacer, filtrerCategorie, basculerCouleur };
}

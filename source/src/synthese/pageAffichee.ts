// Page de synthèse affichée, gardée hors de la vue : on revient en vue Synthèse sur la page qu'on avait quittée.
import { useEffect, useState } from "react";

// Identifiants de page uniques : une page absente de la revue ouverte retombe sur la première page.
let memorisee: string | null = null;

/** Page affichée de l'éditeur ou de la lecture, retrouvée au retour d'une autre vue (Tableau, Comparaison). */
export function usePageAffichee(): [string | null, (id: string | null) => void] {
  const [page, setPage] = useState(memorisee);
  useEffect(() => { memorisee = page; }, [page]);
  return [page, setPage];
}

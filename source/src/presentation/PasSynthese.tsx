// Pas d'une page de synthèse : la page seule, sans outils (PageDeSynthese), à la place de la carte, mise à l'échelle de l'écran.
import { motion } from "motion/react";
import { PageDeSynthese } from "../synthese";
import { transitionSouple } from "../ui";
import { ContenuDiffere } from "./Differe";

export function PasSynthese({ page, nom }: { page: string; nom: string }) {
  return (
    <motion.section layoutId="pr-carte" className="pr-synthese" transition={transitionSouple} data-essai="pas-synthese">
      <ContenuDiffere className="pr-synthese-contenu">
        <h2 className="pr-synthese-titre">{nom}</h2>
        <div className="pr-synthese-page">
          <PageDeSynthese page={page} />
        </div>
      </ContenuDiffere>
    </motion.section>
  );
}

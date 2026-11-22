// Page de synthèse en lecture seule : mode présentation, page figée, image ; widgets vivants (survol, infobulles), sans outils.
import { motion } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { useSession } from "../etat";
import { apparition, cascade, Vide } from "../ui";
import { PAGE } from "./modele";
import { Contenu } from "./widgets/Contenu";

/** Rendu d'une page seule, mise à l'échelle de son conteneur (largeur et hauteur), sans outils : mode présentation, page figée, image. */
export function PageDeSynthese({ page }: { page: string }) {
  const { revue } = useSession();
  const cadre = useRef<HTMLDivElement>(null);
  const [echelle, setEchelle] = useState(0);
  useLayoutEffect(() => {
    const element = cadre.current;
    if (!element) return;
    const relever = () => setEchelle(Math.min(element.clientWidth / PAGE.largeur, element.clientHeight > 0 ? element.clientHeight / PAGE.hauteur : Infinity));
    const observateur = new ResizeObserver(relever);
    observateur.observe(element);
    relever();
    return () => observateur.disconnect();
  }, []);
  const p = revue?.pages.find((x) => x.id === page);
  if (!p) return <Vide illustration="widgets" titre="Page introuvable" texte="Cette page de synthèse n'est plus dans la revue." />;
  return (
    <div ref={cadre} className="sy-lecture" data-essai="page-lecture" data-page={p.id}>
      {echelle > 0 && (
        <motion.div className="sy-lecture-feuille" style={{ width: PAGE.largeur * echelle, height: PAGE.hauteur * echelle }} variants={apparition} initial="cache" animate="visible">
          <div className="sy-page lecture" style={{ transform: `scale(${echelle})` }}>
            {p.widgets.map((w, rang) => (
              <motion.div key={w.id} className={`sy-cadre-lecture sorte-${w.sorte}`} data-widget={w.id} data-sorte={w.sorte} style={{ left: w.x, top: w.y, width: w.largeur, height: w.hauteur, zIndex: rang + 1 }} variants={cascade} custom={rang} initial="cache" animate="visible">
                <Contenu id={w.id} sorte={w.sorte} reglages={w.reglages} largeur={w.largeur} hauteur={w.hauteur} edition={false} rappels={null} />
              </motion.div>
            ))}
            {p.widgets.length === 0 && <div className="sy-lecture-vide"><Vide compact illustration="widgets" titre="Page vide" texte="Aucun widget n'a été posé sur cette page." /></div>}
          </div>
        </motion.div>
      )}
    </div>
  );
}

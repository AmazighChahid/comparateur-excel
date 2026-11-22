// Feuille des raccourcis (touche ?) : raccourcis groupés par écran, ceux de l'écran courant en tête, recherche sans accents.
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { useSession, type Session } from "../etat";
import { apparition, cascade, Champ, Fenetre, Touche, Vide } from "../ui";
import { RACCOURCIS, TITRES_ECRANS, type EcranRaccourci } from "./raccourcis";

/** Touches d'un raccourci : « / » sépare deux touches qui font la même chose. */
function Touches({ touches }: { touches: string }) {
  const variantes = touches.split(" / ");
  return (
    <span className="ai-touches">
      {variantes.map((v, i) => (
        <span key={v}>{i > 0 && <span className="ai-ou" aria-hidden="true">/</span>}<Touche raccourci={v} /></span>
      ))}
    </span>
  );
}

/** Écrans à montrer d'abord : celui où l'on est, puis ce qui l'entoure. */
function ecransCourants(session: Session): EcranRaccourci[] {
  if (session.presentation) return ["presentation"];
  if (session.ecran === "revue") return session.vue === "synthese" ? ["synthese", "tableau"] : ["tableau", "volet"];
  return [session.ecran];
}

const aplatir = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const ORDRE: EcranRaccourci[] = ["partout", "accueil", "montage", "tableau", "volet", "synthese", "presentation"];

export function Feuille({ ouverte, fermer }: { ouverte: boolean; fermer: () => void }) {
  const session = useSession();
  const [recherche, setRecherche] = useState("");
  const champ = useRef<HTMLElement | null>(null);
  const courants = ecransCourants(session);
  const ordre = [...courants, ...ORDRE.filter((e) => !courants.includes(e))];
  const cherche = aplatir(recherche.trim());
  const groupes = ordre.map((ecran) => ({ ecran, lignes: RACCOURCIS.filter((r) => r.ecran === ecran && (!cherche || aplatir(`${r.action} ${r.touches} ${TITRES_ECRANS[ecran]}`).includes(cherche))) })).filter((g) => g.lignes.length);
  let rang = 0;
  return (
    <Fenetre ouverte={ouverte} onFermer={() => { fermer(); setRecherche(""); }} titre="Raccourcis clavier" description="Ceux de l'écran où vous êtes viennent en tête. Tout le parcours se fait au clavier." largeur={680} focusInitial={champ}>
      <div className="ai-feuille" data-essai="raccourcis" ref={(n) => { champ.current = n?.querySelector("input") ?? null; }}>
        <Champ libelle="Chercher un raccourci" libelleMasque type="recherche" icone="recherche" placeholder="Chercher une action ou une touche" valeur={recherche} onChange={setRecherche} />
        <div className="ai-feuille-groupes">
          <AnimatePresence initial={false} mode="popLayout">
            {groupes.map((g) => (
              <motion.section key={g.ecran} layout className="ai-groupe" data-ecran={g.ecran} variants={apparition} initial="cache" animate="visible" exit="sortie">
                <h3>{TITRES_ECRANS[g.ecran]}{courants.includes(g.ecran) && <span className="ai-ici">Écran courant</span>}</h3>
                <dl>
                  {g.lignes.map((r) => (
                    <motion.div key={`${r.touches}|${r.action}`} className="ai-ligne" variants={cascade} custom={rang++} initial="cache" animate="visible">
                      <dt><Touches touches={r.touches} /></dt>
                      <dd>{r.action}</dd>
                    </motion.div>
                  ))}
                </dl>
              </motion.section>
            ))}
          </AnimatePresence>
          {!groupes.length && <Vide compact illustration="recherche" titre="Aucun raccourci" texte={`Rien ne répond à «\u00a0${recherche}\u00a0».`} />}
        </div>
      </div>
    </Fenetre>
  );
}

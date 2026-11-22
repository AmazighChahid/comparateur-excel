import { nouvelId, useActions, useSession } from "../etat";
import { Bouton, Vide } from "../ui";
import { Editeur } from "./Editeur";
import { PageDeSynthese } from "./Lecture";
import { PiedSynthese } from "./Emplacements";
import { usePageAffichee } from "./pageAffichee";
import "./synthese.css";

export { PageDeSynthese };
export { ajouterWidget } from "./pose";

/** Page de synthèse de la revue : pages, palette, canevas ; lit et modifie `Revue.pages` par les crochets de `etat`. Sans propriété. */
export function Synthese() {
  const { revue, lectureSeule } = useSession();
  const actions = useActions();
  const [page, setPage] = usePageAffichee();
  if (!revue) throw new Error("Synthèse affichée sans revue ouverte.");
  if (!revue.pages.length) {
    return (
      <div className="sy sy-sans-page" data-essai="synthese">
        <Vide illustration="widgets" titre="Aucune page de synthèse" texte={lectureSeule ? "Cette revue n'a pas de page de synthèse." : "Ajoutez une page pour y composer indicateurs, graphiques et textes."} action={lectureSeule ? undefined : <Bouton variante="principal" icone="plus" onClick={() => actions.modifierRevue((r) => ({ ...r, pages: [...r.pages, { id: nouvelId("p"), nom: "Synthèse", widgets: [] }] }))}>Ajouter une page</Bouton>} />
      </div>
    );
  }
  if (!lectureSeule) return <Editeur revue={revue} />;
  const courante = revue.pages.find((p) => p.id === page) ?? revue.pages[0];
  return (
    <div className="sy lecture" data-essai="synthese">
      <PiedSynthese pages={revue.pages} courante={courante.id} onChoisir={setPage} />
      <div className="sy-lecture-scene"><PageDeSynthese key={courante.id} page={courante.id} /></div>
    </div>
  );
}

// Pied de la revue, une rangée de 30 px façon onglets de feuilles d'Excel : tableaux de la revue à gauche (vue Tableau), emplacement « pied » de la vue sur le reste de la largeur (zoom au bord droit). Un onglet répond tout de suite, puis le tableau change et entre en fondu.
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { avancement, useActions, useComparaisons, useParcours, useSession } from "../../etat";
import type { Revue } from "../../types";
import { courbeEntree, duree, Emplacement, mouvementReduitCourant, Onglets } from "../../ui";

export function Pied({ revue }: { revue: Revue }) {
  const session = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const chargees = useComparaisons();
  // Compte de chaque onglet : écarts à justifier de ce tableau, face à sa propre version affichée (la courante s'il l'a, sinon la plus proche).
  const aJustifier = (id: string) => {
    const chargee = chargees.find((c) => c.comparaison.id === id);
    const version = chargee?.versions.find((v) => v.ref.id === session.version) ?? chargee?.versions[0];
    return chargee && version ? avancement(revue, chargee, version.ref.id).aJustifier : undefined;
  };
  const [demande, setDemande] = useState<string | null>(null);
  const attenuation = useRef<Animation | null>(null);
  // L'indicateur glisse et le tableau courant s'estompe (animations du compositeur, qui courent pendant le calcul) ; le nouveau tableau paraît ensuite en fondu.
  const choisir = (id: string) => {
    if (id === (demande ?? session.comparaison)) return;
    setDemande(id);
    const vue = document.querySelector<HTMLElement>(".rv-vue");
    const reduit = mouvementReduitCourant();
    const courbe = `cubic-bezier(${courbeEntree.join(", ")})`;
    attenuation.current?.cancel();
    attenuation.current = vue && !reduit ? vue.animate([{ opacity: 1 }, { opacity: 0.35 }], { duration: duree.rapide * 1000, easing: courbe, fill: "forwards" }) : null;
    window.setTimeout(() => {
      flushSync(() => {
        actions.afficher(id);
        setDemande(null);
      });
      attenuation.current?.cancel();
      attenuation.current = null;
      document.querySelector<HTMLElement>(".rv-vue")?.animate([{ opacity: reduit ? 0.6 : 0.35 }, { opacity: 1 }], { duration: (reduit ? duree.fondu : duree.rapide) * 1000, easing: courbe });
    }, reduit ? 0 : duree.instant * 1000);
  };
  const onglets = revue.comparaisons.map((c) => ({ id: c.id, libelle: c.tableau, compte: aJustifier(c.id), fermable: !session.lectureSeule && revue.comparaisons.length > 1 }));
  const tableau = session.vue === "tableau";
  return (
    <div className={`rv-pied${tableau ? "" : " synthese"}`} data-essai="pied-revue">
      {tableau && <Onglets libelle="Tableaux de la revue" onglets={onglets} valeur={demande ?? session.comparaison ?? ""} onChange={choisir} onFermer={parcours.retirerComparaison} onAjouter={session.lectureSeule ? undefined : () => void parcours.commencerMontage({ mode: "tableau", principal: revue.principal.classeur, ancienne: null })} libelleAjout="Ajouter un tableau" menu={(id) => [{ libelle: "Afficher", icone: "oeil", action: () => choisir(id) }, ...(session.lectureSeule || revue.comparaisons.length < 2 ? [] : [{ libelle: "Retirer la comparaison", icone: "supprimer" as const, danger: true, action: () => parcours.retirerComparaison(id) }])]} />}
      <Emplacement nom="pied" className="rv-pied-vue" />
    </div>
  );
}

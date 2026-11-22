// Accueil : dossier des classeurs, puis les revues du dossier et « Nouvelle revue » ; dépôt de classeurs sur toute la page ; premier lancement guidé.
import { useParcours, useSession } from "../etat";
import { BoutonIcone, Erreur, Menu, Pastille, useDire, useRaccourci, type ElementMenu } from "../ui";
import { useDepot } from "./accueil/Ajout";
import { ListeRecents, MenuRecents } from "./accueil/Recents";
import { Ouverture } from "./accueil/Ouverture";
import { Revues } from "./accueil/Revues";
import { Marque, pluriel, texteErreur } from "./communs";
import { BarreAide } from "../aide";

const MODES = { chemin: "Accès en lecture seule", choix: "Dossier choisi", fichiers: "Fichiers déposés" } as const;

export function Accueil() {
  const { dossier } = useSession();
  const parcours = useParcours();
  const dire = useDire();
  const { gestionnaires, voile } = useDepot();
  const ajoutes = parcours.ajoutes ?? [];

  const actualiser = () => parcours.actualiser().then(() => dire("Liste des classeurs actualisée.", { ton: "succes" }), (e: unknown) => dire(`Liste non actualisée\u00a0: ${texteErreur(e)}`, { ton: "erreur" }));
  useRaccourci("F5", () => void actualiser(), { actif: dossier !== null });

  return (
    <div className="ec ac" {...gestionnaires}>
      <header className="ec-barre">
        <Marque />
        {dossier && (
          <div className="ac-dossier" data-essai="dossier">
            <span className="ac-dossier-nom" title={dossier.libelle}>{dossier.libelle}</span>
            {/* Mode d'accès du dossier ouvert ; les classeurs ajoutés ont chacun le leur. */}
            {parcours.base && <Pastille ton={parcours.base.ecrire ? "favorable" : "discret"} icone={parcours.base.ecrire ? "modifier" : "oeil"}>{MODES[parcours.base.mode]}{parcours.base.ecrire ? ", écriture permise" : ""}</Pastille>}
            {/* Classeurs ajoutés : un menu les nomme et les retire de la liste. */}
            {ajoutes.length > 0 && (
              <Menu elements={[{ type: "titre", libelle: "Classeurs ajoutés" }, ...ajoutes.map((a): ElementMenu => ({ libelle: `Retirer « ${a.nom} »`, icone: "fermer", action: () => void parcours.retirerAjout(a.nom) }))]}>
                <button type="button" className="ac-ajoutes" data-essai="menu-ajoutes"><Pastille ton="info" icone="plus">{pluriel(ajoutes.length, "classeur ajouté", "classeurs ajoutés")}</Pastille></button>
              </Menu>
            )}
          </div>
        )}
        <div className="ec-barre-fin">
          {dossier && <BoutonIcone icone="actualiser" libelle="Actualiser la liste" raccourci="F5" onClick={() => void actualiser()} />}
          {dossier && <MenuRecents />}
          {dossier && <BoutonIcone icone="dossier" libelle="Changer de dossier" onClick={() => void parcours.oublierDossier()} />}
          <BarreAide />
        </div>
      </header>
      <main className="ac-corps vue-ecran">
        {parcours.incident?.ou === "accueil" && <Erreur titre={parcours.incident.titre} message={parcours.incident.message} detail={parcours.incident.detail} onFermer={parcours.fermerIncident} />}
        {!dossier ? (
          <div className={`ac-entree${parcours.recents?.length ? " avec-recents" : ""}`}>
            <Ouverture ouvrir={parcours.definirDossier} />
            <ListeRecents />
          </div>
        ) : (
          <Revues />
        )}
      </main>
      {voile}
    </div>
  );
}

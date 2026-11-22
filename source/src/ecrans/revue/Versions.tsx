// Sélecteur compact des versions : « principale ⇄ comparée affichée » ; son menu porte le choix de la version affichée et la gestion des versions (ajouter, relibeller, avancer, reculer, retirer, règle de sélection).
import { useState } from "react";
import { deplacerVersion, relibeller, useActions, useParcours, useSession, useVersionAffichee } from "../../etat";
import type { Revue, VersionRef } from "../../types";
import { Icone, Menu, type ElementMenu } from "../../ui";
import { FenetreTexte, type DemandeTexte } from "./Texte";

const RANGS = ["le plus récent", "le 2e plus récent", "le 3e plus récent", "le 4e plus récent", "le 5e plus récent"];

export function Versions({ revue }: { revue: Revue }) {
  const { lectureSeule, comparaison } = useSession();
  // Version demandée montrée tout de suite ; le reste de l'écran suit en transition.
  const version = useVersionAffichee();
  const actions = useActions();
  const parcours = useParcours();
  const [texte, setTexte] = useState<DemandeTexte | null>(null);
  const affichee = revue.comparaisons.find((c) => c.id === comparaison);
  const comparee = revue.versions.find((v) => v.id === version);
  const renommer = (id: string, actuel: string) => setTexte({ titre: "Libellé de la version", libelle: "Libellé", valeur: actuel, valider: (libelle) => actions.modifierRevue((r) => relibeller(r, id, libelle)) });
  const regle = (v: VersionRef): ElementMenu[] => (v.regle ? [{ type: "titre", libelle: `Retrouvée par règle\u00a0: ${RANGS[v.regle.rang] ?? `rang ${v.regle.rang + 1}`} dont le nom contient «\u00a0${v.regle.contient}\u00a0»` }] : []);
  const gestion = (v: VersionRef, rang: number): ElementMenu => ({ type: "sousMenu", libelle: v.libelle, icone: v.regle ? "filtre" : "versions", elements: [{ type: "titre", libelle: v.classeur }, ...regle(v), { libelle: "Renommer…", icone: "modifier", action: () => renommer(v.id, v.libelle) }, { libelle: "Avancer (plus proche)", icone: "chevronGauche", desactive: rang === 0, action: () => actions.modifierRevue((r) => deplacerVersion(r, v.id, -1)) }, { libelle: "Reculer (plus ancienne)", icone: "chevronDroite", desactive: rang === revue.versions.length - 1, action: () => actions.modifierRevue((r) => deplacerVersion(r, v.id, 1)) }, { type: "separateur" }, { libelle: "Retirer de la revue", icone: "supprimer", danger: true, action: () => parcours.retirerVersion(v.id) }] });
  const afficher: ElementMenu[] = [{ type: "titre", libelle: "Version comparée affichée" }, ...revue.versions.map((v): ElementMenu => ({ libelle: `Face à ${v.libelle}`, icone: "comparer", coche: v.id === version, desactive: !affichee?.parVersion[v.id], action: () => actions.choisirVersion(v.id) }))];
  const gerer: ElementMenu[] = [{ type: "separateur" }, { type: "titre", libelle: "Versions de la revue" }, { libelle: `Renommer la principale (${revue.principal.libelle})…`, icone: "classeur", action: () => renommer(revue.principal.id, revue.principal.libelle) }, ...revue.versions.map(gestion), { libelle: "Ajouter une version comparée…", icone: "plus", action: () => void parcours.commencerMontage({ mode: "version", principal: revue.principal.classeur, ancienne: null }) }];
  const elements = lectureSeule ? afficher : [...afficher, ...gerer];
  return (
    <>
      <Menu elements={elements}>
        <button type="button" className="rv-selecteur" aria-label={`Versions\u00a0: ${revue.principal.libelle} face à ${comparee?.libelle ?? "aucune version"}`} title={`${revue.principal.libelle} face à ${comparee?.libelle ?? "aucune version"}`} data-essai="versions" data-versions={revue.versions.map((v) => v.libelle).join("|")}>
          <b>{revue.principal.libelle}</b>
          <Icone nom="comparer" taille={14} />
          <span>{comparee?.libelle ?? "Aucune version"}</span>
          <Icone nom="chevronBas" taille={14} />
        </button>
      </Menu>
      <FenetreTexte demande={texte} fermer={() => setTexte(null)} />
    </>
  );
}

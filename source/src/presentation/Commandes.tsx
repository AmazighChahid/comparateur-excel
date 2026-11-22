// Barre discrète de la présentation : avancement (pas courant sur total), précédent, suivant, choix du déroulé, liste, saisie, écran noir, plein écran, quitter ; elle s'efface sans mouvement de souris.
import { motion } from "motion/react";
import { BoutonIcone, Bouton, Menu, transitionSouple, type ElementMenu } from "../ui";
import { Defilant } from "./Defilant";
import { basculer, LECTURES, LIBELLES_LECTURES, LIBELLES_ORDRES, LIBELLES_RETENUS, LIBELLES_SORTES, ORDRES, RETENUS, SORTES, type Choix, type Comptes } from "./deroule";

export interface ProprietesCommandes {
  visible: boolean; rang: number; total: number; pleinEcran: boolean; peutCommenter: boolean; avecPages: boolean | null; choix: Choix; comptes: Comptes;
  precedent(): void; suivant(): void; liste(): void; commenter(): void; noir(): void; basculerPleinEcran(): void; quitter(): void; choisir(c: Partial<Choix>): void; choisirPages(avec: boolean): void;
  survol(dessus: boolean): void;
}

const section = (titre: string, elements: ElementMenu[]): ElementMenu[] => [{ type: "separateur" }, { type: "titre", libelle: titre }, ...elements];

export function Commandes(p: ProprietesCommandes) {
  const { choix, comptes } = p;
  const pages: ElementMenu[] = p.avecPages === null ? [] : [{ type: "separateur" }, { libelle: "Pages de synthèse en tête", coche: p.avecPages, action: () => p.choisirPages(!p.avecPages) }];
  const retenus = RETENUS.map((r): ElementMenu => ({ libelle: `${LIBELLES_RETENUS[r]} (${comptes.retenus[r]})`, coche: choix.retenus === r, action: () => p.choisir({ retenus: r }) }));
  const lignes = SORTES.map((s): ElementMenu => ({ libelle: `${LIBELLES_SORTES[s]} (${comptes.lignes[s]})`, coche: choix.lignes.includes(s), action: () => p.choisir({ lignes: basculer(choix.lignes, s) }) }));
  const lectures = LECTURES.map((l): ElementMenu => ({ libelle: `${LIBELLES_LECTURES[l]} (${comptes.lectures[l]})`, coche: choix.lectures.includes(l), action: () => p.choisir({ lectures: basculer(choix.lectures, l) }) }));
  const ordres = ORDRES.map((o): ElementMenu => ({ libelle: LIBELLES_ORDRES[o], coche: choix.ordre === o, action: () => p.choisir({ ordre: o }) }));
  const elements: ElementMenu[] = [{ type: "titre", libelle: "Écarts présentés" }, ...retenus, ...section("Lignes", lignes), ...section("Lecture", lectures), ...section("Ordre de lecture", ordres), ...pages];
  return (
    <motion.nav className="pr-commandes" aria-label="Commandes de la présentation" initial={false} animate={{ opacity: p.visible ? 1 : 0, y: p.visible ? 0 : 12 }} transition={transitionSouple} onPointerEnter={() => p.survol(true)} onPointerLeave={() => p.survol(false)} data-essai="commandes-presentation" data-visible={p.visible || undefined}>
      <BoutonIcone icone="chevronGauche" libelle="Pas précédent" raccourci="←" disabled={p.rang === 0} onClick={p.precedent} />
      <span className="pr-avancement" aria-label={`Pas ${p.rang} sur ${p.total}`}>
        <span className="chiffres"><Defilant texte={p.rang === 0 ? "Ouverture" : String(p.rang)} />{p.rang > 0 && <span className="pr-rang-sur"> / {p.total}</span>}</span>
        <span className="pr-piste"><motion.span className="pr-piste-trait" initial={false} animate={{ scaleX: p.total ? p.rang / p.total : 0 }} transition={transitionSouple} /></span>
      </span>
      <BoutonIcone icone="chevronDroite" libelle="Pas suivant" raccourci="→" disabled={p.rang === p.total} onClick={p.suivant} />
      <span className="pr-commandes-separateur" />
      <Menu elements={elements} placement="top">
        <Bouton variante="discret" taille="petit" icone="filtre" iconeFin="chevronHaut">{LIBELLES_RETENUS[choix.retenus]}</Bouton>
      </Menu>
      <BoutonIcone icone="lignes" libelle="Aller à un pas" raccourci="G" onClick={p.liste} />
      {p.peutCommenter && <BoutonIcone icone="commentaireAjout" libelle="Saisir la décision" raccourci="C" onClick={p.commenter} />}
      <BoutonIcone icone="oeilBarre" libelle="Écran noir" raccourci="B" onClick={p.noir} />
      <BoutonIcone icone={p.pleinEcran ? "quitterPleinEcran" : "pleinEcran"} libelle={p.pleinEcran ? "Quitter le plein écran" : "Plein écran"} raccourci="F" onClick={p.basculerPleinEcran} />
      <BoutonIcone icone="fermer" libelle="Quitter la présentation" raccourci="Échap" onClick={p.quitter} data-essai="quitter-presentation" />
    </motion.nav>
  );
}

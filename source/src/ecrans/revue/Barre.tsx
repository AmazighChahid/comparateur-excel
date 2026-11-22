// Barre de la revue, une rangée de 44 px : accueil, versions, Tableau / Synthèse, outils de la vue (emplacement), jauge, Enregistrer (qui porte l'état de l'enregistrement), Présenter, menu « ⋯ ».
import { useEffect, useState } from "react";
import { ouvrirAide } from "../../aide";
import { avancement, SUIVI, useActions, useComparaison, useParcours, useSession, type Session } from "../../etat";
import { useActionsExport } from "../../exports";
import type { Revue } from "../../types";
import { Anneau, basculerHabillage, Bouton, BoutonIcone, Bulle, Emplacement, Icone, Infobulle, Menu, Segmente, useDire, useHabillage, usePreference, type ElementMenu, type VarianteBouton } from "../../ui";
import { heureLisible, pluriel, texteErreur } from "../communs";
import { Actualiser } from "./Actualiser";
import { FenetreTexte, type DemandeTexte } from "./Texte";
import { Versions } from "./Versions";

/** Touche du mode épuré, inscrite dans la table des raccourcis de l'aide. */
export const TOUCHE_EPURE = "Ctrl+Maj+E";

function Jauge({ revue }: { revue: Revue }) {
  const chargee = useComparaison();
  const { version } = useSession();
  const v = chargee?.versions.find((x) => x.ref.id === version) ?? chargee?.versions[0];
  if (!chargee || !v) return null;
  const a = avancement(revue, chargee, v.ref.id);
  const b = v.resultat.bilan;
  const detail = (
    <dl className="rv-jauge-detail" data-essai="detail-jauge">
      <div><dt>Justifiés</dt><dd>{a.justifies}</dd></div>
      <div><dt>À justifier</dt><dd>{a.aJustifier}</dd></div>
      {/* « À suivre » se compte à part : justifiés ou non. */}
      <div data-essai="jauge-suivi"><dt><Icone nom={SUIVI.icone} taille={14} /><span className="lecteur">{SUIVI.libelle}</span></dt><dd>{a.aSuivre} à suivre</dd></div>
      <div><dt>Écarts de cellule</dt><dd>{b.ecarts}, dont {b.significatifs} significatifs</dd></div>
      <div><dt>Lignes</dt><dd>{pluriel(b.ajoutees, "ajoutée")}, {pluriel(b.supprimees, "supprimée")}</dd></div>
    </dl>
  );
  return (
    <Bulle libelle="Avancement de la justification" placement="bottom-end" contenu={<><strong>{chargee.comparaison.tableau} face à {v.ref.libelle}</strong>{detail}</>}>
      <button type="button" className="rv-jauge" aria-label={`${a.justifies} écarts justifiés sur ${a.significatifs} significatifs, ${a.aSuivre} à suivre`} data-essai="jauge-revue" data-suivis={a.aSuivre} data-justifies={a.justifies} data-significatifs={a.significatifs} data-ajoutees={b.ajoutees} data-supprimees={b.supprimees} data-cellules={b.ecarts}>
        <Anneau valeur={a.significatifs ? a.justifies / a.significatifs : 1} libelle="Écarts justifiés" taille={18} epaisseur={2.5} ton={a.aJustifier ? "accent" : "favorable"}><span /></Anneau>
        <span className="chiffres">{a.justifies}/{a.significatifs}</span>
      </button>
    </Bulle>
  );
}

interface EtatBouton { cle: string; variante: VarianteBouton; libelle: string; bulle: string }

/** États du bouton : secondaire au repos (l'orange du signal reste rare), point d'accent pour un brouillon, ton d'avertissement pour un refus. */
function etatEnregistrement(enregistrement: Session["enregistrement"], lectureSeule: boolean, revue: Revue, motif: string | null, depuis: string | null): EtatBouton {
  const nom = revue.principal.classeur;
  if (lectureSeule) return { cle: "figee", variante: "discret", libelle: "Lecture seule", bulle: "Page figée\u00a0: la revue se lit, elle ne s'enregistre pas." };
  if (enregistrement === "brouillon") return { cle: "brouillon", variante: "secondaire", libelle: "Enregistrer", bulle: `Brouillon ${depuis ? `depuis ${heureLisible(depuis)}` : "en attente"}\u00a0: des modifications ne sont pas encore dans «\u00a0${nom}\u00a0».` };
  if (enregistrement === "enCours") return { cle: "encours", variante: "secondaire", libelle: "Enregistrement…", bulle: `Écriture dans «\u00a0${nom}\u00a0»…` };
  if (enregistrement === "refuse") return { cle: "refuse", variante: "secondaire", libelle: "Réessayer", bulle: `Enregistrement refusé\u00a0: ${motif ?? "voir le message à l'écran"}. La revue reste en brouillon${depuis ? ` depuis ${heureLisible(depuis)}` : ""}.` };
  if (revue.enregistree) return { cle: "propre", variante: "discret", libelle: `Enregistrée à ${heureLisible(revue.enregistree)}`, bulle: `Revue enregistrée dans «\u00a0${nom}\u00a0» à ${heureLisible(revue.enregistree)}.` };
  return { cle: "neuve", variante: "discret", libelle: "Enregistrer", bulle: "Revue jamais enregistrée." };
}

/** Bouton Enregistrer : son libellé, son ton et son infobulle disent l'état (brouillon, en cours, enregistrée à l'heure dite, refusée et pourquoi). */
function Enregistrer({ revue }: { revue: Revue }) {
  const { enregistrement, lectureSeule } = useSession();
  const actions = useActions();
  const { refus } = useParcours();
  // Heure à laquelle la revue est passée en brouillon : dite par la bulle.
  const [depuis, setDepuis] = useState<string | null>(null);
  useEffect(() => {
    if (enregistrement === "propre") setDepuis(null);
    else setDepuis((d) => d ?? new Date().toISOString());
  }, [enregistrement]);
  const { cle, variante, libelle, bulle } = etatEnregistrement(enregistrement, lectureSeule, revue, refus ?? null, depuis);
  return (
    <Infobulle contenu={bulle} raccourci={lectureSeule ? undefined : "Ctrl+S"}>
      <Bouton variante={variante} taille="petit" className={`rv-enregistrer ${cle}`} icone={cle === "propre" ? "coche" : cle === "refuse" ? "avertissement" : "enregistrer"} etat={enregistrement === "enCours" ? "chargement" : "repos"} disabled={lectureSeule} onClick={() => void actions.enregistrer()} data-essai="etat-enregistrement" data-etat={cle}>
        {libelle}
        {cle === "brouillon" && <span className="rv-point" aria-hidden="true" />}
      </Bouton>
    </Infobulle>
  );
}

function MenuPlus({ revue }: { revue: Revue }) {
  const session = useSession();
  const actions = useActions();
  const exports = useActionsExport();
  const dire = useDire();
  const habillage = useHabillage();
  const [epure, setEpure] = usePreference("revue.epure", false);
  const [texte, setTexte] = useState<DemandeTexte | null>(null);
  const basculer = () => {
    // Le dévoilement part du coin du menu « ⋯ », au bord droit de la barre.
    basculerHabillage({ x: innerWidth - 24, y: 22 }).catch((e: unknown) => dire(`Bascule d'habillage impossible\u00a0: ${texteErreur(e)}`, { ton: "erreur" }));
  };
  const exporter: ElementMenu[] = exports.filter((x) => x.disponible(session)).map((x) => ({ libelle: x.libelle, icone: x.icone, action: () => void x.executer() }));
  const tete: ElementMenu[] = [{ type: "titre", libelle: revue.titre }, ...(session.lectureSeule ? [] : [{ libelle: "Renommer la revue…", icone: "modifier", action: () => setTexte({ titre: "Titre de la revue", libelle: "Titre", valeur: revue.titre, valider: (titre) => actions.modifierRevue((r) => ({ ...r, titre })) }) } satisfies ElementMenu]), { type: "sousMenu", libelle: "Exporter", icone: "exporter", elements: exporter.length ? exporter : [{ libelle: "Aucun export possible ici", desactive: true, action: () => undefined }] }, { type: "separateur" }];
  const edition: ElementMenu[] = session.lectureSeule ? [] : [{ libelle: "Annuler", icone: "annuler", raccourci: "Ctrl+Z", desactive: !session.peutAnnuler, action: actions.annuler }, { libelle: "Rétablir", icone: "retablir", raccourci: "Ctrl+Y", desactive: !session.peutRetablir, action: actions.retablir }, { type: "separateur" }];
  const outils: ElementMenu[] = [{ libelle: "Palette de commandes", icone: "commande", raccourci: "Ctrl+K", action: () => actions.ouvrirPalette(true) }, { libelle: "Mode épuré", icone: "pleinEcran", raccourci: TOUCHE_EPURE, coche: epure, action: () => setEpure(!epure) }, { libelle: habillage === "sombre" ? "Habillage clair" : "Habillage sombre", icone: habillage === "sombre" ? "soleil" : "lune", action: basculer }, { type: "separateur" }];
  const aide: ElementMenu[] = [{ libelle: "Mode d'emploi", icone: "aide", raccourci: "F1", action: () => ouvrirAide("aide") }, { libelle: "Raccourcis clavier", icone: "clavier", raccourci: "?", action: () => ouvrirAide("raccourcis") }, { libelle: "Préférences", icone: "reglages", raccourci: "Ctrl+,", action: () => ouvrirAide("preferences") }];
  return (
    <>
      <Menu elements={[...tete, ...edition, ...outils, ...aide]} placement="bottom-end">
        <BoutonIcone icone="points" libelle="Plus d'actions" data-essai="menu-plus" />
      </Menu>
      <FenetreTexte demande={texte} fermer={() => setTexte(null)} />
    </>
  );
}

export function Barre({ revue }: { revue: Revue }) {
  const session = useSession();
  const actions = useActions();
  return (
    <div className="rv-barre" data-essai="barre-revue">
      {!session.lectureSeule && <BoutonIcone icone="accueil" libelle="Revenir à l'accueil" taille="petit" onClick={actions.fermerRevue} data-essai="accueil" />}
      <Versions revue={revue} />
      <Segmente libelle="Vue" taille="petit" valeur={session.vue} options={[{ valeur: "tableau", libelle: "Tableau", icone: "tableau" }, { valeur: "synthese", libelle: "Synthèse", icone: "tableauDeBord" }]} onChange={actions.choisirVue} />
      <Emplacement nom="outils" className="rv-outils" />
      <Actualiser />
      <Jauge revue={revue} />
      <Enregistrer revue={revue} />
      <Bouton variante="discret" taille="petit" icone="presenter" onClick={() => actions.presenter(true)} data-essai="presenter">Présenter</Bouton>
      <MenuPlus revue={revue} />
    </div>
  );
}

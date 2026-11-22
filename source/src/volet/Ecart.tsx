// Un élément du volet sur deux lignes : l'évolution en premier (avant → après, écart signé au ton de sa lecture, écart relatif), puis en petit la ligne et la colonne que son groupe ne dit pas déjà, les colonnes choisies par l'utilisateur, la cause et l'extrait ; case de sélection, chevron du dépli, menu du clic droit, détail déplié sur place.
import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { SUIVI, useActions, useSession, type ComparaisonChargee } from "../etat";
import { LIBELLES_CAUSE } from "../revue";
import type { Lecture, Statut } from "../types";
import { BoutonIcone, Coche, Icone, MarqueTon, MenuContextuel, type ElementMenu } from "../ui";
import { Detail } from "./Detail";
import { ancreDe, saisieDe, type Element, type Groupement, type Maj } from "./modele";
import { CAUSES, repereDe } from "./reperes";

interface Proprietes {
  element: Element; chargee: ComparaisonChargee; version: string;
  tabulable: boolean; courant: boolean; vise: boolean; deplie: boolean; selectionne: boolean;
  /** Regroupement de la liste : l'élément ne répète pas ce que dit la tête de son groupe. */
  groupement: Groupement;
  /** Valeurs des colonnes choisies par l'utilisateur pour cette ligne, dans l'ordre du choix. */
  extras: string[];
  /** Rang de la dernière mise en lumière demandée par la grille ; 0 = aucune. */
  pulsation: number;
  /** Compteur : chaque hausse met le curseur dans le commentaire (touche C). */
  saisie: number;
  /** Simple clic : vise la cellule (et referme le détail) ; double clic : ouvre le détail. */
  onClic: (evenement: MouseEvent) => void; onDoubleClic: () => void; onCase: () => void; onDeplier: (ouvert: boolean) => void; onRendreFocus: () => void;
}

const LECTURES: Record<Lecture, string> = { favorable: "favorable", defavorable: "défavorable", neutre: "neutre" };

/** Repère du statut, au ton de l'état ; la coche se trace quand l'écart vient de passer à « justifié ». */
function PointStatut({ statut, trace }: { statut: Statut | null; trace: boolean }) {
  if (statut === null) return <span className="vl-point avertissement" title="Avertissement du rapprochement"><Icone nom="avertissement" taille={12} /></span>;
  const { ton, icone, libelle } = repereDe(statut);
  return <span className={`vl-point ${ton}`} title={libelle} data-essai="statut">{statut === "justifie" && trace ? <Coche taille={12} /> : <Icone nom={icone} taille={12} />}<span className="lecteur">{libelle}</span></span>;
}

export function Ecart({ element: e, chargee, version, tabulable, courant, vise, deplie, selectionne, groupement, extras, pulsation, saisie, onClic, onDoubleClic, onCase, onDeplier, onRendreFocus }: Proprietes) {
  const { lectureSeule } = useSession();
  const actions = useActions();
  const precedent = useRef(e.statut);
  const [trace, setTrace] = useState(false);
  useEffect(() => {
    if (e.statut === "justifie" && precedent.current !== "justifie") setTrace(true);
    precedent.current = e.statut;
  }, [e.statut]);
  const commentable = !lectureSeule && e.statut !== null;
  const poser = (maj: Maj) => actions.commenter(saisieDe(e, chargee.comparaison.id, version, maj));
  const menu = (): ElementMenu[] => {
    const elements: ElementMenu[] = [];
    const { cle, colonne, statut, commentaire } = e;
    if (cle !== null) elements.push({ libelle: colonne ? "Aller à la cellule" : "Aller à la ligne", icone: "cellule", raccourci: "Entrée", action: () => actions.viser({ cle, colonne }) });
    if (e.sorte !== "avertissement") elements.push({ libelle: deplie ? "Replier" : "Déplier", icone: deplie ? "chevronHaut" : "chevronBas", raccourci: deplie ? "←" : "→", action: () => onDeplier(!deplie) });
    if (!commentable || statut === null) return elements;
    elements.push({ type: "separateur" });
    const ancre = ancreDe(e, chargee.comparaison.id, version);
    elements.push({ libelle: "Accepter dans l'état", icone: "coche", coche: commentaire?.accepte ?? false, raccourci: "A", action: () => actions.accepter(ancre) });
    elements.push({ libelle: SUIVI.libelle, icone: SUIVI.icone, coche: e.suivi, raccourci: "S", action: () => actions.marquerSuivi(ancre) });
    elements.push({ type: "sousMenu", libelle: "Cause", icone: "info", elements: [{ libelle: "Sans cause", coche: !commentaire?.cause, action: () => poser({ cause: null }) }, ...CAUSES.map((c): ElementMenu => ({ libelle: LIBELLES_CAUSE[c], coche: commentaire?.cause === c, action: () => poser({ cause: c }) }))] });
    elements.push({ libelle: selectionne ? "Retirer de la sélection" : "Ajouter à la sélection", icone: "plus", raccourci: "Espace", action: onCase });
    if (commentaire) elements.push({ type: "separateur" }, { libelle: "Supprimer le commentaire", icone: "supprimer", danger: true, action: () => actions.retirerCommentaire(commentaire.id) });
    return elements;
  };
  const { ecart, commentaire } = e;
  // Ligne d'évolution, en premier : valeurs et écart d'une cellule, état d'une ligne, texte d'un avertissement.
  const evolution = e.sorte === "avertissement" ? <span className="vl-message">{e.message}</span> : e.sorte === "ligne" ? <span className="vl-ligne-etat"><Icone nom="commentaire" taille={12} />{commentaire?.texte || "Commentaire de ligne"}</span> : !ecart ? <span className="vl-ligne-etat">{e.sorte === "ajoutee" ? "Ligne ajoutée" : "Ligne supprimée"}</span> : ecart.delta !== null ? <span className="vl-valeurs chiffres">{ecart.avant || "vide"}<span className="vl-fleche">→</span>{ecart.apres || "vide"}</span> : <span className="vl-valeurs">{ecart.avant || "vide"}<span className="vl-fleche">→</span>{ecart.apres || "vide"}</span>;
  // Seconde ligne : ce que la tête du groupe ne dit pas déjà, puis les colonnes choisies, la cause et l'extrait du commentaire.
  const nom = groupement === "ligne" ? null : e.ligne || "Rapprochement";
  const colonne = groupement === "colonne" ? null : e.colonne;
  const details = [...extras.filter((x) => x !== "")];
  return (
    <MenuContextuel elements={menu}>
      <div className={`vl-el ${e.sorte}${e.significatif || e.sorte !== "ecart" ? "" : " faible"}${courant ? " courant" : ""}${vise ? " vise" : ""}${deplie ? " deplie" : ""}${selectionne ? " selectionne" : ""}`} data-essai="ecart-volet" data-cle={e.cle ?? ""} data-colonne={e.colonne ?? ""} data-statut={e.statut ?? ""} data-suivi={e.suivi || undefined} data-delta={ecart?.delta ?? ""} data-relatif={ecart?.relatif ?? ""}>
        {pulsation > 0 && <span key={pulsation} className="vl-pulsation" aria-hidden="true" />}
        {commentable && <button type="button" role="checkbox" className="vl-case" aria-checked={selectionne} aria-label={`Sélectionner ${e.ligne}${e.colonne ? `, ${e.colonne}` : ""}`} tabIndex={-1} onClick={onCase}><Icone nom="coche" taille={12} /></button>}
        <button type="button" className="vl-tete" tabIndex={tabulable ? 0 : -1} aria-expanded={e.sorte === "avertissement" ? undefined : deplie} onClick={onClic} onDoubleClick={onDoubleClic}>
          <span className="vl-reperes">
            <PointStatut statut={e.statut} trace={trace} />
            {e.suivi && <span className={`vl-point ${SUIVI.ton} vl-drapeau`} title={SUIVI.libelle} data-essai="suivi"><Icone nom={SUIVI.icone} taille={12} /><span className="lecteur">{SUIVI.libelle}</span></span>}
          </span>
          <span className="vl-evolution">
            {evolution}
            {ecart && <span className={`vl-val chiffres ${ecart.lecture}`}><MarqueTon ton={ecart.lecture} taille={8} />{ecart.libelle}<span className="lecteur">, {LECTURES[ecart.lecture]}</span></span>}
            {ecart?.libelleRelatif && <span className="vl-relatif chiffres">{ecart.libelleRelatif}</span>}
          </span>
          <span className="vl-qui">
            {nom && <b className="vl-nom">{nom}</b>}
            {colonne && <span className="vl-col">{colonne}</span>}
            {details.map((d, i) => <span key={i} className="vl-extra">{d}</span>)}
            {commentaire?.cause && <span className="vl-cause">{LIBELLES_CAUSE[commentaire.cause]}</span>}
            {e.sorte !== "ligne" && commentaire?.texte && <span className="vl-extrait">{commentaire.texte}</span>}
          </span>
        </button>
        {e.sorte !== "avertissement" && <BoutonIcone className="vl-deplier" icone={deplie ? "chevronHaut" : "chevronBas"} taille="petit" libelle={deplie ? "Replier l'écart" : "Déplier l'écart"} raccourci={deplie ? "←" : "→"} tabIndex={-1} onClick={() => onDeplier(!deplie)} data-essai="deplier-ecart" />}
        <AnimatePresence initial={false}>{deplie && e.sorte !== "avertissement" && <Detail key="detail" element={e} chargee={chargee} version={version} saisie={saisie} onFermer={() => { onDeplier(false); onRendreFocus(); }} />}</AnimatePresence>
      </div>
    </MenuContextuel>
  );
}

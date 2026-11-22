// Mini-carte d'une cellule ou d'une ligne, compacte (320 px) : pivot et description de la ligne en titre, colonne en petit dessous, drapeau « à suivre » et coche « accepter » en haut ; évolution (valeur comparée → valeur principale, écart, tendance) toujours visible ; épinglée : champ du commentaire, cause et signature, historique replié.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { nomDeLigne, sensDe, STATUTS, SUIVI, useActions, type ComparaisonChargee, type SaisieCommentaire } from "../etat";
import { fil } from "../revue";
import type { Ecart, Lecture, LigneComparee, Revue } from "../types";
import { BoutonIcone, BulleAncree, Icone, Pastille, Tendance } from "../ui";
import { Details } from "./Details";
import { ancreDe, designationDe, ETATS_LIGNE, historique, serie, visible, type Etape } from "./donnees";
import { Saisie, type Brouillon } from "./Saisie";

/** Carte ouverte : cellule (`colonne`) ou ligne (`colonne` null), ancrée à son élément ; épinglée, elle ne se ferme plus quand la souris s'éloigne. `reprise` : saisie rendue après Échap, sur sa version. */
export interface Carte { cle: string; colonne: string | null; element: HTMLElement; epinglee: boolean; saisie: boolean; clavier?: boolean; reprise?: SaisieCommentaire }

export interface ProprietesMiniCarte {
  carte: Carte | null;
  chargee: ComparaisonChargee;
  /** Version comparée affichée par la grille : la carte s'ouvre sur elle. */
  version: string;
  index: Map<string, LigneComparee>[];
  revue: Revue;
  lectureSeule: boolean;
  /** Fermeture demandée ; `clavier` : par Échap, le focus revient à la grille. */
  onFermer(clavier?: boolean): void;
  onEpingler(): void;
  /** Saisie non enregistrée de la carte, à chaque changement ; null : rien à garder. */
  surSaisie(saisie: SaisieCommentaire | null): void;
  /** Pose la saisie non enregistrée (changement de version dans la carte). */
  garderSaisie(): void;
}

const LECTURES: Record<Lecture, string> = { favorable: "favorable", defavorable: "défavorable", neutre: "neutre" };
const ETATS_COURTS: Record<LigneComparee["etat"], string> = { ajoutee: "Ligne ajoutée", supprimee: "Ligne supprimée", nonRapprochee: "Non rapprochée", commune: "Ligne commune" };
/** « de » élidé devant une voyelle ou un h : « d'Octobre 2026 », « de Septembre 2026 ». */
const de = (libelle: string): string => (/^[aeiouyhàâäéèêëîïôöûüÿ]/i.test(libelle) ? `d'${libelle}` : `de ${libelle}`);

/** État d'une ligne face à une version, en toutes lettres : « Ajoutée dans Octobre 2026, absente de Septembre 2026 ». */
const etatDeLigne = (etape: Etape, principal: string): string => {
  const etat = etape.ligne?.etat, version = etape.version.ref.libelle;
  if (!etat) return `Ligne absente ${de(version)}`;
  if (etat === "ajoutee") return `Ajoutée dans ${principal}, absente ${de(version)}`;
  if (etat === "supprimee") return `Supprimée depuis ${version}, absente ${de(principal)}`;
  return etat === "commune" ? `Ligne présente dans ${principal} et ${version}` : ETATS_LIGNE[etat];
};

export function MiniCarte(p: ProprietesMiniCarte) {
  return (
    <BulleAncree ancre={p.carte?.element ?? null} onFermer={() => p.onFermer()} placement="right-start" libelle={p.carte?.colonne === null ? "Détail de la ligne" : "Détail de la cellule"}>
      {p.carte && <Contenu key={`${p.carte.cle}\u0001${p.carte.colonne}`} {...p} carte={p.carte} />}
    </BulleAncree>
  );
}

function Contenu({ carte, chargee, version, index, revue, lectureSeule, onFermer, onEpingler, surSaisie, garderSaisie }: ProprietesMiniCarte & { carte: Carte }) {
  const actions = useActions();
  const versions = chargee.versions;
  const [rang, setRang] = useState(Math.max(0, versions.findIndex((v) => v.ref.id === (carte.reprise?.version ?? version))));
  const boite = useRef<HTMLDivElement>(null);
  const deployee = carte.epinglee;
  // Ouverte au clavier (Entrée, F7) ou pour commenter : le focus entre dans la carte (← et → y changent de version, Échap la ferme), ou dans son champ. La carte reste cachée tant qu'elle n'est pas placée : on attend qu'elle se montre.
  useEffect(() => {
    if (!carte.clavier && !carte.saisie) return;
    let essais = 0, image = 0;
    const placer = () => {
      const cible = carte.saisie ? boite.current?.querySelector("textarea") : boite.current;
      if (cible && getComputedStyle(cible).visibility !== "hidden") cible.focus();
      else if (essais++ < 30) image = requestAnimationFrame(placer);
    };
    image = requestAnimationFrame(placer);
    return () => cancelAnimationFrame(image);
  }, [carte]);
  // Saisie rendue après Échap : de nouveau à garder si la carte se ferme sans enregistrer.
  useEffect(() => { if (carte.reprise) surSaisie(carte.reprise); }, [carte]);
  const j = carte.colonne === null ? -1 : chargee.principale.colonnes.findIndex((c) => c.nom === carte.colonne);
  const etapes = historique(versions, index, carte.cle, Math.max(0, j));
  const etape = etapes[rang];
  const ligne = etape.ligne ?? etapes.find((e) => e.ligne)?.ligne;
  const principale = ligne && ligne.principale !== null && j >= 0 ? chargee.principale.lignes[ligne.principale].cellules[j] : null;
  const ecart = j >= 0 ? etape.ecart : null;
  const ancre = ancreDe(chargee, etape.version.ref.id, etape.ligne, carte.cle, carte.colonne);
  // Fil de l'ancre, du plus récent au plus ancien ; une ligne au pivot vide ne lit que les commentaires de sa version et de sa période.
  const commentaires = fil(revue, chargee.comparaison.id, carte.cle, carte.colonne).filter((c) => visible(c, revue.principal.id, etape.version.ref.id));
  const courant = commentaires.find((c) => c.periode === revue.principal.id && c.version === ancre.version);
  const justifie = courant?.statut === "justifie", suivi = courant?.suivi ?? false;
  const changer = (pas: 1 | -1) => {
    garderSaisie();
    setRang((r) => Math.min(versions.length - 1, Math.max(0, r + pas)));
  };
  const surTouche = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLElement && e.target.matches("input, textarea") && e.key !== "Escape") return;
    if (e.key === "Escape") {
      e.stopPropagation();
      onFermer(true);
    }
    else if (e.key === "ArrowLeft") changer(1);
    else if (e.key === "ArrowRight") changer(-1);
    else return;
    e.preventDefault();
  };
  const saisieDe = (b: Brouillon): SaisieCommentaire => ({ ...ancre, ...b });
  const modifierAuteurDate = (id: string, auteur: string, date: string) => actions.modifierRevue((r) => ({ ...r, commentaires: r.commentaires.map((c) => (c.id === id ? { ...c, auteur, date } : c)) }));
  const nom = ligne ? nomDeLigne(chargee, etape.version.ref.id, carte.cle) : carte.cle;
  const designation = ligne ? designationDe(chargee, ligne) : null;
  const tracee = j >= 0 && serie(etapes, principale).filter((v) => v !== null).length >= 2 && etapes.some((x) => x.ecart?.type === "nombre" || x.ecart?.type === "taux");
  const titre = `${nom}${designation ? ` · ${designation}` : ""} — ${carte.colonne ?? "Ligne"}`;
  return (
    <div ref={boite} className={`gr-carte${deployee ? " deployee" : ""}`} tabIndex={-1} data-essai="mini-carte" data-deployee={deployee || undefined} onKeyDown={surTouche} onPointerDown={onEpingler}>
      <header className="gr-carte-tete">
        <div className="gr-carte-titre" data-essai="carte-titre" title={titre}>
          <p className="gr-carte-pivot"><b>{nom}</b>{designation && <span className="gr-carte-designation">{` · ${designation}`}</span>}</p>
          <p className="gr-carte-colonne">{carte.colonne ?? "Ligne"}</p>
        </div>
        <BoutonIcone icone={SUIVI.icone} taille="petit" actif={suivi} className={`gr-carte-icone${suivi ? " suivi" : ""}`} libelle={suivi ? "Retirer le drapeau « à suivre »" : "Marquer à suivre"} disabled={lectureSeule} onClick={() => actions.marquerSuivi(ancre)} data-essai="carte-suivi" />
        <BoutonIcone icone={STATUTS[1].icone} taille="petit" actif={courant?.accepte ?? false} className={`gr-carte-icone${justifie ? " justifie" : ""}`} libelle={courant?.accepte ? "Lever l'acceptation" : justifie ? "Justifié par le commentaire" : "Accepter dans l'état"} disabled={lectureSeule} onClick={() => actions.accepter(ancre)} data-essai="carte-accepter" />
        {carte.epinglee && <BoutonIcone icone="fermer" taille="petit" libelle="Fermer la carte" raccourci="Échap" onClick={() => onFermer(true)} />}
      </header>
      <Evolution etape={etape} cellule={j >= 0} principal={revue.principal.libelle} avant={j >= 0 ? ecart?.avant ?? etape.avant?.texte ?? "—" : etape.ligne && etape.ligne.etat !== "ajoutee" ? nom : "—"} apres={j >= 0 ? ecart?.apres ?? principale?.texte ?? "—" : ligne && ligne.etat !== "supprimee" ? nom : "—"} ecart={ecart} relatif={!!chargee.comparaison.reglages[carte.colonne ?? ""]?.relatif} calculee={!!principale?.formule} />
      {deployee && <Pastilles ecart={ecart} lien={ecart?.cas === "lienModifie" ? `${etape.avant?.lien ?? "—"} → ${principale?.lien ?? "—"}` : null} />}
      {deployee && <Saisie key={ancre.version ?? "sans"} courant={courant} lectureSeule={lectureSeule} invite={j >= 0 ? "Justifier l'écart…" : "Justifier la ligne…"} reprise={carte.reprise && carte.reprise.version === ancre.version ? carte.reprise : undefined} enregistrer={(b) => actions.commenter(saisieDe(b))} surBrouillon={(b) => surSaisie(b && saisieDe(b))} modifierAuteurDate={modifierAuteurDate} />}
      {deployee && <Details etapes={etapes} rang={rang} changer={changer} valeurPrincipale={j >= 0 ? principale?.texte ?? "" : null} principal={revue.principal.libelle} ecart={ecart} courbe={tracee ? serie(etapes, principale) : null} anterieurs={commentaires.filter((c) => c !== courant)} />}
    </div>
  );
}

/** Évolution, toujours visible (carte de survol comprise) : valeur comparée → valeur principale, au format de la cellule (noms des versions en infobulle), puis l'écart avec sa tendance, sa lecture et l'écart relatif quand la colonne l'affiche, « Calculé » en petit ; pour une ligne, sa présence et son état. Les valeurs se coupent, jamais l'écart : la ligne passe à la suivante plutôt que de le cacher. */
function Evolution({ etape, cellule, principal, avant, apres, ecart, relatif, calculee }: { etape: Etape; cellule: boolean; principal: string; avant: string; apres: string; ecart: Ecart | null; relatif: boolean; calculee: boolean }) {
  const version = etape.version.ref.libelle;
  const sens = ecart ? sensDe(ecart) : null;
  // Un changement de texte se lit déjà dans le passage avant → après : la pastille ne le répète pas.
  const libelle = ecart && ecart.delta === null && ecart.libelle === `${ecart.avant} → ${ecart.apres}` ? "Modifié" : ecart?.libelle ?? "";
  return (
    <div className="gr-carte-evolution" data-essai="carte-evolution">
      <span className="gr-carte-passage">
        <span className="gr-carte-valeur chiffres" data-essai="carte-avant" title={`${version} : ${avant}`}>{avant}</span>
        <Icone nom="suivant" taille={12} />
        <span className="gr-carte-valeur chiffres" data-essai="carte-apres" title={`${principal} : ${apres}`}>{apres}</span>
      </span>
      {ecart ? (
        <span className={`gr-carte-ecart${ecart.significatif ? "" : " faible"}`} data-essai="carte-ecart" title={`${ecart.libelle}${ecart.libelleRelatif ? ` (${ecart.libelleRelatif})` : ""}, ${ecart.significatif ? LECTURES[ecart.lecture] : "sous le seuil"}`}>
          {sens ? <Tendance sens={sens} lecture={ecart.lecture} valeur={libelle} forme="pastille" /> : <Pastille ton={ecart.lecture}>{libelle}</Pastille>}
          {relatif && ecart.libelleRelatif && <span className={`gr-carte-relatif chiffres ${ecart.lecture}`}>{ecart.libelleRelatif}</span>}
          {(!sens || !ecart.significatif) && <span className="lecteur">{ecart.significatif ? LECTURES[ecart.lecture] : "sous le seuil"}</span>}
        </span>
      ) : (
        <span className={`gr-carte-etat${etape.ligne ? ` ${etape.ligne.etat}` : ""}`} data-essai="carte-etat" title={cellule ? undefined : etatDeLigne(etape, principal)}>{cellule ? (etape.ligne ? (etape.ligne.etat === "commune" ? "Égal" : ETATS_COURTS[etape.ligne.etat]) : "Absente") : etape.ligne ? ETATS_COURTS[etape.ligne.etat] : "Absente"}</span>
      )}
      {calculee && <span className="gr-carte-calcule" title="Valeur calculée par une formule">Calculé</span>}
    </div>
  );
}

/** Repères d'une cellule épinglée, seulement s'il y en a : erreur apparue ou disparue, type changé, lien modifié. */
function Pastilles({ ecart, lien }: { ecart: Ecart | null; lien: string | null }) {
  const erreur = ecart?.cas === "erreurApparue" || ecart?.cas === "erreurDisparue";
  if (!erreur && ecart?.cas !== "typeChange" && !lien) return null;
  return (
    <div className="gr-carte-pastilles">
      {erreur && <Pastille ton="avertissement" icone="avertissement">{ecart?.cas === "erreurApparue" ? "Erreur apparue" : "Erreur disparue"}</Pastille>}
      {ecart?.cas === "typeChange" && <Pastille ton="avertissement" icone="avertissement">Type changé</Pastille>}
      {lien && <Pastille ton="info" icone="lien">{lien}</Pastille>}
    </div>
  );
}

// Outils de la grille posés dans les emplacements de la coque : loupe qui se déploie, cartes « Affichage » (filtres de lignes, couleurs des écarts, vue), « Segment » et « Annoter » ; pastilles des filtres actifs ; pied : statistiques de la sélection, lignes réduites, zoom.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { LIBELLES_TYPE } from "../comparaison";
import type { Affichage, ColonneLue, Lecture, ReglageColonne, RegleFiltre, SegmentColonne } from "../types";
import type { CategorieCouleur, FiltreLignes } from "./donnees";
import type { Justifiees } from "./lignes";
import { Bascule, Bouton, BoutonIcone, Bulle, Carte, Champ, formaterNombre, Icone, Infobulle, transitionSouple, useMouvementReduit, type NomIcone } from "../ui";
import { basculerSegment } from "./segments";
import { libelleRegle, Statistiques, type EtatTableau } from "./tableau";

const ZOOMS = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];
/** Largeur du champ de recherche déployé, en px. */
const LARGEUR_RECHERCHE = 260;

/** Bouton d'outil et sa carte (`Carte` du système d'interface) ; `contenu` reçoit de quoi fermer la carte. */
export function CarteBouton({ icone, libelle, essai, contenu }: { icone: NomIcone; libelle: string; essai: string; contenu(fermer: () => void): ReactNode }) {
  return <Carte libelle={libelle} essai={`carte-${essai}`} classe="gr-carte-outil" declencheur={<Bouton taille="petit" variante="discret" icone={icone} data-essai={`outil-${essai}`}>{libelle}</Bouton>}>{(fermer) => contenu(fermer)}</Carte>;
}

export interface ProprietesRecherche {
  ouverte: boolean;
  surOuverte(ouverte: boolean): void;
  valeur: string;
  surValeur(texte: string): void;
  resultat: { total: number; rang: number };
  suivant(): void;
  precedent(): void;
}

/** Loupe : au clic ou par Ctrl+F, le champ se déploie, avec le compte des résultats et suivant / précédent ; vide, il se replie en perdant le focus ou par Échap. */
export function Recherche({ ouverte, surOuverte, valeur, surValeur, resultat, suivant, precedent }: ProprietesRecherche) {
  const reduit = useMouvementReduit();
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ouverte) boite.current?.querySelector("input")?.focus(); }, [ouverte]);
  return (
    <div className="gr-recherche" data-essai="recherche-grille" data-ouverte={ouverte || undefined}>
      <AnimatePresence initial={false} mode="popLayout">
        {ouverte ? (
          <motion.div key="champ" ref={boite} className="gr-recherche-champ" initial={reduit ? { opacity: 0 } : { width: 28, opacity: 0 }} animate={{ width: LARGEUR_RECHERCHE, opacity: 1 }} exit={reduit ? { opacity: 0 } : { width: 28, opacity: 0 }} transition={transitionSouple}>
            <Champ libelle="Rechercher dans le tableau" libelleMasque type="recherche" icone="recherche" placeholder="Rechercher" valeur={valeur} onChange={surValeur} suffixe={valeur ? <span className="chiffres gr-compte">{resultat.total ? `${resultat.rang} sur ${resultat.total}` : "aucun"}</span> : undefined} onBlur={() => { if (!valeur) surOuverte(false); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (e.shiftKey) precedent(); else suivant(); } else if (e.key === "Escape") { e.preventDefault(); surValeur(""); surOuverte(false); } }} />
            <BoutonIcone icone="chevronHaut" taille="petit" libelle="Résultat précédent" raccourci="Maj+Entrée" disabled={!resultat.total} onClick={precedent} />
            <BoutonIcone icone="chevronBas" taille="petit" libelle="Résultat suivant" raccourci="Entrée" disabled={!resultat.total} onClick={suivant} />
          </motion.div>
        ) : (
          <motion.span key="loupe" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <BoutonIcone icone="recherche" taille="petit" libelle="Rechercher dans le tableau" raccourci="Ctrl+F" onClick={() => surOuverte(true)} data-essai="loupe" />
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Libellés des filtres de lignes et des catégories de couleur. */
export const LIBELLES_FILTRES: Record<FiltreLignes, string> = { modifiees: "Modifiées", ajoutees: "Ajoutées", supprimees: "Supprimées", nonRapprochees: "Non rapprochées" };
const FILTRES: FiltreLignes[] = ["modifiees", "ajoutees", "supprimees", "nonRapprochees"];
export const LIBELLES_COULEURS: Record<CategorieCouleur, string> = { favorable: "Favorables", defavorable: "Défavorables", neutre: "Neutres", ajoutee: "Ajoutées", supprimee: "Supprimées" };
const COULEURS: CategorieCouleur[] = ["favorable", "defavorable", "neutre", "ajoutee", "supprimee"];

export interface ProprietesAffichage {
  affichage: Affichage;
  modifier(patch: Partial<Affichage>): void;
  filtres: readonly FiltreLignes[];
  comptes: { lignes: Record<FiltreLignes, number>; lectures: Record<Lecture, number> };
  /** Lignes ajoutées et supprimées dont le commentaire de ligne est justifié. */
  justifiees: Justifiees;
  basculerFiltre(filtre: FiltreLignes): void;
  /** Couleurs des écarts affichées ; catégories masquées dans la légende-filtre ; lecture retenue par un clic sur son nombre. */
  couleurs: boolean;
  couleursMasquees: ReadonlySet<CategorieCouleur>;
  basculerCouleur(categorie: CategorieCouleur): void;
  filtreLecture: Lecture | null;
  filtrerCategorie(categorie: CategorieCouleur): void;
  reperes: boolean;
  surReperes(reperes: boolean): void;
  annotations: { visibles: boolean; nombre: number; afficher(visibles: boolean): void };
  /** Niveaux des groupes de lignes et de colonnes (0 : pas de groupe). */
  niveaux: { lignes: number; colonnes: number };
  surNiveau(niveau: number, sens: "lignes" | "colonnes"): void;
  /** Tri, filtre de colonne ou de lignes posé : « Effacer » les retire. */
  vueTriee: boolean;
  effacerVue(): void;
}

function Niveaux({ nombre, titre, surNiveau }: { nombre: number; titre: string; surNiveau(niveau: number): void }) {
  return (
    <div className="gr-groupe" role="group" aria-label={`Niveaux du plan des ${titre}`}>
      <span className="gr-groupe-titre">{`Plan des ${titre}`}</span>
      {Array.from({ length: nombre + 1 }, (_, k) => <Infobulle key={k} contenu={k === 0 ? "Synthèse seule" : k === nombre ? "Tout le détail" : `Niveau ${k + 1}`}><button type="button" className="gr-niveau" onClick={() => surNiveau(k + 1)}>{k + 1}</button></Infobulle>)}
    </div>
  );
}

/** Nombre d'une catégorie de couleur : cellules pour une lecture, lignes pour ajoutées et supprimées. */
const compteDe = (c: CategorieCouleur, comptes: ProprietesAffichage["comptes"]): number => (c === "ajoutee" ? comptes.lignes.ajoutees : c === "supprimee" ? comptes.lignes.supprimees : comptes.lectures[c]);

/** Lignes justifiées d'une catégorie (ajoutées, supprimées) : coche et nombre, rien sinon. */
function NombreJustifiees({ nombre }: { nombre: number | null }) {
  if (!nombre) return null;
  return <span className="gr-justifiees chiffres" data-essai="justifiees" title={`${nombre} justifiée${nombre > 1 ? "s" : ""}`}><Icone nom="coche" taille={12} />{formaterNombre(nombre)}</span>;
}

/** Contenu de la carte « Affichage » : filtres de lignes, couleurs des écarts et légende-filtre, vue fidèle, repères, annotations, niveaux du plan, effacement des tris et filtres. */
export function CarteAffichage(p: ProprietesAffichage) {
  const { affichage, modifier } = p;
  return (
    <div className="gr-affichage">
      <section className="gr-affichage-section" aria-label="Filtres de lignes">
        <h4>Lignes</h4>
        <div className="gr-filtres-choix" role="group" aria-label="Lignes montrées">
          {FILTRES.map((f) => <button key={f} type="button" className="gr-filtre" aria-pressed={p.filtres.includes(f)} data-filtre={f} disabled={!p.comptes.lignes[f] && !p.filtres.includes(f)} onClick={() => p.basculerFiltre(f)}><span>{LIBELLES_FILTRES[f]}</span><NombreJustifiees nombre={f === "ajoutees" || f === "supprimees" ? p.justifiees[f] : null} /><span className="chiffres">{formaterNombre(p.comptes.lignes[f])}</span></button>)}
        </div>
      </section>
      <section className="gr-affichage-section" aria-label="Couleurs des écarts">
        <Bascule libelle="Couleurs des écarts" active={p.couleurs} onChange={(couleursEcarts) => modifier({ couleursEcarts })} />
        <ul className="gr-legende-filtre" data-essai="legende-filtre">
          {COULEURS.map((c) => (
            <li key={c} data-categorie={c}>
              <button type="button" className="gr-legende-couleur" role="checkbox" aria-checked={p.couleurs && !p.couleursMasquees.has(c)} disabled={!p.couleurs} onClick={() => p.basculerCouleur(c)}><span className={`gr-pastille-couleur ${c}`} />{LIBELLES_COULEURS[c]}</button>
              <NombreJustifiees nombre={c === "ajoutee" ? p.justifiees.ajoutees : c === "supprimee" ? p.justifiees.supprimees : null} />
              <Infobulle contenu={`Montrer seulement les lignes « ${LIBELLES_COULEURS[c].toLowerCase()} »`}><button type="button" className="gr-legende-compte chiffres" aria-pressed={c === "ajoutee" ? p.filtres.includes("ajoutees") : c === "supprimee" ? p.filtres.includes("supprimees") : p.filtreLecture === c} disabled={!compteDe(c, p.comptes)} onClick={() => p.filtrerCategorie(c)}>{formaterNombre(compteDe(c, p.comptes))}</button></Infobulle>
            </li>
          ))}
        </ul>
      </section>
      <div className="gr-affichage-bascules">
        <Bascule libelle="Vue fidèle à Excel" active={affichage.fidele} onChange={(fidele) => modifier({ fidele })} />
        <Bascule libelle="Repères d'Excel" active={p.reperes} onChange={p.surReperes} />
        <Bascule libelle={`Annotations${p.annotations.nombre ? ` (${p.annotations.nombre})` : ""}`} active={p.annotations.visibles} onChange={p.annotations.afficher} />
      </div>
      {(p.niveaux.lignes > 0 || p.niveaux.colonnes > 0) && (
        <div className="gr-affichage-plan">
          {p.niveaux.lignes > 0 && <Niveaux nombre={p.niveaux.lignes} titre="lignes" surNiveau={(n) => p.surNiveau(n, "lignes")} />}
          {p.niveaux.colonnes > 0 && <Niveaux nombre={p.niveaux.colonnes} titre="colonnes" surNiveau={(n) => p.surNiveau(n, "colonnes")} />}
          <Bouton taille="petit" variante="discret" aria-pressed={affichage.groupes === null} onClick={() => modifier({ groupes: null })}>Groupes du classeur</Bouton>
        </div>
      )}
      <div className="gr-affichage-pied">
        <Bouton taille="petit" variante="discret" icone="filtre" disabled={!p.vueTriee} onClick={p.effacerVue}>Effacer tri et filtres</Bouton>
      </div>
    </div>
  );
}

/** Bouton « Segment » et sa carte : colonnes à cocher (type affiché), nombre de segments sur le bouton ; bandeau replié, l'ouvrir le déplie. */
export function CarteSegments({ colonnes, reglages, segments, replies, modifier }: { colonnes: ColonneLue[]; reglages: Record<string, ReglageColonne>; segments: SegmentColonne[]; replies: boolean; modifier(patch: Partial<Affichage>): void }) {
  return (
    <Carte libelle="Segments" essai="carte-segments" classe="gr-carte-outil" onOuverte={(ouverte) => { if (ouverte && replies) modifier({ segmentsReplies: false }); }} declencheur={<Bouton taille="petit" variante={segments.length ? "secondaire" : "discret"} icone="tableauDeBord" data-essai="outil-segment">{segments.length ? `Segment · ${segments.length}` : "Segment"}</Bouton>}>
      <div className="gr-segments-choix" role="group" aria-label="Colonnes à segmenter">
        <h4>Colonnes à segmenter</h4>
        {colonnes.map((c) => (
          <label key={c.nom} className="gr-segment-colonne" data-colonne={c.nom}>
            <input type="checkbox" checked={segments.some((s) => s.colonne === c.nom)} onChange={() => modifier({ segments: basculerSegment(segments, c.nom), segmentsReplies: false })} />
            <span className="gr-segment-nom">{c.nom}</span>
            {reglages[c.nom] && <span className="gr-segment-type">{LIBELLES_TYPE[reglages[c.nom].type]}</span>}
          </label>
        ))}
      </div>
    </Carte>
  );
}

/** Filtre d'une colonne en quelques mots : règle, texte retenu seul, ou nombre de valeurs. */
const resumeFiltre = (textes: string[] | undefined, regle: RegleFiltre | undefined, taux: boolean): string => (regle ? libelleRegle(regle, taux) : textes?.length === 1 ? textes[0] || "(Vides)" : `${textes?.length ?? 0} valeurs`);

export interface ProprietesBarreFiltres {
  filtres: readonly FiltreLignes[];
  filtreLecture: Lecture | null;
  /** Filtres de colonne : textes retenus et règles, par colonne. */
  colonnes: { filtres: Record<string, string[]>; regles: Record<string, RegleFiltre> };
  /** Colonnes réglées en taux : leur règle s'écrit en %. */
  taux: ReadonlySet<string>;
  retirer(filtre: FiltreLignes): void;
  retirerLecture(): void;
  retirerColonne(colonne: string): void;
  /** « Tout effacer » : filtres de lignes, textes retenus et règles. */
  effacer(): void;
}

/** Pastilles des filtres actifs, au-dessus du tableau (« Fin prévue : Ce mois ») : chacune se retire d'un clic ; « Tout effacer » les retire toutes. */
export function BarreFiltres({ filtres, filtreLecture, colonnes, taux, retirer, retirerLecture, retirerColonne, effacer }: ProprietesBarreFiltres) {
  const parColonne = [...new Set([...Object.keys(colonnes.filtres), ...Object.keys(colonnes.regles)])];
  const actifs = filtres.length > 0 || filtreLecture !== null || parColonne.length > 0;
  return (
    <AnimatePresence initial={false}>
      {actifs && (
        <motion.div key="filtres" className="gr-filtres" data-essai="filtres-lignes" role="toolbar" aria-label="Filtres actifs" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionSouple}>
          <Icone nom="filtre" taille={14} />
          {filtres.map((f) => <button key={f} type="button" className="gr-filtre-actif" data-filtre={f} onClick={() => retirer(f)} aria-label={`Retirer le filtre « ${LIBELLES_FILTRES[f]} »`}>{LIBELLES_FILTRES[f]}<Icone nom="fermer" taille={12} /></button>)}
          {filtreLecture && <button type="button" className="gr-filtre-actif" data-filtre={filtreLecture} onClick={retirerLecture} aria-label={`Retirer le filtre « ${LIBELLES_COULEURS[filtreLecture]} »`}>{LIBELLES_COULEURS[filtreLecture]}<Icone nom="fermer" taille={12} /></button>}
          {parColonne.map((c) => <button key={c} type="button" className="gr-filtre-actif" data-colonne={c} onClick={() => retirerColonne(c)} aria-label={`Retirer le filtre de « ${c} »`}><span><b>{c}</b>{` : ${resumeFiltre(colonnes.filtres[c], colonnes.regles[c], taux.has(c))}`}</span><Icone nom="fermer" taille={12} /></button>)}
          <button type="button" className="gr-lien" data-essai="tout-effacer" onClick={effacer}>Tout effacer</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Pied de la grille : statistiques d'une sélection de plusieurs cellules, lignes affichées quand un filtre ou « écarts seulement » les réduit (`reduite` ; un groupe replié ne compte pas), écarts de rendu, zoom. */
export function Pied({ etat, toutes, reduite, zoom, surZoom, alignement }: { etat: EtatTableau; toutes: number; reduite: boolean; zoom: number; surZoom(zoom: number): void; alignement?: { choisi: "gauche" | "centre" | "droite" | undefined; poser(aligne: "gauche" | "centre" | "droite" | null): void } }) {
  const rang = ZOOMS.indexOf(zoom);
  const zoomer = (pas: 1 | -1) => surZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (rang < 0 ? ZOOMS.indexOf(1) : rang) + pas))]);
  return (
    <div className="gr-pied" role="status" data-essai="pied-grille">
      <AnimatePresence initial={false}>
        {etat.stats && <motion.span key="stats" className="gr-pied-stats" data-essai="stats-selection" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Statistiques stats={etat.stats} /></motion.span>}
        {reduite && <motion.span key="lignes" className="gr-pied-lignes chiffres" data-essai="lignes-reduites" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{`${formaterNombre(etat.affichees)} lignes sur ${formaterNombre(toutes)}`}</motion.span>}
      </AnimatePresence>
      {etat.avertissements.length > 0 && (
        <Bulle libelle="Écarts de rendu avec Excel" placement="top-end" contenu={<ul className="te-avertissements">{etat.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>}>
          <button type="button" className="gr-pied-avertissement" aria-label={`${etat.avertissements.length} écarts de rendu avec Excel`}><Icone nom="avertissement" taille={14} /><span className="chiffres">{etat.avertissements.length}</span></button>
        </Bulle>
      )}
      {etat.colonneChoisie && alignement && (
        <div className="gr-groupe" role="group" aria-label={`Alignement de « ${etat.colonneChoisie} »`} data-essai="alignement-colonne">
          <BoutonIcone icone="chevronGauche" taille="petit" libelle="Aligner à gauche" placementInfobulle="top" actif={alignement.choisi === "gauche"} onClick={() => alignement.poser(alignement.choisi === "gauche" ? null : "gauche")} />
          <BoutonIcone icone="colonnes" taille="petit" libelle="Centrer" placementInfobulle="top" actif={alignement.choisi === "centre"} onClick={() => alignement.poser(alignement.choisi === "centre" ? null : "centre")} />
          <BoutonIcone icone="chevronDroite" taille="petit" libelle="Aligner à droite" placementInfobulle="top" actif={alignement.choisi === "droite"} onClick={() => alignement.poser(alignement.choisi === "droite" ? null : "droite")} />
        </div>
      )}
      <div className="gr-groupe" role="group" aria-label="Zoom">
        <BoutonIcone icone="zoomMoins" taille="petit" libelle="Réduire le zoom" placementInfobulle="top" disabled={rang === 0} onClick={() => zoomer(-1)} />
        <Infobulle contenu="Revenir à 100 %"><Bouton taille="petit" variante="discret" onClick={() => surZoom(1)} data-essai="zoom">{`${formaterNombre(zoom * 100)} %`}</Bouton></Infobulle>
        <BoutonIcone icone="zoomPlus" taille="petit" libelle="Agrandir le zoom" placementInfobulle="top-end" disabled={rang === ZOOMS.length - 1} onClick={() => zoomer(1)} />
      </div>
    </div>
  );
}

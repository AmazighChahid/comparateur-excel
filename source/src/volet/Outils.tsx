// Filtres du volet : contenu de la carte « Filtrer » (statut, lecture, colonne, cause, regroupement, tri, seuil de matérialité) et filtres actifs en pastilles retirables, avec le compte des éléments affichés.
import { AnimatePresence, motion } from "motion/react";
import { STATUTS, SUIVI, type Avancement, type ComparaisonChargee } from "../etat";
import { LIBELLES_CAUSE } from "../revue";
import type { Lecture, Statut } from "../types";
import { apparition, Bouton, echelleAppui, Icone, MarqueTon, Menu, Segmente, transitionFerme, type ElementMenu } from "../ui";
import { FILTRES_VIDES, type CauseFiltre, type Comptes, type Element, type Filtres, type Groupement, type Tri } from "./modele";
import { CAUSES, repereDe } from "./reperes";
import { Seuil } from "./Seuil";

const LECTURES: [Lecture, string][] = [["defavorable", "Défavorables"], ["favorable", "Favorables"], ["neutre", "Neutres"]];
const CAUSES_FILTRE: CauseFiltre[] = ["aucune", ...CAUSES];
const libelleCause = (c: CauseFiltre) => (c === "aucune" ? "Sans cause" : LIBELLES_CAUSE[c]);
const COMPTE_STATUT: Record<Statut, keyof Avancement> = { aJustifier: "aJustifier", justifie: "justifies" };

/** Ajoute la valeur à la liste, ou l'en retire. */
const basculer = <T,>(liste: T[], valeur: T): T[] => (liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur]);

interface ProprietesFiltrer { chargee: ComparaisonChargee; elements: Element[]; mesure: Avancement; comptes: Comptes; filtres: Filtres; onFiltres: (f: Filtres) => void; groupement: Groupement; onGroupement: (g: Groupement) => void; tri: Tri; onTri: (t: Tri) => void }

/** Contenu de la carte « Filtrer ». Comptes des statuts : `avancement` (même périmètre que la jauge) ; les autres, avec les autres filtres posés. */
export function Filtrer({ chargee, elements, mesure, comptes, filtres, onFiltres, groupement, onGroupement, tri, onTri }: ProprietesFiltrer) {
  const colonnes = chargee.principale.colonnes.map((c) => c.nom).filter((nom) => elements.some((e) => e.colonne === nom && e.sorte === "ecart"));
  const menuColonnes: ElementMenu[] = colonnes.map((nom) => ({ libelle: `${nom} (${comptes.colonne[nom] ?? 0})`, coche: filtres.colonnes.includes(nom), action: () => onFiltres({ ...filtres, colonnes: basculer(filtres.colonnes, nom) }) }));
  const menuCauses: ElementMenu[] = CAUSES_FILTRE.map((c) => ({ libelle: `${libelleCause(c)} (${comptes.cause[c] ?? 0})`, coche: filtres.causes.includes(c), action: () => onFiltres({ ...filtres, causes: basculer(filtres.causes, c) }) }));
  const resume = (choix: string[], tous: string) => (choix.length === 0 ? tous : choix.length === 1 ? choix[0] : `${choix.length} choisies`);
  return (
    <div className="vl-filtrer">
      <section aria-label="Statut">
        <h3>Statut</h3>
        <div className="vl-puces">
          {STATUTS.map(({ statut: s, libelle, icone, ton }) => {
            const actif = filtres.statuts.includes(s);
            return (
              <motion.button key={s} type="button" className={`vl-puce ${ton}${actif ? " actif" : ""}`} aria-pressed={actif} whileTap={{ scale: echelleAppui }} transition={transitionFerme} onClick={() => onFiltres({ ...filtres, statuts: basculer(filtres.statuts, s) })} data-essai={`puce-${s}`}>
                <Icone nom={icone} taille={14} />{libelle}<em className="chiffres">{mesure[COMPTE_STATUT[s]]}</em>
              </motion.button>
            );
          })}
          <motion.button type="button" className={`vl-puce ${SUIVI.ton}${filtres.suivis ? " actif" : ""}`} aria-pressed={filtres.suivis} whileTap={{ scale: echelleAppui }} transition={transitionFerme} onClick={() => onFiltres({ ...filtres, suivis: !filtres.suivis })} data-essai="puce-aSuivre">
            <Icone nom={SUIVI.icone} taille={14} />{SUIVI.libelle}<em className="chiffres">{mesure.aSuivre}</em>
          </motion.button>
        </div>
      </section>
      <section aria-label="Lecture">
        <h3>Lecture</h3>
        <div className="vl-puces">
          {LECTURES.map(([l, libelle]) => {
            const actif = filtres.lectures.includes(l);
            return (
              <motion.button key={l} type="button" className={`vl-puce ${l}${actif ? " actif" : ""}`} aria-pressed={actif} whileTap={{ scale: echelleAppui }} transition={transitionFerme} onClick={() => onFiltres({ ...filtres, lectures: basculer(filtres.lectures, l) })} data-essai={`lecture-${l}`}>
                <MarqueTon ton={l} />{libelle}<em className="chiffres">{comptes.lecture[l] ?? 0}</em>
              </motion.button>
            );
          })}
        </div>
      </section>
      <section className="vl-filtrer-choix" aria-label="Colonne et cause">
        <Menu elements={menuColonnes}><Bouton taille="petit" icone="colonnes" iconeFin="chevronBas" data-essai="menu-colonne">{resume(filtres.colonnes, "Toutes les colonnes")}</Bouton></Menu>
        <Menu elements={menuCauses}><Bouton taille="petit" icone="info" iconeFin="chevronBas" data-essai="menu-cause">{resume(filtres.causes.map(libelleCause), "Toutes les causes")}</Bouton></Menu>
      </section>
      <section aria-label="Regroupement et tri">
        <h3>Grouper et trier</h3>
        <Segmente<Groupement> libelle="Grouper" taille="petit" valeur={groupement} options={[{ valeur: "aucun", libelle: "Sans groupe" }, { valeur: "colonne", libelle: "Colonne" }, { valeur: "ligne", libelle: "Ligne" }, { valeur: "statut", libelle: "Statut" }]} onChange={onGroupement} />
        <Segmente<Tri> libelle="Trier" taille="petit" valeur={tri} options={[{ valeur: "tableau", libelle: "Ordre du tableau" }, { valeur: "absolu", libelle: "Plus grand écart" }, { valeur: "relatif", libelle: "Plus grand %" }]} onChange={onTri} />
      </section>
      <section aria-label="Seuil de matérialité">
        <h3>Seuil de matérialité</h3>
        <Seuil chargee={chargee} elements={elements} comptes={comptes} filtres={filtres} onFiltres={onFiltres} />
      </section>
    </div>
  );
}

interface ProprietesActifs { elements: Element[]; comptes: Comptes; filtres: Filtres; onFiltres: (f: Filtres) => void; affiches: number }

/** Filtres posés en pastilles retirables, « Tout effacer » et le compte des éléments affichés ; le compte seul reste pour les lecteurs d'écran quand rien n'est filtré. */
export function Actifs({ elements, comptes, filtres, onFiltres, affiches }: ProprietesActifs) {
  const pastilles: { cle: string; libelle: string; retirer: () => void }[] = [
    ...filtres.statuts.map((s) => ({ cle: `s${s}`, libelle: repereDe(s).libelle, retirer: () => onFiltres({ ...filtres, statuts: basculer(filtres.statuts, s) }) })),
    ...(filtres.suivis ? [{ cle: "suivi", libelle: SUIVI.libelle, retirer: () => onFiltres({ ...filtres, suivis: false }) }] : []),
    ...filtres.lectures.map((l) => ({ cle: `l${l}`, libelle: LECTURES.find(([x]) => x === l)?.[1] ?? l, retirer: () => onFiltres({ ...filtres, lectures: basculer(filtres.lectures, l) }) })),
    ...filtres.colonnes.map((c) => ({ cle: `c${c}`, libelle: c, retirer: () => onFiltres({ ...filtres, colonnes: basculer(filtres.colonnes, c) }) })),
    ...filtres.causes.map((c) => ({ cle: `k${c}`, libelle: libelleCause(c), retirer: () => onFiltres({ ...filtres, causes: basculer(filtres.causes, c) }) })),
    ...(filtres.significatifs ? [{ cle: "sig", libelle: "Significatifs", retirer: () => onFiltres({ ...filtres, significatifs: false }) }] : []),
    ...(filtres.sousPrecision ? [{ cle: "pre", libelle: "Sous la précision montrés", retirer: () => onFiltres({ ...filtres, sousPrecision: false }) }] : []),
    ...(filtres.texte.trim() ? [{ cle: "t", libelle: `« ${filtres.texte.trim()} »`, retirer: () => onFiltres({ ...filtres, texte: "" }) }] : []),
  ];
  const masques = filtres.sousPrecision ? 0 : comptes.sousPrecision;
  return (
    <div className={`vl-actifs${pastilles.length ? "" : " vide"}`} aria-live="polite">
      <span className={pastilles.length ? "vl-affiches" : "lecteur"} data-essai="affiches" data-masques={masques}><b className="chiffres">{affiches}</b> sur {elements.length - masques}</span>
      <AnimatePresence initial={false} mode="popLayout">
        {pastilles.map((p) => (
          <motion.button key={p.cle} type="button" layout className="vl-pastille" variants={apparition} initial="cache" animate="visible" exit="sortie" onClick={p.retirer} aria-label={`Retirer le filtre ${p.libelle}`}>
            {p.libelle}<Icone nom="fermer" taille={12} />
          </motion.button>
        ))}
        {pastilles.length > 1 && <motion.button key="tout" type="button" layout className="vl-effacer" variants={apparition} initial="cache" animate="visible" exit="sortie" onClick={() => onFiltres({ ...FILTRES_VIDES, sousPrecision: filtres.sousPrecision })} data-essai="effacer-filtres">Tout effacer</motion.button>}
      </AnimatePresence>
    </div>
  );
}

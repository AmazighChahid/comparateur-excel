// Fournisseur de la session : état unique, pile d'annulation bornée à 100, brouillon différé de 800 ms, résultats dérivés, titre de la fenêtre.
import { createContext, startTransition, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { garderBrouillonDate } from "./brouillons";
import type { Commentaire, Resultats, Revue } from "../types";
import { transitionDeVue, useDire, usePreference } from "../ui";
import { comparaisonsChargees, resultatsDe, stabiliser, tableauxDeRevue } from "./calcul";
import type { Actions, ComparaisonChargee, SaisieCommentaire, Session } from "./contrat";
import { etatDeDepart, recaler, type Interne } from "./interne";
import { bascule, poserCommentaires, retraitCommentaire } from "./operations";
import { momentDeSignature } from "./regles";
import { creerParcours, type FonctionsParcours } from "./parcours";

const PILE = 100;
const DELAI_BROUILLON = 800;

/** Signature des commentaires : nom saisi à la demande (commentaires de la session sans auteur signés de ce nom), ou demande écartée pour la session. */
export interface Signature { signer(nom: string): void; signerPlusTard(): void }

/** Ce que les écrans du parcours lisent en plus du contrat. */
export type Parcours = FonctionsParcours & Signature & Pick<Interne, "chargement" | "question" | "incident" | "montage" | "precedent" | "refus" | "auteurDemande" | "ajoutes" | "base" | "recents" | "aActualiser" | "actualisation">;

const ContexteSession = createContext<Session | null>(null);
const ContexteChargees = createContext<ComparaisonChargee[]>([]);
const ContexteResultats = createContext<Resultats>({});
const ContexteActions = createContext<Actions | null>(null);
const ContexteParcours = createContext<Parcours | null>(null);
/** Version comparée demandée, posée tout de suite : le sélecteur de la barre la montre avant que le reste de l'écran ne suive. */
const ContexteVersion = createContext<string | null>(null);

const exiger = <T,>(valeur: T | null, crochet: string): T => {
  if (valeur === null) throw new Error(`${crochet} est appelé hors de <FournisseurSession>.`);
  return valeur;
};

export function FournisseurSession({ children }: { children: ReactNode }) {
  const dire = useDire();
  const [auteur, setAuteur] = usePreference("auteur", "");
  const [etat, setEtat] = useState<Interne>(etatDeDepart);
  const [versionDemandee, setVersionDemandee] = useState<string | null>(null);
  // Les traitements asynchrones lisent l'état le plus récent : la référence est mise à jour avant React.
  const courant = useRef(etat);
  const auteurCourant = useRef(auteur);
  auteurCourant.current = auteur;
  const poserAuteur = useRef(setAuteur);
  poserAuteur.current = setAuteur;
  const minuterie = useRef<number | undefined>(undefined);

  const outils = useMemo(() => {
    const lire = () => courant.current;
    const poser = (maj: (e: Interne) => Interne) => {
      courant.current = maj(courant.current);
      setEtat(courant.current);
    };
    const garder = () => {
      const revue = courant.current.revue;
      if (revue && !courant.current.lectureSeule) garderBrouillonDate(revue).catch((raison: unknown) => dire(`Brouillon non gardé dans le navigateur\u00a0: ${raison instanceof Error ? raison.message : String(raison)}`, { ton: "erreur" }));
    };
    const brouillon = (quand: "differe" | "maintenant" | "annuler") => {
      window.clearTimeout(minuterie.current);
      minuterie.current = undefined;
      if (quand === "maintenant") garder();
      if (quand === "differe") minuterie.current = window.setTimeout(() => { minuterie.current = undefined; garder(); }, DELAI_BROUILLON);
    };
    /** Remplace la revue par une autre version de l'historique (annuler, rétablir) ou par une modification. */
    const remplacer = (revue: Revue, pile: Pick<Interne, "passe" | "futur">) => {
      // Un refus reste affiché tant qu'aucune écriture n'a réussi.
      poser((e) => recaler({ ...e, ...pile, revue, enregistrement: e.enregistrement === "enCours" || e.enregistrement === "refuse" ? e.enregistrement : "brouillon" }));
      brouillon("differe");
    };
    const modifierRevue = (maj: (revue: Revue) => Revue) => {
      const { revue, lectureSeule, passe } = courant.current;
      if (!revue) return;
      if (lectureSeule) {
        dire("Page figée\u00a0: la revue se lit, elle ne se modifie pas.", { ton: "info" });
        return;
      }
      const apres = maj(revue);
      if (apres !== revue) remplacer(apres, { passe: [...passe, revue].slice(-PILE), futur: [] });
    };
    // Sans auteur connu, le nom est demandé une fois par session ; les commentaires posés sans nom sont signés dès qu'il est saisi.
    let auteurDejaDemande = false;
    let signatureAttendue = false;
    const sansNom = new Set<string>();
    const commenterEnLot = (saisies: SaisieCommentaire[]) => {
      const avant = courant.current.revue;
      modifierRevue((r) => poserCommentaires(r, saisies, auteurCourant.current, new Date().toISOString()));
      const apres = courant.current.revue;
      if (auteurCourant.current.trim() || !apres || apres === avant) return;
      const anciens = new Set<Commentaire>(avant?.commentaires);
      apres.commentaires.filter((c) => !c.auteur && !anciens.has(c)).forEach((c) => sansNom.add(c.id));
      const moment = momentDeSignature(auteurCourant.current, auteurDejaDemande, courant.current.presentation);
      if (moment === "jamais") return;
      auteurDejaDemande = true;
      // En présentation, le commentaire reste sans signature : la question attend la sortie de la présentation.
      if (moment === "sortiePresentation") signatureAttendue = true;
      else poser((e) => ({ ...e, auteurDemande: true }));
    };
    const signature: Signature = {
      signer: (nom) => {
        auteurCourant.current = nom;
        poserAuteur.current(nom);
        const signe = (r: Revue): Revue => ({ ...r, commentaires: r.commentaires.map((c) => (sansNom.has(c.id) && !c.auteur ? { ...c, auteur: nom } : c)) });
        // Signature posée sur toute la pile : Ctrl+Z ne rend pas un commentaire anonyme.
        poser((e) => ({ ...e, auteurDemande: false, revue: e.revue && signe(e.revue), passe: e.passe.map(signe), futur: e.futur.map(signe) }));
        sansNom.clear();
        if (!courant.current.lectureSeule) brouillon("differe");
      },
      signerPlusTard: () => poser((e) => ({ ...e, auteurDemande: false })),
    };
    const parcours = creerParcours({ lire, poser, dire, modifierRevue, brouillon });
    const actions: Actions = {
      modifierRevue,
      modifierComparaison: (id, maj) => modifierRevue((r) => ({ ...r, comparaisons: r.comparaisons.map((c) => (c.id === id ? maj(c) : c)) })),
      commenter: (saisie) => commenterEnLot([saisie]),
      commenterEnLot,
      accepter: (ancre) => {
        const revue = courant.current.revue;
        if (revue) commenterEnLot([bascule(revue, ancre, "accepte")]);
      },
      marquerSuivi: (ancre) => {
        const revue = courant.current.revue;
        if (revue) commenterEnLot([bascule(revue, ancre, "suivi")]);
      },
      retirerCommentaire: (id) => {
        const revue = courant.current.revue;
        if (!revue) return;
        const { revue: sans, remise } = retraitCommentaire(revue, id);
        modifierRevue(() => sans);
        dire("Commentaire supprimé.", { action: { libelle: "Annuler", executer: () => modifierRevue(remise) } });
      },
      afficher: (comparaison, version) => poser((e) => recaler({ ...e, comparaison, version: version ?? e.version, cible: null })),
      // Changement de version prioritaire : la demande est posée en urgence (sélecteur de la barre), la session suit en transition non urgente (grille, volet, jauge, bulle).
      choisirVersion: (version) => {
        if (courant.current.version === version) return;
        courant.current = { ...courant.current, version };
        setVersionDemandee(version);
        startTransition(() => setEtat(courant.current));
      },
      // Tableau ↔ Synthèse : les deux vues se croisent par une transition de vue (barre, rail et pied dans le même mouvement) ; un geste pendant la bascule l'abrège et agit.
      choisirVue: (vue) => {
        if (courant.current.vue !== vue) void transitionDeVue(() => poser((e) => ({ ...e, vue })), vue === "synthese" ? "avant" : "arriere");
      },
      viser: (cible) => {
        const viser = () => poser((e) => ({ ...e, cible, vue: cible ? "tableau" : e.vue }));
        if (cible && courant.current.vue !== "tableau") void transitionDeVue(viser, "arriere");
        else viser();
      },
      presenter: (actif) => {
        const demander = !actif && signatureAttendue && !auteurCourant.current.trim();
        if (!actif) signatureAttendue = false;
        poser((e) => ({ ...e, presentation: actif, auteurDemande: demander || e.auteurDemande }));
      },
      ouvrirPalette: (ouverte) => poser((e) => ({ ...e, palette: ouverte })),
      annuler: () => {
        const { revue, passe, futur } = courant.current;
        const precedente = passe.at(-1);
        if (revue && precedente) remplacer(precedente, { passe: passe.slice(0, -1), futur: [revue, ...futur] });
      },
      retablir: () => {
        const { revue, passe, futur } = courant.current;
        const suivante = futur[0];
        if (revue && suivante) remplacer(suivante, { passe: [...passe, revue], futur: futur.slice(1) });
      },
      fermerRevue: () => {
        if (minuterie.current !== undefined) brouillon("maintenant");
        void parcours.quitterRevue();
      },
      enregistrer: () => parcours.enregistrer(),
      instantane: () => {
        const { revue, tableaux } = courant.current;
        if (!revue) throw new Error("Instantané demandé sans revue ouverte.");
        return { revue, tableaux: tableauxDeRevue(revue, tableaux) };
      },
    };
    return { actions, parcours: { ...parcours, ...signature } };
  }, [dire]);

  // Fermeture de la page avec un brouillon qui attend : avertissement du navigateur ; à la sortie, le brouillon différé est gardé sur-le-champ.
  useEffect(() => {
    if (etat.enregistrement !== "brouillon" && etat.enregistrement !== "refuse") return;
    const prevenir = (evenement: BeforeUnloadEvent) => evenement.preventDefault();
    const sortir = () => { if (minuterie.current !== undefined) outils.parcours.garderBrouillon(); };
    window.addEventListener("beforeunload", prevenir);
    window.addEventListener("pagehide", sortir);
    return () => {
      window.removeEventListener("beforeunload", prevenir);
      window.removeEventListener("pagehide", sortir);
    };
  }, [etat.enregistrement, outils]);

  // La session a rejoint (ou remplacé) la version demandée : la demande s'efface.
  useEffect(() => setVersionDemandee(null), [etat.version]);

  // Titre de la fenêtre : nom de la revue, précédé d'un point quand un brouillon attend.
  useEffect(() => {
    const attente = etat.enregistrement === "brouillon" || etat.enregistrement === "refuse";
    document.title = etat.revue && etat.ecran === "revue" ? `${attente ? "• " : ""}${etat.revue.titre} — Comparateur Excel` : "Comparateur Excel";
  }, [etat.revue, etat.ecran, etat.enregistrement]);

  const session = useMemo<Session>(() => ({ dossier: etat.dossier, entrees: etat.entrees, revue: etat.revue, ecran: etat.ecran, vue: etat.vue, presentation: etat.presentation, comparaison: etat.comparaison, version: etat.version, cible: etat.cible, enregistrement: etat.enregistrement, lectureSeule: etat.lectureSeule, auteur, peutAnnuler: etat.passe.length > 0, peutRetablir: etat.futur.length > 0, palette: etat.palette }), [etat, auteur]);
  // Même liste tant que chaque comparaison chargée est la même : un commentaire ne fait rien recalculer aux écrans.
  const precedentes = useRef<ComparaisonChargee[]>([]);
  const chargees = useMemo(() => (precedentes.current = stabiliser(comparaisonsChargees(etat.revue, etat.tableaux), precedentes.current)), [etat.revue, etat.tableaux]);
  const resultats = useMemo(() => resultatsDe(chargees), [chargees]);
  const parcours = useMemo<Parcours>(() => ({ ...outils.parcours, chargement: etat.chargement, question: etat.question, incident: etat.incident, montage: etat.montage, precedent: etat.precedent, refus: etat.refus, auteurDemande: etat.auteurDemande, ajoutes: etat.ajoutes, base: etat.base, recents: etat.recents, aActualiser: etat.aActualiser, actualisation: etat.actualisation }), [outils, etat.chargement, etat.question, etat.incident, etat.montage, etat.precedent, etat.refus, etat.auteurDemande, etat.ajoutes, etat.base, etat.recents, etat.aActualiser, etat.actualisation]);

  return (
    <ContexteActions.Provider value={outils.actions}>
      <ContexteSession.Provider value={session}>
        <ContexteChargees.Provider value={chargees}>
          <ContexteResultats.Provider value={resultats}>
            <ContexteParcours.Provider value={parcours}>
              <ContexteVersion.Provider value={versionDemandee ?? etat.version}>{children}</ContexteVersion.Provider>
            </ContexteParcours.Provider>
          </ContexteResultats.Provider>
        </ContexteChargees.Provider>
      </ContexteSession.Provider>
    </ContexteActions.Provider>
  );
}

export function useSession(): Session {
  return exiger(useContext(ContexteSession), "useSession");
}

export function useActions(): Actions {
  return exiger(useContext(ContexteActions), "useActions");
}

/** Toutes les comparaisons chargées de la revue : synthèse, exports. */
export function useComparaisons(): ComparaisonChargee[] {
  return useContext(ContexteChargees);
}

export function useResultats(): Resultats {
  return useContext(ContexteResultats);
}

export function useParcours(): Parcours {
  return exiger(useContext(ContexteParcours), "useParcours");
}

/** Version comparée à montrer dans le sélecteur : la demande en cours, sinon celle de la session. */
export function useVersionAffichee(): string | null {
  return useContext(ContexteVersion);
}

export function useComparaison(): ComparaisonChargee | null {
  const { comparaison } = useSession();
  return useComparaisons().find((c) => c.comparaison.id === comparaison) ?? null;
}

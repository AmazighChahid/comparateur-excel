// Montage d'une comparaison sur un seul écran : barre du pivot, référence puis version comparée l'une sous l'autre (classeur, libellé, tableaux en puces, premières lignes) ; à droite le bilan et les écarts de colonnes. Sert aux quatre demandes : nouvelle revue, tableau ajouté, version ajoutée, version suivante.
import { useEffect, useMemo, useRef, useState } from "react";
import { candidatsPivot, comparer, proposerCorrespondance, proposerReglages } from "../comparaison";
import { brouillonAProposer, brouillonDe, libelleDe, nouvelId, revueDuClasseur, useParcours, useSession, type BrouillonDate, type DemandeMontage } from "../etat";
import { lireTableau } from "../lecture";
import type { ClasseurOuvert, Correspondance, Revue, TableauLu } from "../types";
import { Bouton, Erreur, Icone, Pastille, useRaccourci } from "../ui";
import { BarreAide } from "../aide";
import { dateLisible, Marque, tableauxDeDonnees, tailleLisible, texteErreur } from "./communs";
import { Bilan, pourcent, tauxDe, type Calcul } from "./montage/Bilan";
import { aTraiter, associer, Colonnes } from "./montage/Colonnes";
import { BarrePivot, Cote, Extrait } from "./montage/Cotes";
import { clePaire, construire, pivotValable, principalDe, revueSuivante, versionsDuPlan, type ComparaisonPlan, type Lien, type VersionNeuve } from "./montage/plan";
import { Regle } from "./montage/Regle";

const TITRES: Record<DemandeMontage["mode"], string> = { nouvelle: "Nouvelle revue", tableau: "Ajouter un tableau", version: "Ajouter une version comparée", suivante: "Version suivante" };
const CLASSEUR = /\.(xlsx|xlsm)$/i;

export function Montage({ demande }: { demande: DemandeMontage }) {
  const { revue, entrees, auteur, dossier } = useSession();
  const parcours = useParcours();
  const classeursDossier = entrees.filter((e) => CLASSEUR.test(e.nom));
  const [principal, setPrincipal] = useState(() => principalDe(demande, revue));
  const [idNouvelle] = useState(() => nouvelId("c"));
  const besoinNeuve = demande.mode === "nouvelle" || demande.mode === "version" || (demande.mode === "tableau" && !revue?.versions.length);
  // Version comparée proposée : le classeur le plus récent qui n'est ni la référence ni une version de la revue.
  const [neuve, setNeuve] = useState<VersionNeuve | null>(() => {
    if (!besoinNeuve) return null;
    const nom = classeursDossier.find((e) => e.nom !== principal.classeur && !revue?.versions.some((v) => v.classeur === e.nom))?.nom ?? null;
    return { id: nouvelId("v"), classeur: nom, libelle: nom ? libelleDe(nom) : "", regle: null };
  });
  const [classeurs, setClasseurs] = useState<Record<string, ClasseurOuvert>>({});
  const [illisibles, setIllisibles] = useState<Record<string, string>>({});
  const [essai, setEssai] = useState(0);
  const [tableauChoisi, setTableauChoisi] = useState<string | null>(null);
  const [liens, setLiens] = useState<Record<string, Lien>>({});
  const [pivots, setPivots] = useState<Record<string, string[]>>({});
  const [vue, setVue] = useState<string | null>(null);
  const [existante, setExistante] = useState<Revue | null>(null);
  const [brouillon, setBrouillon] = useState<BrouillonDate | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [attente, setAttente] = useState<string | null>(null);
  const lus = useRef(new Map<string, TableauLu>());

  const lire = (classeur: string, nom: string): TableauLu | null => {
    const ouvert = classeurs[classeur];
    if (!ouvert || !ouvert.tableaux.some((t) => t.nom === nom)) return null;
    const cle = `${classeur}:${nom}`;
    let tableau = lus.current.get(cle);
    if (!tableau) lus.current.set(cle, (tableau = lireTableau(ouvert, nom)));
    return tableau;
  };

  const versions = useMemo(() => versionsDuPlan(demande, revue, neuve, principal), [demande, revue, neuve, principal]);
  const reprises = useMemo(() => (demande.mode === "suivante" && demande.ancienne ? revueSuivante(demande.ancienne, principal).comparaisons : []), [demande, principal]);
  // Tableaux du classeur de référence qu'on peut encore comparer : ceux que la revue (ouverte, ou portée par la référence) ne compare pas déjà.
  const ouvertRef = classeurs[principal.classeur];
  const dejaComparees = new Set((demande.mode === "nouvelle" ? existante : revue)?.comparaisons.map((c) => c.tableau) ?? []);
  const possibles = ouvertRef ? tableauxDeDonnees(ouvertRef).filter((t) => !dejaComparees.has(t.nom)) : [];
  const tableauRetenu = [tableauChoisi, possibles[0]?.nom].find((n) => n && possibles.some((t) => t.nom === n)) ?? null;
  const comparaisons = useMemo<ComparaisonPlan[]>(() => {
    if (demande.mode === "version") return (revue?.comparaisons ?? []).map((c) => ({ id: c.id, tableau: c.tableau, pivot: c.pivot, reprise: c }));
    if (demande.mode === "suivante") return reprises.filter((c) => classeurs[principal.classeur]?.tableaux.some((t) => t.nom === c.tableau)).map((c) => ({ id: c.id, tableau: c.tableau, pivot: pivots[c.id] ?? [], reprise: c }));
    return tableauRetenu ? [{ id: idNouvelle, tableau: tableauRetenu, pivot: pivots[idNouvelle] ?? [], reprise: null }] : [];
  }, [demande, revue, reprises, classeurs, principal, tableauRetenu, pivots, idNouvelle]);

  // Classeurs à lire : la référence, puis celui de chaque version dès qu'il est connu.
  const aLire = [principal.classeur, ...versions.map((v) => v.classeur)].filter((nom, i, tous) => nom && tous.indexOf(nom) === i && !classeurs[nom] && !illisibles[nom]);
  useEffect(() => {
    for (const nom of aLire) parcours.lireClasseur(nom).then((c) => setClasseurs((x) => ({ ...x, [nom]: c })), (e: unknown) => setIllisibles((x) => ({ ...x, [nom]: texteErreur(e) })));
  }, [aLire.join("|"), essai]);
  const reessayer = (nom: string) => {
    setIllisibles((x) => Object.fromEntries(Object.entries(x).filter(([n]) => n !== nom)));
    setEssai((n) => n + 1);
  };

  // Nouvelle revue : la référence porte peut-être déjà une revue (le tableau s'y ajoute) ou un brouillon non enregistré (signalé).
  useEffect(() => {
    let actif = true;
    setExistante(null);
    setBrouillon(null);
    if (demande.mode !== "nouvelle" || !ouvertRef || !dossier) return;
    void (async () => {
      try {
        const trouvee = await revueDuClasseur(principal.classeur, ouvertRef.octets, entrees, dossier.lire);
        const garde = brouillonAProposer(await brouillonDe(principal.classeur), trouvee?.revue ?? null);
        if (actif) {
          setExistante(trouvee?.revue ?? null);
          setBrouillon(garde);
        }
      } catch (e) {
        if (actif) setErreur(texteErreur(e));
      }
    })();
    return () => { actif = false; };
  }, [ouvertRef, principal.classeur]);

  // Autre tableau de référence retenu (choisi, ou imposé quand la revue que porte la référence compare déjà le premier) : sa paire et son pivot sont à refaire.
  const retenuAvant = useRef(tableauRetenu);
  useEffect(() => {
    if (retenuAvant.current === tableauRetenu) return;
    retenuAvant.current = tableauRetenu;
    oublierNouvelle();
  }, [tableauRetenu]);

  // Tableau comparé proposé pour chaque paire : celui de la revue reprise, sinon le tableau de même nom. La correspondance reprise est gardée si la nouvelle référence a les mêmes colonnes.
  useEffect(() => {
    const ajouts: Record<string, Lien> = {};
    for (const c of comparaisons) for (const v of versions) {
      const cle = clePaire(c.id, v.id);
      const ouvert = classeurs[v.classeur];
      const principale = lire(principal.classeur, c.tableau);
      if (liens[cle] || !ouvert || !principale) continue;
      const repris = demande.ancienne?.comparaisons.find((a) => a.id === c.id)?.parVersion[v.id];
      const nom = [repris?.tableau, c.tableau].find((n) => n && ouvert.tableaux.some((t) => t.nom === n));
      const memesColonnes = repris !== undefined && repris.tableau === nom && repris.correspondance.liens.map((l) => l.principale).join("¦") === principale.colonnes.map((col) => col.nom).join("¦");
      ajouts[cle] = { tableau: nom ?? null, correspondance: memesColonnes ? repris.correspondance : null };
    }
    if (Object.keys(ajouts).length) setLiens((l) => ({ ...l, ...ajouts }));
  }, [comparaisons, versions, classeurs]);

  // Correspondance proposée dès qu'une paire a ses deux tableaux ; pivot proposé dès que la première version a la sienne.
  useEffect(() => {
    const ajouts: Record<string, Lien> = {};
    for (const c of comparaisons) for (const v of versions) {
      const cle = clePaire(c.id, v.id);
      const lien = liens[cle];
      const principale = lire(principal.classeur, c.tableau);
      const comparee = lien?.tableau ? lire(v.classeur, lien.tableau) : null;
      if (lien && !lien.correspondance && principale && comparee) ajouts[cle] = { ...lien, correspondance: proposerCorrespondance(principale, comparee) };
    }
    if (Object.keys(ajouts).length) setLiens((l) => ({ ...l, ...ajouts }));
    const proposes: Record<string, string[]> = {};
    for (const c of comparaisons) {
      if (c.pivot.length) continue;
      const principale = lire(principal.classeur, c.tableau);
      const premier = versions[0] && liens[clePaire(c.id, versions[0].id)];
      const comparee = premier?.tableau ? lire(versions[0].classeur, premier.tableau) : null;
      // Correspondance d'un autre tableau de référence, pas encore refaite : le pivot attend.
      if (!principale || !comparee || !premier?.correspondance || !premier.correspondance.liens.every((l) => principale.colonnes.some((col) => col.nom === l.principale))) continue;
      const repris = c.reprise?.pivot ?? [];
      proposes[c.id] = pivotValable(repris, principale, versions.map((v) => liens[clePaire(c.id, v.id)])) ? repris : candidatsPivot(principale, comparee, premier.correspondance)[0]?.colonnes ?? [];
    }
    if (Object.keys(proposes).length) setPivots((p) => ({ ...p, ...proposes }));
  }, [comparaisons, versions, liens]);

  // Paire montrée : la comparaison choisie par ses puces, la version par la liste du côté comparé.
  const paires = comparaisons.flatMap((c) => versions.map((v) => ({ cle: clePaire(c.id, v.id), c, v })));
  const paire = paires.find((p) => p.cle === vue) ?? paires[0] ?? null;
  const c = paire?.c ?? null;
  const v = paire?.v ?? versions[0] ?? null;
  const lien = paire ? liens[paire.cle] : undefined;
  const principale = c ? lire(principal.classeur, c.tableau) : null;
  const comparee = v && lien?.tableau ? lire(v.classeur, lien.tableau) : null;
  const correspondance = lien?.correspondance ?? null;
  const pivot = c ? pivots[c.id] ?? c.pivot : [];
  const valable = principale !== null && lien !== undefined && pivotValable(pivot, principale, [lien]);
  // Correspondance de la paire montrée, tant qu'elle porte sur les colonnes de ce tableau de référence (un changement de tableau la refait).
  const accordee = correspondance !== null && principale !== null && correspondance.liens.every((l) => principale.colonnes.some((col) => col.nom === l.principale));
  const candidats = useMemo(() => (principale && comparee && correspondance && accordee ? candidatsPivot(principale, comparee, correspondance) : []), [principale, comparee, correspondance, accordee]);
  const proposee = useMemo(() => (principale && comparee ? proposerCorrespondance(principale, comparee) : null), [principale, comparee]);
  const calcul = useMemo((): Calcul => {
    if (!principale || !comparee || !correspondance || !accordee || !valable) return null;
    try {
      return { resultat: comparer(principale, comparee, correspondance, pivot, proposerReglages(principale, pivot)) };
    } catch (e) {
      return { erreur: texteErreur(e) };
    }
  }, [principale, comparee, correspondance, accordee, pivot.join("¦"), valable]);
  const pendants = pivot.map((p) => correspondance?.liens.find((l) => l.principale === p && !l.ignoree)?.comparee ?? null);

  const oublierNouvelle = () => {
    setLiens((l) => Object.fromEntries(Object.entries(l).filter(([cle]) => !cle.startsWith(`${idNouvelle}|`))));
    setPivots((p) => Object.fromEntries(Object.entries(p).filter(([id]) => id !== idNouvelle)));
  };
  const choisirPrincipal = (nom: string) => {
    setPrincipal((p) => ({ ...p, classeur: nom, libelle: libelleDe(nom) }));
    setTableauChoisi(null);
    oublierNouvelle();
    if (neuve?.classeur === nom) changerNeuve({ classeur: classeursDossier.find((e) => e.nom !== nom)?.nom ?? null });
  };
  const choisirTableau = (nom: string) => setTableauChoisi(nom);
  // Un autre classeur comparé : ses tableaux et correspondances sont à refaire ; le libellé suit le classeur tant qu'il n'a pas été retouché.
  const changerNeuve = (maj: Partial<VersionNeuve>) => {
    if (!neuve) return;
    const libelle = maj.classeur !== undefined && maj.libelle === undefined && (!neuve.libelle || (neuve.classeur !== null && neuve.libelle === libelleDe(neuve.classeur))) ? (maj.classeur ? libelleDe(maj.classeur) : "") : maj.libelle ?? neuve.libelle;
    setNeuve({ ...neuve, ...maj, libelle });
    if (maj.classeur !== undefined && maj.classeur !== neuve.classeur) setLiens((l) => Object.fromEntries(Object.entries(l).filter(([cle]) => !cle.endsWith(`|${neuve.id}`))));
  };
  const poserCorrespondance = (maj: Correspondance) => paire && lien && setLiens((l) => ({ ...l, [paire.cle]: { ...lien, correspondance: maj } }));
  const poserPivot = (p: string[]) => c && setPivots((x) => ({ ...x, [c.id]: p }));
  const cliquerReference = (nom: string, ajout: boolean) => {
    if (!ajout || !pivot.length) return poserPivot([nom]);
    if (pivot.includes(nom)) return poserPivot(pivot.length > 1 ? pivot.filter((p) => p !== nom) : pivot);
    poserPivot([pivot[0], nom]);
  };
  // En-tête de la version comparée : il devient le pendant du pivot ; la colonne de la référence qui l'avait reprend l'ancien pendant.
  const cliquerComparee = (nom: string, ajout: boolean) => {
    const colonnePivot = ajout && pivot[1] ? pivot[1] : pivot[0];
    if (!colonnePivot || !correspondance || !comparee) return;
    const toutes = comparee.colonnes.map((col) => col.nom);
    const ancien = correspondance.liens.find((l) => l.principale === colonnePivot)?.comparee ?? null;
    const autre = correspondance.liens.find((l) => l.comparee === nom && l.principale !== colonnePivot)?.principale ?? null;
    const suite = associer(correspondance, colonnePivot, nom, toutes);
    poserCorrespondance(autre && ancien ? associer(suite, autre, ancien, toutes) : suite);
    poserPivot(pivot);
  };

  const manque = ((): string | null => {
    if (illisibles[principal.classeur]) return `« ${principal.classeur} » ne se lit pas.`;
    if (!comparaisons.length) return demande.mode === "suivante" ? "Aucun tableau de la revue reprise n'existe dans ce classeur." : ouvertRef ? "Aucun tableau à comparer dans ce classeur." : "Lecture du classeur de référence…";
    if (!principal.libelle.trim()) return "Donnez un libellé à la version de référence.";
    if (neuve && !neuve.classeur) return "Choisissez le classeur à comparer.";
    if (neuve && !neuve.libelle.trim()) return "Donnez un libellé à la version comparée.";
    const sansTableau = paires.find((p) => !liens[p.cle]?.tableau && classeurs[p.v.classeur]);
    if (sansTableau) return `Choisissez le pendant de « ${sansTableau.c.tableau} » dans ${sansTableau.v.classeur}.`;
    if (paires.some((p) => !liens[p.cle]?.correspondance)) return "Rapprochement des colonnes…";
    const sansPivot = comparaisons.find((x) => {
      const t = lire(principal.classeur, x.tableau);
      return !t || !pivotValable(pivots[x.id] ?? x.pivot, t, versions.map((y) => liens[clePaire(x.id, y.id)]));
    });
    if (sansPivot) return `Pivot de ${sansPivot.tableau} : choisissez une ou deux colonnes qui ont un pendant dans chaque version.`;
    return calcul && "erreur" in calcul ? "Pivot inutilisable : choisissez-en un autre." : null;
  })();

  const terminer = () => {
    try {
      const plan = comparaisons.map((x) => ({ ...x, pivot: pivots[x.id] ?? x.pivot }));
      const fait = construire(demande, revue, principal, auteur, versions, plan, liens, (classeur, nom) => {
        const t = lire(classeur, nom);
        if (!t) throw new Error(`Tableau « ${nom} » du classeur « ${classeur} » non lu.`);
        return t;
      }, demande.mode === "nouvelle" ? existante : null);
      parcours.terminerMontage(fait.revue, fait.tableaux, classeurs[principal.classeur]?.octets ?? null, fait.comparaison, fait.version);
    } catch (e) {
      setErreur(texteErreur(e));
    }
  };
  // Le bouton répond dans l'image suivante (attente nommée), puis le calcul de la revue, qui bloque la page, s'engage.
  const ouvrir = () => {
    if (manque || attente) return;
    setAttente(demande.mode === "nouvelle" || demande.mode === "suivante" ? "Ouverture de la revue…" : "Ajout à la revue…");
    requestAnimationFrame(() => window.setTimeout(() => {
      terminer();
      setAttente(null);
    }, 0));
  };
  useRaccourci("Ctrl+Entrée", ouvrir, { dansLesChamps: true });

  const optionClasseur = (nom: string) => {
    const e = entrees.find((x) => x.nom === nom);
    return { valeur: nom, libelle: nom, icone: "classeur" as const, detail: e ? `${dateLisible(e.modifie)} · ${tailleLisible(e.taille)}` : undefined };
  };
  const referenceLibre = demande.mode === "nouvelle";
  const libellePrincipalLibre = demande.mode === "nouvelle" || demande.mode === "suivante";
  // Côté référence : en version ajoutée ou suivante, les puces choisissent la comparaison montrée parmi celles de la revue.
  const tableauxRef = demande.mode === "version" || demande.mode === "suivante" ? comparaisons.flatMap((x) => ouvertRef?.tableaux.filter((t) => t.nom === x.tableau) ?? []) : possibles;
  const choisirRef = (nom: string) => {
    if (demande.mode !== "version" && demande.mode !== "suivante") return choisirTableau(nom);
    const x = comparaisons.find((y) => y.tableau === nom);
    if (x && v) setVue(clePaire(x.id, v.id));
  };
  const estNeuve = neuve !== null && v?.id === neuve.id;
  const ouvertCmp = v ? classeurs[v.classeur] : undefined;
  const repris = c?.reprise?.pivot.length ? c.reprise.pivot.join("¦") === pivot.join("¦") : false;

  return (
    <div className="ec mo">
      <header className="ec-barre">
        <Marque />
        <div className="mo-titre"><h1>{TITRES[demande.mode]}</h1></div>
        <div className="ec-barre-fin">
          <BarreAide />
          <Bouton variante="discret" icone="fermer" onClick={() => void parcours.quitterMontage()} data-essai="quitter-montage">Annuler</Bouton>
        </div>
      </header>
      <main className="mo-corps">
        {erreur && <Erreur titre="Montage interrompu" message="Un classeur ou un tableau ne se lit pas." detail={erreur} onFermer={() => setErreur(null)} />}
        <div className="mo-ecran">
          <section className="mo-bloc" aria-label="Tableaux et pivot">
            <header className="mo-bloc-tete">
              <h2>Tableaux et pivot</h2>
              <div className="mo-bloc-notes">
                {existante && <Pastille ton="info" icone="info">La référence porte déjà «&nbsp;{existante.titre}&nbsp;» : le tableau s'y ajoutera</Pastille>}
                {brouillon && <Pastille ton="avertissement" icone="modifier">Brouillon non enregistré de ce classeur{brouillon.garde ? ` (${dateLisible(brouillon.garde)})` : ""} : il sera remplacé</Pastille>}
              </div>
            </header>
            {principale && <BarrePivot pivot={pivot} pendants={pendants} comparee={comparee !== null} candidats={candidats} onPivot={poserPivot} taux={tauxDe(pivot, candidats, calcul && "resultat" in calcul ? calcul.resultat : null)} />}
            <section className="mo-carte" aria-label="Référence" data-essai="cote-reference">
              <Cote titre="Référence" essai="tableaux-principal" choix={{ libelle: "Classeur", valeur: principal.classeur, options: classeursDossier.map((e) => optionClasseur(e.nom)), onChange: choisirPrincipal, desactive: !referenceLibre }} libelle={{ valeur: principal.libelle, onChange: (libelle) => setPrincipal((p) => ({ ...p, libelle })), desactive: !libellePrincipalLibre }} ouvert={ouvertRef} lecture={principal.classeur} erreur={illisibles[principal.classeur]} onReessayer={() => reessayer(principal.classeur)} tableaux={tableauxRef} vide={ouvertRef && tableauxDeDonnees(ouvertRef).length ? "Chaque tableau de ce classeur est déjà comparé dans la revue." : "Aucun tableau structuré dans ce classeur (Insertion > Tableau dans Excel)."} choisi={c?.tableau ?? null} onChoisir={choisirRef} />
              {principale ? <Extrait tableau={principale} surlignees={pivot} taux={(nom) => { const k = candidats.find((x) => x.colonnes.length === 1 && x.colonnes[0] === nom); return k ? pourcent(k.recouvrement) : null; }} onEntete={cliquerReference} aide="Clic : pivot sur « {} » · Ctrl+clic : seconde colonne du pivot" /> : null}
            </section>
            {c && v && (
              <section className="mo-carte" aria-label="Version comparée" data-essai="cote-comparee">
                <Cote titre="Version comparée" essai="tableaux-compares"
                  choix={estNeuve ? { libelle: "Classeur", valeur: neuve.classeur, options: classeursDossier.filter((e) => e.nom !== principal.classeur).map((e) => optionClasseur(e.nom)), onChange: (nom) => changerNeuve({ classeur: nom, regle: null }) } : { libelle: versions.length > 1 ? "Version" : "Classeur", valeur: v.id, options: versions.map((x) => ({ valeur: x.id, libelle: x.libelle, icone: "versions" as const, detail: x.classeur })), onChange: (id) => setVue(clePaire(c.id, id)), desactive: versions.length < 2 }}
                  libelle={estNeuve ? { valeur: neuve.libelle, onChange: (libelle) => changerNeuve({ libelle }) } : { valeur: v.libelle, onChange: () => undefined, desactive: true }}
                  ouvert={ouvertCmp} lecture={v.classeur || null} erreur={v.classeur ? illisibles[v.classeur] : undefined} onReessayer={() => reessayer(v.classeur)}
                  tableaux={ouvertCmp ? tableauxDeDonnees(ouvertCmp) : []} vide="Aucun tableau structuré dans ce classeur (Insertion > Tableau dans Excel)."
                  choisi={lien?.tableau ?? null} onChoisir={(tableau) => paire && setLiens((l) => ({ ...l, [paire.cle]: { tableau, correspondance: null } }))}
                  marque={(nom) => nom === c.tableau && <small className="mo-meme-nom">même nom</small>}
                  note={ouvertCmp && !lien?.tableau && <Pastille ton="avertissement" icone="avertissement">Pas de «&nbsp;{c.tableau}&nbsp;» : choisissez son pendant</Pastille>}>
                  {estNeuve && <Regle entrees={entrees} regle={neuve.regle} classeur={neuve.classeur} principal={principal.classeur} onChange={changerNeuve} />}
                </Cote>
                {comparee ? <Extrait tableau={comparee} surlignees={pendants.filter((p): p is string => p !== null)} onEntete={cliquerComparee} aide={`Clic : « {} » devient le pendant du pivot dans ${v.libelle} · Ctrl+clic : pendant de la seconde colonne`} /> : !v.classeur ? <p className="mo-extrait-attente"><Icone nom="info" taille={16} />Choisissez le classeur à comparer.</p> : null}
              </section>
            )}
            <p className="mo-astuce">Clic sur un en-tête : pivot sur cette colonne ; Ctrl+clic : pivot composé.</p>
          </section>
          <div className="mo-droite">
            <Bilan principale={principale} comparee={comparee} correspondance={correspondance} pivot={pivot} candidats={candidats} calcul={calcul} reference={principal.libelle} version={v?.libelle ?? ""} aTraiter={correspondance?.liens.filter(aTraiter).length ?? 0} manque={manque} repris={repris} />
            {proposee && correspondance && comparee && v && <Colonnes key={paire?.cle} proposee={proposee} correspondance={correspondance} comparee={comparee} version={v.libelle} onChange={poserCorrespondance} />}
          </div>
        </div>
      </main>
      <footer className="mo-pied">
        <p className="mo-manque" role="status">{attente ?? manque ?? ""}</p>
        <Bouton variante="principal" iconeFin="coche" raccourci="Ctrl+Entrée" etat={attente ? "chargement" : "repos"} disabled={manque !== null} onClick={ouvrir} data-essai="etape-suivante" data-attente={attente ?? undefined}>{demande.mode === "nouvelle" || demande.mode === "suivante" ? "Ouvrir la revue" : "Ajouter à la revue"}</Bouton>
      </footer>
    </div>
  );
}

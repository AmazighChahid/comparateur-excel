// Revues du dossier, à l'accueil : une carte par revue trouvée (onglets d'un classeur, ou « .revue.json »), au fur et à mesure de la lecture ; brouillon à reprendre ou écarter, jamais remplacé sans le dire ; version suivante quand un classeur plus récent que le principal existe ; copies de repli d'un classeur ajouté ; fichiers illisibles nommés avec leur erreur.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { brouillonAProposer, brouillonDe, nomJson, revueDuClasseur, useParcours, useSession, type BrouillonDate, type RevueTrouvee } from "../../etat";
import { copiesDe, effacerBrouillon, lireCopie, telecharger, type CopieDeRepli } from "../../fichiers";
import { depuisJson } from "../../revue";
import type { EntreeDossier, Revue } from "../../types";
import { Bouton, cascade, Fenetre, Icone, Pastille, Progression, useDire, Vide } from "../../ui";
import { dateLisible, pluriel, tailleLisible, texteErreur } from "../communs";
import { BoutonAjouter } from "./Ajout";

const CLASSEUR = /\.(xlsx|xlsm)$/i;
const JSON_REVUE = /\.revue\.json$/i;

/** Revue trouvée : `revue` null pour un brouillon jamais enregistré ; `source` : fichier qui porte la revue ; `classeur` : classeur principal. */
interface Trouvee { revue: Revue | null; source: string | null; classeur: string; autre: RevueTrouvee["autre"]; brouillon: BrouillonDate | null }

/** Action qui remplacerait le brouillon : elle attend le choix de l'utilisateur. */
interface Remplacement { trouvee: Trouvee; libelle: string; executer: () => void }

function Resume({ revue }: { revue: Revue }) {
  return (
    <>
      <p className="ac-revue-ligne"><Icone nom="classeur" taille={14} />{revue.principal.classeur} <span>({revue.principal.libelle})</span></p>
      <p className="ac-revue-ligne"><Icone nom="tableau" taille={14} />{revue.comparaisons.map((c) => c.tableau).join(", ") || "aucun tableau"}</p>
      <p className="ac-revue-ligne"><Icone nom="versions" taille={14} />Comparée à {revue.versions.map((v) => v.libelle).join(", ") || "aucune version"} · {pluriel(revue.commentaires.length, "commentaire")}</p>
    </>
  );
}

/** Copies de repli d'un classeur ajouté, gardées dans le navigateur avant chaque écriture de la revue. */
function Copies({ classeur }: { classeur: string }) {
  const dire = useDire();
  const [copies, setCopies] = useState<CopieDeRepli[]>([]);
  useEffect(() => {
    let actif = true;
    copiesDe(classeur).then((liste) => actif && setCopies(liste), (e: unknown) => dire(`Copies de repli de « ${classeur} » illisibles : ${texteErreur(e)}`, { ton: "avertissement" }));
    return () => { actif = false; };
  }, [classeur]);
  const telechargerCopie = async (copie: CopieDeRepli) => {
    try {
      const point = copie.nom.lastIndexOf(".");
      const date = copie.date.slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
      const nom = `${copie.nom.slice(0, point)}_${date}_${copie.cle.split("|").at(-1)}${copie.nom.slice(point)}`;
      telecharger(nom, await lireCopie(copie.cle), copie.nom.toLowerCase().endsWith(".xlsm") ? "application/vnd.ms-excel.sheet.macroEnabled.12" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    } catch (e) {
      dire(`Copie de repli non téléchargée : ${texteErreur(e)}`, { ton: "erreur" });
    }
  };
  if (!copies.length) return null;
  return (
    <details className="ac-copies" data-essai="copies-repli">
      <summary>Copies de repli ({copies.length})</summary>
      <ul>{copies.map((c) => <li key={c.cle}><span className="chiffres">{dateLisible(c.date)} · {tailleLisible(c.taille)}</span><Bouton variante="discret" taille="petit" icone="telecharger" onClick={() => void telechargerCopie(c)}>Télécharger</Bouton></li>)}</ul>
    </details>
  );
}

/** Classeur plus récent que `nom` (le plus récent de ceux-là) ; null s'il n'y en a pas. */
function plusRecent(classeurs: EntreeDossier[], nom: string): EntreeDossier | null {
  const entree = classeurs.find((e) => e.nom === nom);
  return entree ? classeurs.find((e) => e.nom !== nom && e.modifie > entree.modifie) ?? null : null;
}

export function Revues() {
  const { dossier, entrees } = useSession();
  const parcours = useParcours();
  const dire = useDire();
  const [trouvees, setTrouvees] = useState<Trouvee[]>([]);
  const [lus, setLus] = useState(0);
  const [illisibles, setIllisibles] = useState<{ nom: string; erreur: string }[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [remplacement, setRemplacement] = useState<Remplacement | null>(null);
  const classeurs = entrees.filter((e) => CLASSEUR.test(e.nom));
  const ajoutes = parcours.ajoutes ?? [];
  // Un « .revue.json » sans son classeur dans le dossier est lu seul ; les autres le sont avec leur classeur.
  const jsonsSeuls = entrees.filter((e) => JSON_REVUE.test(e.nom) && !classeurs.some((c) => nomJson(c.nom).toLowerCase() === e.nom.toLowerCase()));
  const total = classeurs.length + jsonsSeuls.length;

  // Les fichiers sont lus un à un : chaque revue trouvée paraît aussitôt ; un fichier illisible est nommé, la lecture continue.
  useEffect(() => {
    let actif = true;
    setTrouvees([]);
    setLus(0);
    setIllisibles([]);
    if (!dossier) return;
    setEnCours(true);
    void (async () => {
      const noter = (t: Trouvee) => actif && setTrouvees((x) => [...x, t]);
      const echec = (nom: string, e: unknown) => actif && setIllisibles((x) => [...x, { nom, erreur: texteErreur(e) }]);
      for (const entree of classeurs) {
        try {
          const trouvee = await revueDuClasseur(entree.nom, await dossier.lire(entree.nom), entrees, dossier.lire);
          const brouillon = brouillonAProposer(await brouillonDe(entree.nom), trouvee?.revue ?? null);
          if (trouvee || brouillon) noter({ revue: trouvee?.revue ?? null, source: trouvee?.source ?? null, classeur: entree.nom, autre: trouvee?.autre ?? null, brouillon });
        } catch (e) {
          echec(entree.nom, e);
        }
        if (actif) setLus((n) => n + 1);
      }
      for (const entree of jsonsSeuls) {
        try {
          const revue = depuisJson(new TextDecoder().decode(await dossier.lire(entree.nom)));
          noter({ revue, source: entree.nom, classeur: revue.principal.classeur, autre: null, brouillon: brouillonAProposer(await brouillonDe(revue.principal.classeur), revue) });
        } catch (e) {
          echec(entree.nom, e);
        }
        if (actif) setLus((n) => n + 1);
      }
      if (actif) setEnCours(false);
    })();
    return () => { actif = false; };
  }, [dossier, entrees]);

  const ecarter = (t: Trouvee) => effacerBrouillon(t.classeur).then(() => {
    setTrouvees((x) => x.flatMap((y) => (y !== t ? [y] : y.revue ? [{ ...y, brouillon: null }] : [])));
    return true;
  }, (e: unknown) => {
    dire(`Brouillon non écarté : ${texteErreur(e)}`, { ton: "erreur" });
    return false;
  });
  /** Une action qui remplacerait le brouillon en attente demande d'abord le choix : le reprendre, l'écarter, ou renoncer. */
  const sansPerdre = (t: Trouvee, libelle: string, executer: () => void) => (t.brouillon ? setRemplacement({ trouvee: t, libelle, executer }) : executer());
  const choisir = async (choix: "reprendre" | "ecarter") => {
    const demande = remplacement;
    setRemplacement(null);
    if (!demande?.trouvee.brouillon) return;
    if (choix === "reprendre") return void parcours.ouvrirRevue(demande.trouvee.brouillon.revue, true);
    if (await ecarter(demande.trouvee)) demande.executer();
  };
  const nouvelle = () => classeurs[0] && void parcours.commencerMontage({ mode: "nouvelle", principal: classeurs[0].nom, ancienne: null });

  return (
    <section className="ac-revues" aria-label="Revues du dossier" data-essai="revues">
      <header className="ac-revues-tete">
        <div>
          <h1>Revues du dossier</h1>
          <p className="ac-compte">{pluriel(classeurs.length, "classeur")}{trouvees.length ? ` · ${pluriel(trouvees.length, "revue")}` : ""}</p>
        </div>
        <BoutonAjouter taille="petit" />
        <Bouton variante="principal" taille="grand" icone="plus" disabled={!classeurs.length} onClick={nouvelle} data-essai="nouvelle-revue">Nouvelle revue</Bouton>
      </header>
      {enCours && total > 0 && <Progression valeur={lus / total} libelle={`Recherche des revues : ${lus} / ${pluriel(total, "fichier")} lus`} />}
      {!entrees.length ? (
        <Vide illustration="recherche" titre="Aucun classeur dans ce dossier" texte="Le comparateur lit les classeurs .xlsx et .xlsm et les revues .revue.json. Choisissez un autre dossier, ou ajoutez des classeurs." />
      ) : !enCours && !trouvees.length ? (
        <Vide illustration="tableau" titre="Aucune revue dans ce dossier" texte="Montez la première : le classeur de référence et celui à comparer se choisissent sur un seul écran." action={<Bouton variante="principal" icone="plus" onClick={nouvelle}>Nouvelle revue</Bouton>} />
      ) : (
        <div className="ac-revues-cartes">
          <AnimatePresence initial={false}>
            {trouvees.map((t, i) => {
              const revue = t.revue ?? t.brouillon?.revue;
              if (!revue) return null;
              const suivant = plusRecent(classeurs, revue.principal.classeur);
              const garde = t.brouillon?.garde ?? null;
              return (
                <motion.article key={`${t.classeur}|${t.source ?? "brouillon"}`} className="ac-carte ac-revue" variants={cascade} custom={i} initial="cache" animate="visible" exit="sortie" layout data-essai="carte-revue" data-classeur={t.classeur}>
                  <div className="ac-revue-tete">
                    <h3>{revue.titre}</h3>
                    {t.revue ? <Pastille ton={t.revue.enregistree ? "favorable" : "discret"} icone="enregistrer">{t.revue.enregistree ? `Enregistrée le ${dateLisible(t.revue.enregistree)}` : "Jamais enregistrée"}</Pastille> : <Pastille ton="avertissement" icone="modifier">Jamais enregistrée</Pastille>}
                  </div>
                  <Resume revue={revue} />
                  {t.source && t.source !== t.classeur && <p className="ac-note" data-essai="source-revue">Revue enregistrée à côté du classeur, dans «&nbsp;{t.source}&nbsp;».</p>}
                  {t.autre && <p className="ac-note" data-essai="autre-revue">Une revue plus ancienne est aussi dans «&nbsp;{t.autre.source}&nbsp;»{t.autre.enregistree ? ` (enregistrée le ${dateLisible(t.autre.enregistree)})` : ""}.</p>}
                  {t.brouillon && <p className="ac-revue-alerte" data-essai="carte-brouillon"><Icone nom="modifier" taille={14} />Brouillon non enregistré{garde ? `, gardé le ${dateLisible(garde)}` : ""}</p>}
                  {t.revue && suivant && <p className="ac-revue-info"><Icone nom="historique" taille={14} />Classeur plus récent&nbsp;: <b>{suivant.nom}</b></p>}
                  <div className="ac-carte-actions">
                    {t.revue && <Bouton variante={t.brouillon ? "secondaire" : "principal"} icone="dossierOuvert" onClick={() => { const r = t.revue; if (r) sansPerdre(t, "Ouvrir la revue enregistrée", () => void parcours.ouvrirRevue(r, t.source !== t.classeur)); }} data-essai="ouvrir-revue">Ouvrir</Bouton>}
                    {t.brouillon && <Bouton variante="principal" icone="historique" onClick={() => t.brouillon && void parcours.ouvrirRevue(t.brouillon.revue, true)} data-essai="reprendre-brouillon">Reprendre le brouillon</Bouton>}
                    {t.brouillon && <Bouton variante="discret" icone="supprimer" onClick={() => void ecarter(t)}>Écarter le brouillon</Bouton>}
                    {t.revue && suivant && <Bouton variante="secondaire" icone="suivant" onClick={() => { const r = t.revue; if (r) void parcours.commencerMontage({ mode: "suivante", principal: suivant.nom, ancienne: r }); }} data-essai="version-suivante">Monter la version suivante</Bouton>}
                  </div>
                  {ajoutes.some((a) => a.nom === t.classeur) && <Copies classeur={t.classeur} />}
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
      {illisibles.length > 0 && <p className="ac-note" data-essai="fichiers-illisibles"><Icone nom="avertissement" taille={14} /> Fichiers illisibles, sans revue listée&nbsp;: {illisibles.map((f) => `« ${f.nom} » (${f.erreur})`).join(" ; ")}.</p>}
      <Fenetre ouverte={remplacement !== null} onFermer={() => setRemplacement(null)} titre="Un brouillon non enregistré attend" description={`${remplacement?.trouvee.brouillon?.garde ? `Gardé le ${dateLisible(remplacement.trouvee.brouillon.garde)}. ` : ""}« ${remplacement?.libelle ?? ""} » le remplacerait : ses modifications seraient perdues.`} largeur={500} pied={<><Bouton variante="discret" onClick={() => setRemplacement(null)}>Annuler</Bouton><Bouton variante="danger" icone="supprimer" onClick={() => void choisir("ecarter")} data-essai="ecarter-et-continuer">Écarter le brouillon et continuer</Bouton><Bouton variante="principal" icone="historique" onClick={() => void choisir("reprendre")} data-essai="reprendre-plutot">Reprendre le brouillon</Bouton></>}>
        {remplacement?.trouvee.brouillon && <Resume revue={remplacement.trouvee.brouillon.revue} />}
      </Fenetre>
    </section>
  );
}

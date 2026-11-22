// Banc d'essai du tableau façon Excel : classeur du jeu d'essai lu par son chemin, choix du tableau, zoom, vue fidèle, recherche, habillage ; mesure du premier affichage.
import { useEffect, useMemo, useRef, useState } from "react";
import { dossierParChemin } from "../fichiers";
import { lireTableau, ouvrirClasseur } from "../lecture";
import type { ClasseurOuvert, Dossier, EntreeDossier, TableauLu } from "../types";
import { basculerHabillage, Bascule, Bouton, BoutonIcone, Champ, Erreur, formaterNombre, Liste, Progression, Squelette, useHabillage, Vide } from "../ui";
import "./tableau/banc.css";
import { TableauExcel, type LigneAffichee, type PoigneeTableau } from "./tableau";

declare global {
  interface Window {
    /** Poignée du tableau, exposée au scénario d'essai seulement. */
    poigneeBanc?: PoigneeTableau | null;
  }
}

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const parametres = new URLSearchParams(location.search);
const attendre = () => new Promise<void>((fin) => requestAnimationFrame(() => setTimeout(fin, 0)));
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Lignes affichées du banc : celles du tableau ; clé = premier champ quand il est unique, sinon numéro de ligne. */
function lignesDe(tableau: TableauLu): LigneAffichee[] {
  const premiers = tableau.lignes.map((l) => l.cellules[0]?.texte ?? "");
  const uniques = premiers.every((t) => t !== "") && new Set(premiers).size === premiers.length;
  return tableau.lignes.map((l, i) => ({ cle: uniques ? premiers[i] : `L${l.numero}`, numero: l.numero, hauteur: l.hauteur, niveau: l.niveau, masquee: l.masquee, ton: "normale", cellules: l.cellules }));
}

export default function Banc() {
  const habillage = useHabillage();
  const poignee = useRef<PoigneeTableau>(null);
  const [chemin, setChemin] = useState(parametres.get("dossier") ?? "");
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [entrees, setEntrees] = useState<EntreeDossier[]>([]);
  const [classeur, setClasseur] = useState<ClasseurOuvert | null>(null);
  const [tableau, setTableau] = useState<TableauLu | null>(null);
  const [etape, setEtape] = useState<string | null>(null);
  const [erreur, setErreur] = useState<{ titre: string; message: string } | null>(null);
  const [zoom, setZoom] = useState(Number(parametres.get("zoom") ?? 1));
  const [fidele, setFidele] = useState(parametres.has("fidele"));
  const [recherche, setRecherche] = useState("");
  const [resultat, setResultat] = useState({ total: 0, rang: 0 });
  const [groupes, setGroupes] = useState<{ lignes: number[]; colonnes: string[] } | null>(null);
  const [evenement, setEvenement] = useState("");
  const [mesures, setMesures] = useState<{ lecture: number; affichage: number | null } | null>(null);
  const debutAffichage = useRef(0);
  const lignes = useMemo(() => (tableau ? lignesDe(tableau) : []), [tableau]);

  const echouer = (titre: string, e: unknown) => {
    setEtape(null);
    setErreur({ titre, message: message(e) });
  };
  const ouvrirDossier = async (voulu: string, nomClasseur?: string | null, nomTableau?: string | null) => {
    setErreur(null);
    setEtape("Lecture du dossier…");
    try {
      const d = await dossierParChemin(voulu);
      const liste = (await d.lister()).filter((e) => /\.xls[xm]$/i.test(e.nom));
      setDossier(d);
      setEntrees(liste);
      setEtape(null);
      if (nomClasseur) await choisirClasseur(d, nomClasseur, nomTableau);
    } catch (e) {
      echouer("Dossier illisible", e);
    }
  };
  const choisirClasseur = async (d: Dossier, nom: string, nomTableau?: string | null) => {
    setErreur(null);
    setTableau(null);
    setEtape(`Ouverture de ${nom}…`);
    try {
      const c = await ouvrirClasseur(nom, await d.lire(nom));
      setClasseur(c);
      setEtape(null);
      await choisirTableau(c, nomTableau ?? c.tableaux[0]?.nom ?? null);
    } catch (e) {
      echouer(`Classeur ${nom} illisible`, e);
    }
  };
  const choisirTableau = async (c: ClasseurOuvert, nom: string | null) => {
    if (!nom) return;
    setEtape(`Lecture de ${nom}…`);
    await attendre();
    try {
      const debut = performance.now();
      const lu = lireTableau(c, nom);
      const lecture = performance.now() - debut;
      setGroupes(null);
      setRecherche("");
      setMesures({ lecture, affichage: null });
      debutAffichage.current = performance.now();
      setTableau(lu);
      setEtape(null);
    } catch (e) {
      echouer(`Tableau ${nom} illisible`, e);
    }
  };

  useEffect(() => { if (chemin) void ouvrirDossier(chemin, parametres.get("classeur"), parametres.get("tableau")); }, []);
  // Premier affichage : du tableau lu à la première image peinte avec ses lignes.
  useEffect(() => {
    if (!tableau) return;
    requestAnimationFrame(() => setTimeout(() => setMesures((m) => m && { ...m, affichage: performance.now() - debutAffichage.current }), 0));
  }, [tableau]);
  useEffect(() => { window.poigneeBanc = poignee.current; });

  const zoomer = (pas: 1 | -1) => setZoom((z) => ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + pas))] ?? 1);
  return (
    <div className="bt" data-lecture={mesures ? Math.round(mesures.lecture) : undefined} data-affichage={mesures?.affichage === null || !mesures ? undefined : Math.round(mesures.affichage)}>
      <header className="bt-barre">
        <form className="bt-dossier" onSubmit={(e) => { e.preventDefault(); void ouvrirDossier(chemin); }}>
          <Champ libelle="Dossier des classeurs" libelleMasque icone="dossier" placeholder="Chemin du dossier, par exemple C:\Revues\ATLAS" valeur={chemin} onChange={setChemin} />
          <Bouton type="submit" variante="principal" icone="dossierOuvert">Ouvrir</Bouton>
        </form>
        {dossier && <Liste libelle="Classeur" libelleMasque valeur={classeur?.nom ?? null} placeholder="Classeur" options={entrees.map((e) => ({ valeur: e.nom, libelle: e.nom, icone: "classeur" }))} onChange={(nom) => void choisirClasseur(dossier, nom)} />}
        {classeur && <Liste libelle="Tableau" libelleMasque valeur={tableau?.nom ?? null} placeholder="Tableau" options={classeur.tableaux.map((t) => ({ valeur: t.nom, libelle: t.nom, detail: `${t.feuille} · ${formaterNombre(t.lignes)} lignes` }))} onChange={(nom) => void choisirTableau(classeur, nom)} />}
        <span className="bt-espace" />
        <div className="bt-groupe" role="group" aria-label="Zoom">
          <BoutonIcone icone="zoomMoins" libelle="Réduire le zoom" taille="petit" disabled={zoom <= ZOOMS[0]} onClick={() => zoomer(-1)} />
          <span className="bt-zoom chiffres" data-zoom={zoom}>{`${Math.round(zoom * 100)} %`}</span>
          <BoutonIcone icone="zoomPlus" libelle="Agrandir le zoom" taille="petit" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => zoomer(1)} />
        </div>
        <Bascule libelle="Vue fidèle" active={fidele} onChange={setFidele} />
        <div className="bt-recherche">
          <Champ libelle="Rechercher dans le tableau" libelleMasque type="recherche" icone="recherche" placeholder="Rechercher" valeur={recherche} onChange={setRecherche} suffixe={recherche ? <span className="chiffres bt-compte">{resultat.total ? `${resultat.rang} sur ${resultat.total}` : "aucun"}</span> : undefined} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (e.shiftKey) poignee.current?.recherche.precedent(); else poignee.current?.recherche.suivant(); } }} />
          <BoutonIcone icone="chevronHaut" libelle="Résultat précédent" raccourci="Maj+Entrée" taille="petit" disabled={!resultat.total} onClick={() => poignee.current?.recherche.precedent()} />
          <BoutonIcone icone="chevronBas" libelle="Résultat suivant" raccourci="Entrée" taille="petit" disabled={!resultat.total} onClick={() => poignee.current?.recherche.suivant()} />
        </div>
        <Bouton taille="petit" variante="discret" icone="actualiser" onClick={() => setGroupes(null)}>Plan du classeur</Bouton>
        <BoutonIcone icone={habillage === "sombre" ? "soleil" : "lune"} libelle={habillage === "sombre" ? "Habillage clair" : "Habillage sombre"} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); basculerHabillage({ x: r.left + r.width / 2, y: r.top + r.height / 2 }).catch((x: unknown) => setErreur({ titre: "Bascule d'habillage impossible", message: message(x) })); }} />
      </header>
      <div className="bt-infos chiffres">
        {mesures && <span>{`Lecture ${formaterNombre(mesures.lecture)} ms`}{mesures.affichage !== null && ` · premier affichage ${formaterNombre(mesures.affichage)} ms`}</span>}
        {evenement && <span className="bt-evenement">{evenement}</span>}
      </div>
      <main className="bt-tableau">
        {erreur && <Erreur titre={erreur.titre} message={erreur.message} action={{ libelle: "Réessayer", executer: () => void ouvrirDossier(chemin, classeur?.nom ?? parametres.get("classeur"), tableau?.nom ?? parametres.get("tableau")) }} onFermer={() => setErreur(null)} />}
        {etape ? (
          <div className="bt-chargement">
            <Progression valeur={null} libelle={etape} />
            <Squelette lignes={12} />
          </div>
        ) : tableau ? (
          <TableauExcel ref={poignee} tableau={tableau} lignes={lignes} zoom={zoom} fidele={fidele} groupes={groupes} surGroupes={setGroupes} recherche={recherche} surRecherche={setResultat} surActivation={(p) => setEvenement(`Cellule activée : ${p.cle} · ${p.colonne}`)} />
        ) : (
          !erreur && <Vide illustration="tableau" titre="Aucun tableau affiché" texte="Collez le chemin du dossier des classeurs, puis choisissez un classeur et un tableau." />
        )}
      </main>
    </div>
  );
}

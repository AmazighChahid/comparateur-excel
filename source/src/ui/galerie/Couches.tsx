// Galerie, couches : menus déroulant et contextuel, fenêtre modale, tiroir, cartes flottantes (au survol et glissante d'une cellule à l'autre).
import { useCallback, useState } from "react";
import { Bouton, BoutonIcone, type EtatBouton } from "../Bouton";
import { BulleAncree, Bulle } from "../Bulle";
import { Carte } from "../Carte";
import { Champ } from "../Champs";
import { Bascule } from "../Choix";
import { Fenetre } from "../Fenetre";
import { Liste } from "../Listes";
import { Menu, MenuContextuel, type ElementMenu } from "../Menu";
import { useDire } from "../Messages";
import { formaterNombre } from "../nombres";
import { Pastille, Tendance } from "../Retours";
import { Tiroir } from "../Tiroir";
import { Exemple, Section } from "./Exemple";

// Mini-tableau de démonstration : valeur principale, valeur comparée.
const CELLULES = [[1240, 1240], [380, 352], [95, 95], [2010, 1890], [640, 640], [77, 91], [1520, 1520], [410, 468], [300, 300], [860, 860], [120, 98], [45, 45]];

export function Couches() {
  const dire = useDire();
  const [fenetre, setFenetre] = useState(false);
  const [libelle, setLibelle] = useState("Novembre");
  const [classeur, setClasseur] = useState<string | null>("nov");
  const [reprendre, setReprendre] = useState(true);
  const [ajout, setAjout] = useState<EtatBouton>("repos");
  const [ancre, setAncre] = useState<Element | null>(null);
  const [cellule, setCellule] = useState(0);
  const [sens, setSens] = useState("baisse");
  const [seuls, setSeuls] = useState(true);
  const [statut, setStatut] = useState<string | null>("ajustifier");
  const fermerBulle = useCallback(() => setAncre(null), []);
  const ajouter = () => {
    setAjout("chargement");
    window.setTimeout(() => setAjout("succes"), 700);
    window.setTimeout(() => {
      setFenetre(false);
      setAjout("repos");
      dire(`Version « ${libelle} » ajoutée`, { ton: "succes" });
    }, 1300);
  };
  const exporter: ElementMenu[] = [
    { type: "titre", libelle: "Exporter la revue" },
    { libelle: "Classeur des écarts", icone: "classeur", raccourci: "Ctrl+E", action: () => dire("Classeur des écarts : à brancher") },
    { libelle: "Compte rendu", icone: "texte", action: () => dire("Compte rendu : à brancher") },
    { type: "sousMenu", libelle: "Image de la vue", icone: "image", elements: [{ libelle: "Copier dans le presse-papiers", icone: "copier", raccourci: "Ctrl+Maj+C", action: () => dire("Vue copiée", { ton: "succes" }) }, { libelle: "Enregistrer en PNG", icone: "telecharger", action: () => dire("Image enregistrée", { ton: "succes" }) }] },
    { libelle: "Page figée", icone: "lien", desactive: true, action: () => undefined },
    { type: "separateur" },
    { libelle: "Ajouter une version…", icone: "plus", action: () => setFenetre(true) },
  ];
  const colonne: ElementMenu[] = [
    { libelle: "Trier du plus petit au plus grand", icone: "trier", action: () => dire("Tri croissant") },
    { type: "sousMenu", libelle: "Sens favorable", icone: "hausse", elements: [{ libelle: "Baisse favorable", coche: sens === "baisse", action: () => setSens("baisse") }, { libelle: "Hausse favorable", coche: sens === "hausse", action: () => setSens("hausse") }, { libelle: "Neutre", coche: sens === "neutre", action: () => setSens("neutre") }] },
    { type: "separateur" },
    { libelle: "Masquer la colonne", icone: "oeilBarre", action: () => dire("Colonne masquée", { action: { libelle: "Annuler", executer: () => dire("Colonne réaffichée") } }) },
  ];
  const surCellule = (i: number) => (): ElementMenu[] => [
    { libelle: "Commenter", icone: "commentaireAjout", raccourci: "Entrée", action: () => dire(`Commentaire sur la cellule ${i + 1}`) },
    { libelle: "Copier la valeur", icone: "copier", raccourci: "Ctrl+C", action: () => dire("Valeur copiée", { ton: "succes" }) },
    { libelle: "Historique de la cellule", icone: "historique", action: () => dire("Historique : à brancher") },
    { type: "separateur" },
    { libelle: "Retirer le commentaire", icone: "supprimer", danger: true, action: () => dire("Commentaire retiré", { action: { libelle: "Annuler", executer: () => dire("Commentaire rendu") } }) },
  ];
  const [principale, comparee] = CELLULES[cellule];
  const ecart = principale - comparee;
  return (
    <>
      <Section id="menus" titre="Menus" texte="Ils naissent de leur ancre ; sous-menus au survol ou par →, retour par ← ou Échap ; frappe directe d'une lettre.">
        <Exemple titre="Menu déroulant" rang={0}>
          <div className="galerie-rangee">
            <Menu elements={exporter}>
              <Bouton icone="exporter" iconeFin="chevronBas" data-essai="menu-exporter">Exporter</Bouton>
            </Menu>
            <Menu elements={colonne} placement="bottom-end">
              <BoutonIcone icone="points" libelle="Actions de la colonne" data-essai="menu-colonne" />
            </Menu>
          </div>
        </Exemple>
        <Exemple titre="Menu contextuel" note="Clic droit sur une cellule, ou touche Menu / Maj+F10 quand elle a le focus." rang={1}>
          <div className="galerie-cellules" data-essai="zone-clic-droit">
            {CELLULES.slice(0, 6).map(([valeur], i) => (
              <MenuContextuel key={i} elements={surCellule(i)}>
                <button type="button" className="galerie-cellule chiffres">{formaterNombre(valeur)}</button>
              </MenuContextuel>
            ))}
          </div>
        </Exemple>
      </Section>

      <Section id="couches" titre="Fenêtre, tiroir et cartes" texte="Fenêtre : voile, focus piégé, Échap. Tiroir : repli en rail, largeur à la souris ou au clavier, retenue. Cartes : zone de tolérance, glissement d'une ancre à l'autre.">
        <Exemple titre="Fenêtre modale" rang={0}>
          <Bouton variante="principal" icone="versions" data-essai="ouvrir-fenetre" onClick={() => setFenetre(true)}>Ajouter une version</Bouton>
          <Fenetre ouverte={fenetre} onFermer={() => setFenetre(false)} titre="Ajouter une version" description="La version comparée est rapprochée de la table principale par le pivot." pied={<><Bouton variante="discret" onClick={() => setFenetre(false)}>Annuler</Bouton><Bouton variante="principal" icone="plus" etat={ajout} data-essai="fenetre-ajouter" onClick={ajouter}>Ajouter</Bouton></>}>
            <Champ libelle="Libellé" valeur={libelle} onChange={setLibelle} aide="Proposé depuis le nom du fichier." />
            <Liste libelle="Classeur" valeur={classeur} onChange={setClasseur} options={[{ valeur: "sept", libelle: "Suivi_cout_2026-09.xlsx", detail: "12/10/2026 · 248 Ko", icone: "classeur" }, { valeur: "oct", libelle: "Suivi_cout_2026-10.xlsx", detail: "09/11/2026 · 251 Ko", icone: "classeur" }, { valeur: "nov", libelle: "Suivi_cout_2026-11.xlsx", detail: "17/11/2026 · 255 Ko", icone: "classeur" }]} />
            <Bascule libelle="Reprendre les commentaires" aide="Ceux de la version précédente, avec leur libellé." active={reprendre} onChange={setReprendre} />
          </Fenetre>
        </Exemple>
        <Exemple titre="Carte ouverte au clic" note="Née de son bouton, Échap ou un clic dehors la ferment, le focus revient au bouton ; elle se replace quand la place manque. L'infobulle du bouton se tait tant qu'elle est ouverte." rang={1}>
          <div className="galerie-rangee">
            <Carte libelle="Filtrer les écarts" essai="carte-demo" placement="bottom-start" declencheur={<Bouton taille="petit" icone="filtre" data-essai="ouvrir-carte">Filtrer</Bouton>}>
              {(fermer) => (
                <div className="galerie-carte">
                  <Bascule libelle="Écarts seulement" active={seuls} onChange={setSeuls} />
                  <Liste libelle="Statut" valeur={statut} onChange={setStatut} options={[{ valeur: "ajustifier", libelle: "À justifier" }, { valeur: "justifie", libelle: "Justifié" }, { valeur: "suivre", libelle: "À suivre" }]} />
                  <Bouton taille="petit" variante="principal" onClick={fermer}>Appliquer</Bouton>
                </div>
              )}
            </Carte>
            <Carte libelle="Affichage" essai="carte-demo-icone" declencheur={<BoutonIcone icone="oeil" libelle="Affichage" data-essai="ouvrir-carte-icone" />}>
              <Bascule libelle="Vue fidèle" active={!seuls} onChange={(v) => setSeuls(!v)} />
            </Carte>
          </div>
        </Exemple>
        <Exemple titre="Carte au survol" note="Elle reste ouverte quand la souris y entre." rang={1}>
          <Bulle libelle="Écart sur le coût validé" placement="bottom-start" contenu={<div className="galerie-carte"><small>Coût validé · lot 1.3.1</small><b className="chiffres">2 010 k€</b><span>Septembre : <span className="chiffres">1 890 k€</span></span><Tendance sens="hausse" lecture="defavorable" valeur="+120 k€ (+6,3 %)" forme="pastille" /><Bouton taille="petit" icone="commentaireAjout">Commenter</Bouton></div>}>
            <button type="button" className="galerie-lien" data-essai="declencheur-bulle">Survoler l'écart du lot 1.3.1</button>
          </Bulle>
        </Exemple>
        <Exemple titre="Carte glissante" note="D'une cellule à la voisine, la carte glisse au lieu de se fermer et de se rouvrir." large rang={2}>
          <div className="galerie-grille-cellules" data-essai="grille-bulle">
            {CELLULES.map(([p, c], i) => (
              <div key={i} className={`galerie-cellule chiffres${p !== c ? " modifiee" : ""}`} data-cellule={i} onPointerEnter={(evenement) => { if (p !== c) { setCellule(i); setAncre(evenement.currentTarget); } }}>{formaterNombre(p)}</div>
            ))}
          </div>
          <BulleAncree ancre={ancre} onFermer={fermerBulle} placement="top-start" libelle="Mini-carte de la cellule">
            <div className="galerie-carte">
              <small>Cellule {cellule + 1} · Coût validé (k€)</small>
              <b className="chiffres">{formaterNombre(principale)}</b>
              <span>Version comparée : <span className="chiffres">{formaterNombre(comparee)}</span></span>
              <Tendance sens={ecart > 0 ? "hausse" : "baisse"} lecture={ecart > 0 ? "defavorable" : "favorable"} valeur={formaterNombre(ecart, { signe: true, unite: "k€" })} forme="pastille" />
              <Pastille ton="avertissement">À justifier</Pastille>
            </div>
          </BulleAncree>
        </Exemple>
        <Exemple titre="Tiroir" note="Repli en rail ; poignée à la souris ou ← → au clavier ; largeur retenue." large rang={3}>
          <div className="galerie-cadre-tiroir" data-essai="cadre-tiroir">
            <Tiroir cle="galerie.tiroir" titre="Écarts" largeurDefaut={300} min={220} max={480} actions={<BoutonIcone icone="filtre" libelle="Filtrer les écarts" />} rail={<><BoutonIcone icone="commentaire" libelle="Commentaires" placementInfobulle="right" /><BoutonIcone icone="filtre" libelle="Filtrer les écarts" placementInfobulle="right" /></>}>
              <ul className="galerie-ecarts">
                {CELLULES.filter(([p, c]) => p !== c).map(([p, c], i) => (
                  <li key={i}>
                    <span>Lot 1.{i + 2}.{i + 1}</span>
                    <Tendance sens={p > c ? "hausse" : "baisse"} lecture={p > c ? "defavorable" : "favorable"} valeur={formaterNombre(p - c, { signe: true })} />
                  </li>
                ))}
              </ul>
            </Tiroir>
            <div className="galerie-cadre-centre">Tableau</div>
          </div>
        </Exemple>
      </Section>
    </>
  );
}

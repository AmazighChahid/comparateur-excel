// Galerie du système d'interface (#galerie) : chaque composant dans chaque état, sommaire qui suit la lecture, en-tête figé qui prend une ombre au défilement.
import { motion } from "motion/react";
import { useRef, useState } from "react";
import "./galerie/galerie.css";
import { Controles } from "./galerie/Controles";
import { Couches } from "./galerie/Couches";
import { BoutonHabillage } from "./galerie/Exemple";
import { Fondations } from "./galerie/Fondations";
import { Retours } from "./galerie/Retours";
import { Fenetre } from "./Fenetre";
import { Icone, type NomIcone } from "./icones";
import { transitionFerme, useMouvementReduit } from "./mouvement";
import { useRaccourci } from "./raccourci";
import { Touche } from "./Touche";

const SOMMAIRE: Array<{ id: string; libelle: string; icone: NomIcone }> = [
  { id: "fondations", libelle: "Fondations", icone: "reglages" },
  { id: "boutons", libelle: "Boutons", icone: "commande" },
  { id: "champs", libelle: "Champs et listes", icone: "texte" },
  { id: "choix", libelle: "Choix et onglets", icone: "colonnes" },
  { id: "menus", libelle: "Menus", icone: "menu" },
  { id: "couches", libelle: "Fenêtre, tiroir, cartes", icone: "panneauGauche" },
  { id: "retours", libelle: "Retours", icone: "succes" },
  { id: "chargement", libelle: "Chargement", icone: "horloge" },
  { id: "vides", libelle: "États vides", icone: "dossier" },
  { id: "transitions", libelle: "Étapes et transitions", icone: "suivant" },
];
const RACCOURCIS: Array<[string, string]> = [["?", "Afficher cette feuille"], ["Échap", "Fermer la couche du dessus"], ["Tab", "Passer au contrôle suivant"], ["↑ ↓", "Parcourir une liste ou un menu"], ["→ ←", "Ouvrir ou fermer un sous-menu ; changer d'onglet"], ["Maj+F10", "Menu contextuel de l'élément actif"], ["Suppr", "Fermer l'onglet actif"]];

export function Galerie() {
  const [visible, setVisible] = useState(SOMMAIRE[0].id);
  const [defile, setDefile] = useState(false);
  const [aide, setAide] = useState(false);
  const reduit = useMouvementReduit();
  const feuille = useRef<HTMLDListElement>(null);
  useRaccourci("?", () => setAide(true));
  // Section lue : la dernière dont le haut a passé le premier tiers de la zone de lecture.
  const suivre = (zone: HTMLElement) => {
    setDefile(zone.scrollTop > 4);
    const seuil = zone.getBoundingClientRect().top + zone.clientHeight / 3;
    const lue = SOMMAIRE.filter(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= seuil).at(-1);
    setVisible(lue ? lue.id : SOMMAIRE[0].id);
  };
  const aller = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: reduit ? "instant" : "smooth", block: "start" });
  };
  return (
    <div className="galerie">
      <nav className="galerie-sommaire" aria-label="Sommaire de la galerie">
        <div className="galerie-marque">
          <span className="galerie-logo"><Icone nom="comparer" taille={18} /></span>
          <div>
            <b>Comparateur Excel</b>
            <small>Système d'interface</small>
          </div>
        </div>
        <ul>
          {SOMMAIRE.map((entree) => (
            <li key={entree.id}>
              <a href={`#${entree.id}`} className={visible === entree.id ? "actif" : undefined} aria-current={visible === entree.id ? "true" : undefined} onClick={(evenement) => { evenement.preventDefault(); aller(entree.id); }}>
                {visible === entree.id && <motion.span layoutId="galerie-sommaire" className="galerie-sommaire-pastille" transition={transitionFerme} />}
                <Icone nom={entree.icone} taille={16} />
                <span>{entree.libelle}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="galerie-pied">Appuyez sur <Touche raccourci="?" /> pour les raccourcis.</p>
      </nav>
      <main className="galerie-corps" onScroll={(evenement) => suivre(evenement.currentTarget)}>
        <header className={`galerie-entete${defile ? " defile" : ""}`}>
          <div>
            <h1>Système d'interface</h1>
            <p>Jetons, composants et mouvement communs à tous les écrans du Comparateur.</p>
          </div>
          <BoutonHabillage />
        </header>
        <div className="galerie-contenu">
          <Fondations />
          <Controles />
          <Couches />
          <Retours />
        </div>
      </main>
      <Fenetre ouverte={aide} onFermer={() => setAide(false)} titre="Raccourcis clavier" largeur={460} focusInitial={feuille}>
        <dl ref={feuille} className="galerie-raccourcis" tabIndex={-1}>
          {RACCOURCIS.map(([touches, action]) => (
            <div key={touches}>
              <dt><Touche raccourci={touches} /></dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </Fenetre>
    </div>
  );
}

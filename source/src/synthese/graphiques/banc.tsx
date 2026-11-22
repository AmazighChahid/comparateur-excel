// Banc d'essai des graphiques : chaque graphique sur des données de démonstration, avec de quoi changer les données, la taille du conteneur et vider.
import { useState, type ReactNode } from "react";
import { formater } from "../../formats";
import "./banc.css";
import { Barres, BarresEcart, Courbe, Etincelle, Pont, type Categorie, type Ton } from "./index";

// banc.html pose encore data-theme ; l'habillage clair de theme.css se lit sur data-habillage.
if (location.search.includes("clair")) document.documentElement.dataset.habillage = "clair";

const heures = (n: number) => formater(n, '#,##0" h"');
const keuros = (n: number) => formater(n, '#,##0" k€"');

interface Jeu { charge: [string, number, number | null][]; lots: [string, number][]; ecarts: [string, number, Ton][]; pont: { depart: number; pas: [string, number, Ton][] }; versions: [string, ...number[]][]; etincelles: number[][] }

const jeux: Jeu[] = [
  {
    charge: [["Études", 1240, 1310], ["Approvisionnement", 860, 790], ["Génie civil", 2150, 2480], ["Montage", 1720, 1650], ["Essais", 640, 710], ["Mise en service", 420, null]],
    lots: [["Ingénierie de détail des installations électriques", 1840], ["Coordination des sous-traitants de génie civil", 1260], ["Gestion documentaire et plans conformes", 620], ["Essais et mise en service", 940], ["Pilotage", 380]],
    ecarts: [["Études", 70, "defavorable"], ["Approvisionnement", -70, "favorable"], ["Génie civil", 330, "defavorable"], ["Montage", -70, "favorable"], ["Essais", 70, "defavorable"], ["Pilotage", 0, "neutre"]],
    pont: { depart: 4820, pas: [["Révision des quantités", 410, "defavorable"], ["Aléas chantier", 265, "defavorable"], ["Économies achats", -190, "favorable"], ["Report d'un lot", -320, "neutre"], ["Avenant client", 150, "defavorable"]] },
    versions: [["V1", 4200, 3900, 300], ["V2", 4460, 4120, 1100], ["V3", 4820, 4380, 1900], ["V4", 5135, 4900, 2850], ["V5", 5020, 5110, 3600], ["V6", 5240, 5180, 4400]],
    etincelles: [[12, 14, 13, 17, 19, 18, 22], [40, 38, 35, 36, 31, 29, 27], [8, 8.5, 8.2, 8.4, 8.3, 8.6, 8.5]],
  },
  {
    charge: [["Études", 1320, 1290], ["Approvisionnement", 910, 960], ["Génie civil", 2050, 2210], ["Montage", 1880, 1930], ["Documentation", 300, 380], ["Mise en service", 520, 260]],
    lots: [["Ingénierie de détail des installations électriques", 1520], ["Coordination des sous-traitants de génie civil", 1490], ["Gestion documentaire et plans conformes", 880], ["Essais et mise en service", 610], ["Pilotage", 450]],
    ecarts: [["Études", -30, "favorable"], ["Approvisionnement", 50, "defavorable"], ["Génie civil", 160, "defavorable"], ["Montage", 50, "defavorable"], ["Documentation", 80, "defavorable"], ["Pilotage", -15, "favorable"]],
    pont: { depart: 5135, pas: [["Révision des quantités", 180, "defavorable"], ["Aléas chantier", 420, "defavorable"], ["Économies achats", -260, "favorable"], ["Avenant client", -95, "favorable"]] },
    versions: [["V1", 4200, 3900, 300], ["V2", 4460, 4120, 1100], ["V3", 4820, 4380, 1900], ["V4", 5135, 4900, 2850], ["V5", 5020, 5110, 3600], ["V6", 5240, 5180, 4400], ["V7", 5380, 5460, 5050]],
    etincelles: [[14, 13, 17, 19, 18, 22, 25, 24], [38, 35, 36, 31, 29, 27, 28, 24], [8.5, 8.2, 8.4, 8.3, 8.6, 8.5, 8.4, 8.6]],
  },
];

const tons = ["favorable", "defavorable", "neutre"] as const;

function Carte({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="banc-carte">
      <h3>{titre}</h3>
      <div className="banc-trace">{children}</div>
    </section>
  );
}

export default function Banc() {
  const [jeu, setJeu] = useState(0);
  const [etroit, setEtroit] = useState(false);
  const [vide, setVide] = useState(false);
  const d = jeux[jeu];
  const charge: Categorie[] = vide ? [] : d.charge.map(([libelle, prevue, reelle]) => ({ libelle, valeurs: [prevue, reelle] }));
  const versions: Categorie[] = vide ? [] : d.versions.map(([libelle, ...valeurs]) => ({ libelle, valeurs }));
  const pont = d.pont;
  const total = pont.pas.reduce((s, p) => s + p[1], pont.depart);
  return (
    <div className="banc">
      <header className="banc-entete">
        <h1>Graphiques</h1>
        <div className="banc-actions">
          <button data-action="donnees" onClick={() => setJeu((j) => 1 - j)}>Changer les données</button>
          <button data-action="taille" onClick={() => setEtroit((e) => !e)}>{etroit ? "Conteneur large" : "Conteneur étroit"}</button>
          <button data-action="vide" onClick={() => setVide((v) => !v)}>{vide ? "Remplir" : "Vider"}</button>
        </div>
      </header>
      <main className={`banc-grille${etroit ? " etroit" : ""}`}>
        <Carte titre="Charge par lot, prévue et réelle">
          <Barres series={[{ nom: "Prévue" }, { nom: "Réelle" }]} categories={charge} format={heures} />
        </Carte>
        <Carte titre="Charge par activité">
          <Barres series={[{ nom: "Charge" }]} categories={vide ? [] : d.lots.map(([libelle, v]) => ({ libelle, valeurs: [v] }))} format={heures} horizontal />
        </Carte>
        <Carte titre="Écarts de charge par lot">
          <BarresEcart ecarts={vide ? [] : d.ecarts.map(([libelle, delta, ton]) => ({ libelle, delta, ton }))} format={heures} />
        </Carte>
        <Carte titre={`Budget\u00a0: de V${jeu + 3} à V${jeu + 4}`}>
          <Pont depart={{ libelle: `Budget V${jeu + 3}`, valeur: pont.depart }} arrivee={{ libelle: `Budget V${jeu + 4}`, valeur: total }} pas={pont.pas.map(([libelle, delta, ton]) => ({ libelle, delta, ton }))} format={keuros} />
        </Carte>
        <Carte titre="Le même pont, échelle resserrée">
          <Pont depart={{ libelle: `Budget V${jeu + 3}`, valeur: pont.depart }} arrivee={{ libelle: `Budget V${jeu + 4}`, valeur: total }} pas={pont.pas.map(([libelle, delta, ton]) => ({ libelle, delta, ton }))} format={keuros} resserre />
        </Carte>
        <Carte titre="Budget, engagé et facturé par version">
          <Courbe series={[{ nom: "Budget" }, { nom: "Engagé" }, { nom: "Facturé" }]} points={versions} format={keuros} aire />
        </Carte>
        <Carte titre="Facturé par version">
          <Courbe series={[{ nom: "Facturé" }]} points={versions.map((c) => ({ libelle: c.libelle, valeurs: [c.valeurs[2]] }))} format={keuros} />
        </Carte>
        <Carte titre="Tendances">
          <div className="banc-etincelles">
            {d.etincelles.map((valeurs, i) => (
              <div key={i} className="banc-indicateur">
                <span>{["Avancement", "Reste à faire", "Écart moyen"][i]}</span>
                <Etincelle valeurs={vide ? [] : valeurs} ton={tons[i]} largeur={120} />
              </div>
            ))}
            <div className="banc-indicateur large">
              <span>Pleine largeur, avec un trou</span>
              <Etincelle valeurs={vide ? [] : [3, 5, null, 6, 9, 8, 11]} hauteur={40} />
            </div>
          </div>
        </Carte>
        <Carte titre="Une seule valeur">
          <div className="banc-paire">
            <Barres series={[{ nom: "Charge" }]} categories={vide ? [] : [{ libelle: "Génie civil", valeurs: [d.charge[2][1]] }]} format={heures} />
            <Courbe series={[{ nom: "Budget" }]} points={vide ? [] : [{ libelle: "V1", valeurs: [4200] }]} format={keuros} />
          </div>
        </Carte>
        <Carte titre="Écarts négatifs, sans écart">
          <div className="banc-paire">
            <BarresEcart ecarts={vide ? [] : [{ libelle: "Achats", delta: -1250, ton: "favorable" }, { libelle: "Main-d'œuvre", delta: -480, ton: "favorable" }, { libelle: "Frais", delta: 0, ton: "neutre" }]} format={keuros} />
            <Etincelle valeurs={vide ? [] : [7]} hauteur={40} />
          </div>
        </Carte>
      </main>
    </div>
  );
}

// Galerie, contrôles : boutons, barre d'outils, champs, listes, interrupteurs, choix segmentés, onglets.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Bouton, BoutonIcone, type EtatBouton } from "../Bouton";
import { Champ, ChampNombre } from "../Champs";
import { Bascule, Segmente } from "../Choix";
import { Erreur } from "../Erreur";
import { Liste, ListeRecherche } from "../Listes";
import { apparition } from "../mouvement";
import { useDire } from "../Messages";
import { Onglets, type Onglet } from "../Onglets";
import { Exemple, Rangee, Section } from "./Exemple";

const SENS = [
  { valeur: "baisse", libelle: "Baisse favorable", detail: "Coût, CAT, risque, provision", icone: "baisse" as const },
  { valeur: "hausse", libelle: "Hausse favorable", detail: "Avancement, marge, qualité", icone: "hausse" as const },
  { valeur: "tot", libelle: "Plus tôt favorable", detail: "Fin, échéance, jalon", icone: "plusTot" as const },
  { valeur: "neutre", libelle: "Neutre", detail: "Tendance neutre", icone: "egal" as const },
];
const COLONNES = ["Code WBS", "Libellé du lot", "Pilote du lot", "Budget initial (k€)", "Coût validé (k€)", "Reste à engager (k€)", "CAT (k€)", "Écart CAT (k€)", "Avancement (%)", "Date de fin prévue", "Statut", "Commentaire"].map((nom, i) => ({ valeur: `c${i}`, libelle: nom, detail: i === 0 ? "Texte · 48 valeurs uniques" : i < 3 ? "Texte" : i === 9 ? "Date" : i === 10 ? "Catégorie · 4 valeurs" : i === 11 ? "Texte long" : "Nombre" }));

/** Bouton qui simule une action : chargement, puis réussite ou refus. */
function BoutonAction({ issue, children }: { issue: "succes" | "refus"; children: string }) {
  const [etat, setEtat] = useState<EtatBouton>("repos");
  const lancer = () => {
    setEtat("chargement");
    window.setTimeout(() => setEtat(issue), 900);
    window.setTimeout(() => setEtat("repos"), 2600);
  };
  return <Bouton variante={issue === "succes" ? "principal" : "secondaire"} icone={issue === "succes" ? "enregistrer" : "televerser"} etat={etat} data-essai={`action-${issue}`} onClick={lancer}>{children}</Bouton>;
}

export function Controles() {
  const dire = useDire();
  const [libelleVersion, setLibelleVersion] = useState("");
  const [recherche, setRecherche] = useState("T_CAT");
  const [commentaire, setCommentaire] = useState("Écart dû au décalage de la livraison du lot 3.");
  const [seuil, setSeuil] = useState<number | null>(25);
  const [taux, setTaux] = useState<number | null>(12.5);
  const [sens, setSens] = useState<string | null>("baisse");
  const [pivot, setPivot] = useState<string | null>("c0");
  const [ecartsSeuls, setEcartsSeuls] = useState(true);
  const [encart, setEncart] = useState(false);
  const [supprimees, setSupprimees] = useState(false);
  const [vue, setVue] = useState("tableau");
  const [filtre, setFiltre] = useState("tous");
  const [commentaires, setCommentaires] = useState(true);
  const [onglets, setOnglets] = useState<Onglet[]>([{ id: "cat", libelle: "T_CAT", icone: "tableau", compte: 14, fermable: true }, { id: "risques", libelle: "T_Risques", icone: "tableau", compte: 6, fermable: true }, { id: "provisions", libelle: "T_Provisions", icone: "tableau", compte: 3, fermable: true }]);
  const [onglet, setOnglet] = useState("cat");
  const [mois, setMois] = useState("oct");
  const [unite, setUnite] = useState("semaine");
  const fermerOnglet = (id: string) => {
    const reste = onglets.filter((o) => o.id !== id);
    setOnglets(reste);
    if (id === onglet && reste[0]) setOnglet(reste[0].id);
    dire(`Comparaison ${onglets.find((o) => o.id === id)?.libelle} retirée`, { action: { libelle: "Annuler", executer: () => setOnglets(onglets) } });
  };
  const ajouterOnglet = () => {
    const id = `t${onglets.length + 1}`;
    setOnglets([...onglets, { id, libelle: `Tableau ${onglets.length + 1}`, icone: "tableau", fermable: true }]);
    setOnglet(id);
  };
  return (
    <>
      <Section id="boutons" titre="Boutons" texte="Une action principale par écran ; l'orange du signal reste rare. Appui : échelle 0,97 ; survol : léger soulèvement.">
        <Exemple titre="Variantes" rang={0}>
          <Rangee>
            <Bouton variante="principal" icone="plus">Nouvelle revue</Bouton>
            <Bouton icone="dossierOuvert">Ouvrir</Bouton>
            <Bouton variante="discret" icone="filtre">Filtrer</Bouton>
            <Bouton variante="danger" icone="supprimer">Retirer</Bouton>
            <Bouton variante="marque" icone="presenter" data-essai="bouton-marque">Présenter</Bouton>
          </Rangee>
        </Exemple>
        <Exemple titre="Tailles et raccourci" rang={1}>
          <Rangee>
            <Bouton taille="petit" icone="plus">Petit</Bouton>
            <Bouton taille="moyen" icone="plus">Moyen</Bouton>
            <Bouton taille="grand" icone="plus">Grand</Bouton>
            <Bouton variante="principal" icone="enregistrer" raccourci="Ctrl+S">Enregistrer</Bouton>
          </Rangee>
        </Exemple>
        <Exemple titre="États" note="La coche se trace à la réussite ; le refus secoue le bouton." rang={2}>
          <Rangee>
            <BoutonAction issue="succes">Enregistrer</BoutonAction>
            <BoutonAction issue="refus">Écrire dans le classeur</BoutonAction>
            <Bouton etat="chargement">Lecture</Bouton>
            <Bouton disabled icone="exporter">Exporter</Bouton>
          </Rangee>
        </Exemple>
        <Exemple titre="Barre d'outils" note="Infobulle après un court délai, puis immédiate d'un bouton au voisin ; raccourci rappelé." rang={3}>
          <div className="galerie-barre" role="toolbar" aria-label="Outils du tableau" data-essai="barre">
            <BoutonIcone icone="annuler" libelle="Annuler" raccourci="Ctrl+Z" />
            <BoutonIcone icone="retablir" libelle="Rétablir" raccourci="Ctrl+Y" />
            <span className="galerie-barre-filet" />
            <BoutonIcone icone="recherche" libelle="Rechercher" raccourci="Ctrl+F" />
            <BoutonIcone icone="filtre" libelle="Écarts seulement" actif={ecartsSeuls} onClick={() => setEcartsSeuls(!ecartsSeuls)} />
            <BoutonIcone icone="commentaire" libelle="Afficher les commentaires" actif={commentaires} onClick={() => setCommentaires(!commentaires)} />
            <BoutonIcone icone="colonnes" libelle="Colonnes" />
            <span className="galerie-barre-filet" />
            <BoutonIcone icone="pleinEcran" libelle="Présenter" raccourci="F5" variante="secondaire" />
            <BoutonIcone icone="enregistrer" libelle="Enregistrer" raccourci="Ctrl+S" variante="principal" />
          </div>
        </Exemple>
      </Section>

      <Section id="champs" titre="Champs et listes" texte="Libellé au-dessus, aide dessous ; l'erreur prend la place de l'aide et secoue le champ. Listes au clavier : flèches, frappe directe, Entrée, Échap.">
        <Exemple titre="Texte" rang={0}>
          <Champ libelle="Libellé de la version" aide="Affiché dans la mini-carte et l'historique." placeholder="Octobre 2026" valeur={libelleVersion} onChange={setLibelleVersion} erreur={libelleVersion.length > 0 && libelleVersion.trim().length < 3 ? "Trois caractères au moins" : null} />
          <Champ libelle="Rechercher dans le tableau" libelleMasque type="recherche" icone="recherche" placeholder="Rechercher" valeur={recherche} onChange={setRecherche} suffixe={recherche ? "3 résultats" : undefined} />
          <Champ libelle="Classeur" valeur="Suivi_cout_2026-10.xlsx" onChange={() => undefined} desactive aide="Lecture seule pendant l'enregistrement." />
        </Exemple>
        <Exemple titre="Texte long et nombres" rang={1}>
          <Champ libelle="Commentaire" multiligne valeur={commentaire} onChange={setCommentaire} />
          <Rangee>
            <ChampNombre libelle="Seuil de matérialité" unite="k€" min={0} max={1000} pas={5} valeur={seuil} onChange={setSeuil} aide="↑ ↓ pour ajuster, Maj pour ×10." />
            <ChampNombre libelle="Seuil relatif" unite="%" decimales={1} min={0} max={100} pas={0.5} valeur={taux} onChange={setTaux} />
          </Rangee>
        </Exemple>
        <Exemple titre="Listes" rang={2}>
          <Liste libelle="Sens favorable" options={SENS} valeur={sens} onChange={setSens} aide="Colore la tendance de la colonne." />
          <ListeRecherche libelle="Colonne pivot" options={COLONNES} valeur={pivot} onChange={setPivot} placeholder="Chercher une colonne" />
          <Liste libelle="Version comparée" options={[]} valeur={null} onChange={() => undefined} desactive placeholder="Aucun classeur dans le dossier" />
        </Exemple>
      </Section>

      <Section id="choix" titre="Choix et onglets" texte="La pastille et le trait glissent vers le choix ; le bouton de l'interrupteur rebondit.">
        <AnimatePresence>
          {encart && (
            <motion.div key="encart" className="galerie-exemple large" variants={apparition} initial="cache" animate="visible" exit="sortie">
              <Erreur titre="Encart inséré au-dessus des choix" message="Bascules, pastilles et onglets descendent avec la page, sans s'animer : seul un changement de choix les fait glisser." onFermer={() => setEncart(false)} />
            </motion.div>
          )}
        </AnimatePresence>
        {/* Carte sans mouvement d'entrée : ses choix n'ont aucun ancêtre animé qui se déplace avec eux, comme dans une barre d'outils de l'application. */}
        <article className="galerie-exemple large" data-essai="sous-encart">
          <h3>Sous l'encart</h3>
          <div className="galerie-rangee">
            <Bascule libelle="Écarts seulement" active={ecartsSeuls} onChange={setEcartsSeuls} />
            <Segmente libelle="Vue sous l'encart" valeur={vue} onChange={setVue} options={[{ valeur: "tableau", libelle: "Tableau", icone: "tableau" }, { valeur: "synthese", libelle: "Synthèse", icone: "tableauDeBord" }]} />
            <Onglets libelle="Versions sous l'encart" forme="pastille" onglets={[{ id: "sept", libelle: "Septembre" }, { id: "oct", libelle: "Octobre" }, { id: "nov", libelle: "Novembre" }]} valeur={mois} onChange={setMois} />
            <Onglets libelle="Comparaisons sous l'encart" onglets={onglets.map(({ id, libelle }) => ({ id, libelle }))} valeur={onglet} onChange={setOnglet} />
          </div>
        </article>
        <Exemple titre="Interrupteurs" rang={0}>
          <Bascule libelle="Écarts seulement" active={ecartsSeuls} onChange={setEcartsSeuls} />
          <Bascule libelle="Lignes supprimées" aide="Grisées à leur place d'origine." active={supprimees} onChange={setSupprimees} />
          <Bascule libelle="Écriture dans le classeur" aide="Autorisez d'abord l'écriture sur le dossier." active={false} onChange={() => undefined} desactive />
          <Bouton taille="petit" icone="plus" data-essai="encart-choix" onClick={() => setEncart(!encart)}>{encart ? "Retirer l'encart" : "Ouvrir un encart au-dessus"}</Bouton>
        </Exemple>
        <Exemple titre="Choix segmentés" rang={1}>
          <Segmente libelle="Vue" valeur={vue} onChange={setVue} options={[{ valeur: "tableau", libelle: "Tableau", icone: "tableau" }, { valeur: "synthese", libelle: "Synthèse", icone: "tableauDeBord" }]} />
          <Segmente libelle="Filtre des écarts" valeur={filtre} onChange={setFiltre} options={[{ valeur: "tous", libelle: "Tous", compte: 23 }, { valeur: "ajustifier", libelle: "À justifier", compte: 9 }, { valeur: "justifies", libelle: "Justifiés", compte: 14 }]} />
          <Segmente libelle="Unité" taille="petit" valeur={unite} onChange={setUnite} options={[{ valeur: "jour", libelle: "Jours" }, { valeur: "semaine", libelle: "Semaines" }, { valeur: "mois", libelle: "Mois" }]} />
        </Exemple>
        <Exemple titre="Onglets" note="Fermables (croix, clic du milieu, Suppr), ajout, clic droit ; flèches pour passer de l'un à l'autre." large rang={2}>
          <Onglets libelle="Comparaisons" onglets={onglets} valeur={onglet} onChange={setOnglet} onFermer={fermerOnglet} onAjouter={ajouterOnglet} libelleAjout="Ajouter une comparaison" menu={(id) => [{ libelle: "Renommer", icone: "modifier", action: () => dire("Renommer : à brancher") }, { libelle: "Dupliquer", icone: "copier", action: () => dire("Dupliquer : à brancher") }, { type: "separateur" }, { libelle: "Retirer la comparaison", icone: "supprimer", danger: true, raccourci: "Suppr", action: () => fermerOnglet(id) }]} />
          <Onglets libelle="Versions" forme="pastille" onglets={[{ id: "sept", libelle: "Septembre" }, { id: "oct", libelle: "Octobre" }, { id: "nov", libelle: "Novembre" }]} valeur={mois} onChange={setMois} />
        </Exemple>
      </Section>
    </>
  );
}

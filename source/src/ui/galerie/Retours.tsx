// Galerie, retours : pastilles, tendances, compteurs, messages, erreur, chargement, états vides, fil d'étapes et transitions de vue.
import { useState } from "react";
import { Bouton } from "../Bouton";
import { Anneau, Progression, Squelette } from "../Chargement";
import { Erreur } from "../Erreur";
import { Etapes } from "../Etapes";
import { useDire } from "../Messages";
import { transitionDeVue } from "../mouvement";
import { Compteur, Pastille, Tendance, type Lecture, type Sens } from "../Retours";
import { Vide, type Illustration } from "../Vide";
import { BoutonHabillage, Exemple, Rangee, Section } from "./Exemple";

const SENS: Array<[Sens, Lecture, string]> = [["hausse", "defavorable", "+12,4 %"], ["baisse", "favorable", "−84 k€"], ["hausse", "favorable", "+7 pts"], ["plusTard", "defavorable", "+12 j"], ["plusTot", "favorable", "−5 j"], ["egal", "neutre", "0"]];
const ETAPES_LECTURE = ["Ouverture de Suivi_cout_2026-10.xlsx…", "Lecture de T_CAT…", "Lecture de T_Risques…", "Comparaison avec septembre…", "Revue prête"];
const VIDES: Array<[Illustration, string, string, string]> = [
  ["dossier", "Aucun dossier ouvert", "Choisissez le dossier qui contient vos classeurs de suivi.", "Choisir le dossier"],
  ["tableau", "Aucun tableau dans ce classeur", "L'outil lit les tableaux structurés d'Excel (Insertion › Tableau).", "Choisir un autre classeur"],
  ["recherche", "Aucun écart trouvé", "Aucun écart ne contient « provision ». Essayez un autre mot.", "Effacer la recherche"],
  ["commentaire", "Aucun commentaire", "Survolez un écart, puis écrivez sa justification dans la carte.", "Voir les écarts"],
  ["widgets", "Synthèse vide", "Glissez un indicateur ou un graphique depuis la palette.", "Ajouter un widget"],
  ["comparaison", "Aucune version comparée", "Ajoutez un classeur à comparer à la table principale.", "Ajouter une version"],
];
const MONTAGE = [{ id: "principale", libelle: "Table principale", detail: "T_CAT · octobre" }, { id: "comparee", libelle: "Version comparée", detail: "Septembre" }, { id: "colonnes", libelle: "Colonnes", detail: "12 sur 13" }, { id: "pivot", libelle: "Pivot", detail: "Code WBS" }];

export function Retours() {
  const dire = useDire();
  const [total, setTotal] = useState(18450);
  const [erreur, setErreur] = useState(true);
  const [etape, setEtape] = useState<number | null>(null);
  const [anneau, setAnneau] = useState(0.42);
  const [rang, setRang] = useState(1);
  const lireRevue = () => ETAPES_LECTURE.forEach((_, i) => window.setTimeout(() => setEtape(i), i * 700));
  const aller = (suivant: number) => transitionDeVue(() => setRang(suivant), suivant > rang ? "avant" : "arriere");
  return (
    <>
      <Section id="retours" titre="Retours" texte="Tons lus par la forme, le signe et la couleur ; nombres qui défilent ; messages avec « Annuler » ; erreurs posées à leur place.">
        <Exemple titre="Pastilles" rang={0}>
          <Rangee>
            <Pastille ton="favorable">Justifié</Pastille>
            <Pastille ton="avertissement">À justifier</Pastille>
            <Pastille ton="defavorable">Au-dessus du seuil</Pastille>
            <Pastille ton="neutre">Hors seuil</Pastille>
            <Pastille ton="info">À suivre</Pastille>
            <Pastille ton="accent">Principale</Pastille>
            <Pastille icone="classeur">Septembre</Pastille>
          </Rangee>
        </Exemple>
        <Exemple titre="Tendances" rang={1}>
          <Rangee>{SENS.map(([sens, lecture, valeur], i) => <Tendance key={i} sens={sens} lecture={lecture} valeur={valeur} />)}</Rangee>
          <Rangee>{SENS.map(([sens, lecture, valeur], i) => <Tendance key={i} sens={sens} lecture={lecture} valeur={valeur} forme="pastille" />)}</Rangee>
        </Exemple>
        <Exemple titre="Compteurs" note="Le nombre défile vers sa nouvelle valeur ; espace insécable des milliers." rang={2}>
          <div className="galerie-compteurs">
            <div><small>Coût à terminaison</small><b><Compteur valeur={total} unite="k€" /></b></div>
            <div><small>Écart</small><b><Compteur valeur={total - 18450} signe unite="k€" /></b></div>
          </div>
          <Rangee>
            <Bouton taille="petit" icone="plus" data-essai="compteur-plus" onClick={() => setTotal(total + 1250)}>1 250 k€</Bouton>
            <Bouton taille="petit" icone="moins" onClick={() => setTotal(total - 3120)}>3 120 k€</Bouton>
          </Rangee>
        </Exemple>
        <Exemple titre="Messages" note="Empilés, suspendus au survol ; une suppression offre « Annuler »." rang={3}>
          <Rangee>
            <Bouton taille="petit" data-essai="message-succes" onClick={() => dire("Revue enregistrée dans Suivi_cout_2026-10.xlsx", { ton: "succes" })}>Réussite</Bouton>
            <Bouton taille="petit" data-essai="message-annuler" onClick={() => dire("Commentaire supprimé", { action: { libelle: "Annuler", executer: () => dire("Commentaire rendu", { ton: "succes" }) } })}>Suppression</Bouton>
            <Bouton taille="petit" onClick={() => dire("Le classeur a changé depuis sa lecture : tableaux relus.", { ton: "avertissement" })}>Avertissement</Bouton>
            <Bouton taille="petit" data-essai="message-erreur" onClick={() => dire("Écriture refusée : le classeur est ouvert dans Excel.", { ton: "erreur" })}>Erreur</Bouton>
          </Rangee>
        </Exemple>
        <Exemple titre="Erreur à sa place" note="Elle reste jusqu'à ce qu'on la ferme ; le détail brut se déplie." large rang={4}>
          {erreur ? <Erreur titre="Enregistrement impossible" message="Le classeur Suivi_cout_2026-10.xlsx est ouvert dans Excel. Fermez-le, puis réessayez : la revue reste gardée en brouillon." detail={"NotReadableError: The requested file could not be read, typically due to permission problems that have occurred after a reference to a file was acquired.\n    at FileSystemFileHandle.createWritable (fichiers/poignee.ts:88)"} action={{ libelle: "Réessayer", executer: () => dire("Nouvelle tentative…") }} onFermer={() => setErreur(false)} /> : <Bouton taille="petit" icone="actualiser" onClick={() => setErreur(true)}>Rejouer l'erreur</Bouton>}
        </Exemple>
      </Section>

      <Section id="chargement" titre="Chargement" texte="Squelettes à la forme du contenu, étape réelle nommée ; jamais de roue seule.">
        <Exemple titre="Squelette d'un tableau" rang={0}>
          <div className="galerie-squelette" aria-busy="true" aria-label="Lecture du tableau">
            <Squelette hauteur={28} forme="bloc" />
            {[0, 1, 2, 3, 4].map((i) => <div key={i} className="galerie-squelette-ligne"><Squelette largeur="18%" /><Squelette largeur="46%" /><Squelette largeur="14%" /><Squelette largeur="12%" /></div>)}
          </div>
        </Exemple>
        <Exemple titre="Avancement" rang={1}>
          <Progression valeur={etape === null ? 0 : etape / (ETAPES_LECTURE.length - 1)} libelle={etape === null ? "Prête à lire" : ETAPES_LECTURE[etape]} detail="3 classeurs, 5 tableaux" />
          <Progression valeur={null} libelle="Recherche des classeurs du dossier…" />
          <Bouton taille="petit" icone="dossierOuvert" data-essai="lancer-lecture" onClick={lireRevue}>Lancer la lecture</Bouton>
        </Exemple>
        <Exemple titre="Anneaux" rang={2}>
          <Rangee>
            <Anneau valeur={anneau} libelle="Écarts justifiés" taille={72} />
            <Anneau valeur={0.8} libelle="Lecture" ton="favorable" />
            <Anneau valeur={0.15} libelle="Seuil" ton="defavorable" taille={48} epaisseur={5} />
            <Bouton taille="petit" icone="actualiser" data-essai="anneau" onClick={() => setAnneau(anneau > 0.5 ? 0.23 : 0.86)}>Changer</Bouton>
          </Rangee>
        </Exemple>
      </Section>

      <Section id="vides" titre="États vides" texte="Ce qu'il faut faire, et le bouton pour le faire ; l'illustration se dessine.">
        {VIDES.map(([illustration, titre, texte, action], i) => (
          <Exemple key={illustration} titre={illustration} rang={i}>
            <Vide compact illustration={illustration} titre={titre} texte={texte} action={<Bouton taille="petit" variante={i === 0 ? "principal" : "secondaire"}>{action}</Bouton>} />
          </Exemple>
        ))}
      </Section>

      <Section id="transitions" titre="Étapes et transitions" texte="Changement d'étape par View Transitions : l'écran glisse dans le sens du parcours. L'habillage se dévoile en cercle depuis le bouton.">
        <Exemple titre="Assistant de montage" large rang={0}>
          <Etapes etapes={MONTAGE} courante={MONTAGE[rang].id} onChoisir={(id) => aller(MONTAGE.findIndex((e) => e.id === id))} libelle="Montage de la revue" />
          <div className="galerie-ecran vue-ecran" data-essai="ecran-etape">
            <h4>{MONTAGE[rang].libelle}</h4>
            <p>Étape {rang + 1} sur {MONTAGE.length} : {MONTAGE[rang].detail}.</p>
            <div className="galerie-ecran-lignes">{[0, 1, 2].map((i) => <span key={i} style={{ width: `${88 - ((i + rang) % 3) * 22}%` }} />)}</div>
          </div>
          <Rangee>
            <Bouton icone="retour" disabled={rang === 0} onClick={() => aller(rang - 1)}>Précédent</Bouton>
            <Bouton variante="principal" iconeFin="suivant" disabled={rang === MONTAGE.length - 1} data-essai="etape-suivante" onClick={() => aller(rang + 1)}>Suivant</Bouton>
          </Rangee>
        </Exemple>
        <Exemple titre="Habillage" rang={1}>
          <BoutonHabillage texte />
        </Exemple>
      </Section>
    </>
  );
}

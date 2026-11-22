// Premier écran : ouvrir le dossier des classeurs par son chemin (Edge lancé avec l'option d'accès aux fichiers), par la fenêtre de choix, ou ajouter des classeurs (bouton, dépôt sur la page) ; essai sur l'exemple, qui ouvre d'un clic la revue de démonstration et enchaîne la visite ; dossier retenu rouvert au seul lancement, dossier quitté et classeurs ajoutés la dernière fois proposés en un clic.
import { useEffect, useState } from "react";
import { rejouerVisite } from "../../aide";
import { useParcours } from "../../etat";
import { ajoutsRetenus, cheminAbrege, dossierParChemin, dossierParChoix, lectureParCheminPossible } from "../../fichiers";
import type { Dossier } from "../../types";
import { Bouton, Champ, Erreur, Icone, usePreference, Vide } from "../../ui";
import { pluriel, texteErreur } from "../communs";
import { poserExemple } from "./actions";
import { BoutonAjouter } from "./Ajout";

/** Dossier de la revue de démonstration, dans « Exemple » voisin de la page, en chemin Windows. */
const cheminExemple = (): string => decodeURIComponent(new URL("Exemple/Démonstration", location.href).pathname).replace(/^\/([A-Za-z]:)/, "$1").replace(/\//g, "\\");

interface Probleme { titre: string; message: string; detail: string }

export function Ouverture({ ouvrir }: { ouvrir: (dossier: Dossier) => Promise<void> }) {
  const [parChemin, setParChemin] = useState<boolean | null>(null);
  const { precedent, dossierDeLancement, ouvrirDemonstration, reprendreAjouts } = useParcours();
  const [chemin, setChemin] = usePreference("dernierDossier", "");
  // Après « Changer de dossier » : champ vide, le dossier quitté est proposé à côté.
  const [saisie, setSaisie] = useState(precedent ? "" : chemin);
  const [exemple, setExemple] = useState<Dossier | null>(null);
  const [exempleAbsent, setExempleAbsent] = useState<string | null>(null);
  const [retenu, setRetenu] = useState<Dossier | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [probleme, setProbleme] = useState<Probleme | null>(null);
  const [ajoutsDeLaVeille, setAjoutsDeLaVeille] = useState(0);

  // Au lancement : lecture par chemin possible ? dossier retenu la dernière fois, exemple voisin de la page.
  useEffect(() => {
    let actif = true;
    void (async () => {
      const possible = await lectureParCheminPossible();
      if (!actif) return;
      setParChemin(possible);
      // Pas d'exemple voisin de la page : cas courant (poste d'un destinataire), dit par une ligne discrète.
      // Le chemin technique de l'exemple ne paraît nulle part : le dossier prend un nom parlant.
      if (possible) dossierParChemin(cheminExemple()).then((d) => actif && setExemple({ ...d, libelle: "Exemple de démonstration" }), (e: unknown) => actif && setExempleAbsent(texteErreur(e)));
      ajoutsRetenus().then((p) => actif && setAjoutsDeLaVeille(p.length), () => undefined);
      try {
        const dossier = await dossierDeLancement();
        if (!actif) return;
        if (dossier?.mode === "chemin") await ouvrir(dossier);
        else setRetenu(dossier);
      } catch (e) {
        if (actif) setProbleme({ titre: "Dossier de la dernière fois non rouvert", message: "Le dossier retenu ne se lit plus. Ouvrez-le de nouveau.", detail: texteErreur(e) });
      }
    })();
    return () => { actif = false; };
  }, []);

  const tenter = async (titre: string, obtenir: () => Promise<Dossier>) => {
    setEnCours(true);
    setProbleme(null);
    try {
      await ouvrir(await obtenir());
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setProbleme({ titre, message: "Vérifiez le dossier, puis réessayez.", detail: texteErreur(e) });
    } finally {
      setEnCours(false);
    }
  };
  const ouvrirChemin = () => tenter("Dossier introuvable", async () => {
    const dossier = await dossierParChemin(saisie);
    setChemin(dossier.chemin);
    return dossier;
  });
  // Exemple : la revue de démonstration s'ouvre directement, puis la visite guidée enchaîne.
  const essayerExemple = async (dossier: Dossier) => {
    setEnCours(true);
    setProbleme(null);
    try {
      rejouerVisite();
      await ouvrirDemonstration(dossier);
    } catch (e) {
      setProbleme({ titre: "Exemple illisible", message: "La revue de démonstration ne s'ouvre pas.", detail: texteErreur(e) });
      setEnCours(false);
    }
  };
  // La palette propose « Essayer avec l'exemple » tant que l'exemple est lisible.
  useEffect(() => {
    if (!exemple) return;
    poserExemple(() => void essayerExemple(exemple));
    return () => poserExemple(null);
  }, [exemple]);
  const reprendre = async () => {
    try {
      await reprendreAjouts();
    } catch (e) {
      setProbleme({ titre: "Classeurs ajoutés non repris", message: "Ajoutez-les de nouveau.", detail: texteErreur(e) });
    }
  };

  return (
    <div className="ac-ouverture" data-essai="ouverture">
      <Vide illustration="dossier" titre="Ouvrez le dossier de vos classeurs" texte="Le comparateur liste les classeurs Excel du dossier. Choisissez ensuite le classeur principal pour monter ou rouvrir sa revue." />
      <div className="ac-ouverture-actions">
        {parChemin && (
          <form className="ac-chemin" onSubmit={(evenement) => { evenement.preventDefault(); void ouvrirChemin(); }}>
            <Champ libelle="Chemin du dossier" valeur={saisie} onChange={setSaisie} placeholder="C:\Projets\ATLAS\Suivi" icone="dossier" autoFocus={!!precedent} aide="Collez le chemin copié dans l'Explorateur&nbsp;; il est retenu pour la prochaine fois." />
            <Bouton type="submit" variante="principal" icone="dossierOuvert" etat={enCours ? "chargement" : "repos"} disabled={!saisie.trim()} data-essai="ouvrir-chemin">Ouvrir le dossier</Bouton>
          </form>
        )}
        <div className="ac-autres">
          {precedent && <Bouton variante="secondaire" icone="historique" onClick={() => void tenter("Dossier non rouvert", async () => precedent)} data-essai="reprendre-dossier">Reprendre «&nbsp;{cheminAbrege(precedent.libelle)}&nbsp;»</Bouton>}
          {retenu && !precedent && <Bouton variante="principal" icone="historique" onClick={() => void tenter("Dossier non rouvert", async () => retenu)}>Rouvrir «&nbsp;{cheminAbrege(retenu.libelle)}&nbsp;»</Bouton>}
          <Bouton variante={parChemin ? "secondaire" : "principal"} icone="dossier" onClick={() => void tenter("Dossier non ouvert", dossierParChoix)}>Choisir le dossier</Bouton>
          <BoutonAjouter />
          {ajoutsDeLaVeille > 0 && <Bouton variante="discret" icone="historique" onClick={() => void reprendre()} data-essai="reprendre-ajouts">Reprendre {pluriel(ajoutsDeLaVeille, "classeur ajouté", "classeurs ajoutés")}</Bouton>}
          {exemple && <Bouton variante="marque" icone="tableau" etat={enCours ? "chargement" : "repos"} onClick={() => void essayerExemple(exemple)} data-essai="essayer-exemple">Essayer avec l'exemple</Bouton>}
        </div>
        <p className="ac-depot"><Icone nom="televerser" taille={16} /> Ou glissez des classeurs sur cette page&nbsp;: ils forment la liste, sans dossier.</p>
        {exempleAbsent && <p className="ac-depot" title={exempleAbsent}><Icone nom="info" taille={16} /> Pas de revue de démonstration lisible à côté de cette page&nbsp;: l'essai sur l'exemple n'est pas proposé.</p>}
      </div>
      {probleme && <Erreur titre={probleme.titre} message={probleme.message} detail={probleme.detail} onFermer={() => setProbleme(null)} />}
    </div>
  );
}

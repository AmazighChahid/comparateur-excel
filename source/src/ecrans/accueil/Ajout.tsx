// Ajout de classeurs à la liste de l'accueil : dépôt sur toute la page (voile « Déposez vos classeurs Excel »), bouton « Ajouter des classeurs… » ; un message dit ce qui est ajouté, et nomme ce qui est refusé.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useParcours } from "../../etat";
import type { ClasseurAjoute, PoigneeAjout } from "../../fichiers";
import { Bouton, Icone, naissance, useDire, type TailleBouton, type VarianteBouton } from "../../ui";
import { pluriel, texteErreur } from "../communs";
import { poserAjout } from "./actions";

type ElementDepose = DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> };

const depuisFichier = (fichier: File, poignee: PoigneeAjout | null): ClasseurAjoute => ({ nom: fichier.name, taille: fichier.size, modifie: fichier.lastModified, origine: fichier.webkitRelativePath ? fichier.webkitRelativePath.split("/").slice(0, -1).join("\\") || null : null, fichier, poignee });

/** Fichiers d'un dépôt ; la poignée de chacun est demandée pendant l'événement (le navigateur ne la rend qu'à ce moment), le fichier seul sinon. */
function recusDuDepot(transfert: DataTransfer): Promise<ClasseurAjoute>[] {
  return [...transfert.items].filter((item) => item.kind === "file").map((item: ElementDepose) => {
    const fichier = item.getAsFile();
    const poignee = item.getAsFileSystemHandle ? item.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null);
    return poignee.then((p) => {
      if (!fichier) throw new Error("Un élément déposé n'est pas un fichier lisible.");
      return depuisFichier(fichier, p && p.kind === "file" ? (p as unknown as PoigneeAjout) : null);
    });
  });
}

/** Reçoit des fichiers : ajout à la liste, puis messages (ajoutés, refusés nommés avec leur motif, déjà présents). */
export function useAjoutClasseurs() {
  const { ajouterClasseurs } = useParcours();
  const dire = useDire();
  return async (recus: Promise<ClasseurAjoute>[]) => {
    try {
      const tri = await ajouterClasseurs(await Promise.all(recus));
      if (tri.pris.length) dire(tri.pris.length === 1 ? `«\u00a0${tri.pris[0].nom}\u00a0» ajouté à la liste.` : `${pluriel(tri.pris.length, "classeur ajouté", "classeurs ajoutés")} à la liste.`, { ton: "succes" });
      if (tri.refuses.length) dire(`${tri.refuses.length > 1 ? "Fichiers refusés" : "Fichier refusé"}\u00a0: ${tri.refuses.map((r) => `«\u00a0${r.nom}\u00a0» (${r.motif})`).join(", ")}.`, { ton: "erreur", duree: null });
      if (tri.doublons.length) dire(`Déjà dans la liste\u00a0: ${tri.doublons.map((n) => `«\u00a0${n}\u00a0»`).join(", ")}.`, { ton: "info" });
    } catch (e) {
      dire(`Classeurs non ajoutés\u00a0: ${texteErreur(e)}`, { ton: "erreur" });
    }
  };
}

/** Bouton « Ajouter des classeurs… » : choix de plusieurs fichiers, pour qui ne glisse pas. */
export function BoutonAjouter({ variante = "discret", taille = "moyen" }: { variante?: VarianteBouton; taille?: TailleBouton }) {
  const recevoir = useAjoutClasseurs();
  const champ = useRef<HTMLInputElement>(null);
  // La palette ouvre le même choix de fichiers tant que le bouton est à l'écran.
  useEffect(() => {
    poserAjout(() => champ.current?.click());
    return () => poserAjout(null);
  }, []);
  return (
    <>
      <Bouton variante={variante} taille={taille} icone="televerser" onClick={() => champ.current?.click()} data-essai="ajouter-classeurs">Ajouter des classeurs…</Bouton>
      <input ref={champ} type="file" multiple accept=".xlsx,.xlsm" hidden data-essai="champ-ajout" onChange={(evenement) => {
        const fichiers = [...(evenement.target.files ?? [])];
        evenement.target.value = "";
        if (fichiers.length) void recevoir(fichiers.map((f) => Promise.resolve(depuisFichier(f, null))));
      }} />
    </>
  );
}

/** Gestionnaires du dépôt sur toute la page et voile qui l'annonce pendant le glisser. */
export function useDepot() {
  const recevoir = useAjoutClasseurs();
  const [survol, setSurvol] = useState(false);
  const profondeur = useRef(0);
  const avecFichiers = (evenement: DragEvent) => evenement.dataTransfer.types.includes("Files");
  const gestionnaires = {
    onDragEnter: (evenement: DragEvent<HTMLElement>) => {
      if (!avecFichiers(evenement)) return;
      profondeur.current++;
      setSurvol(true);
    },
    onDragOver: (evenement: DragEvent<HTMLElement>) => {
      if (!avecFichiers(evenement)) return;
      evenement.preventDefault();
      evenement.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: () => {
      profondeur.current = Math.max(0, profondeur.current - 1);
      if (!profondeur.current) setSurvol(false);
    },
    onDrop: (evenement: DragEvent<HTMLElement>) => {
      if (!avecFichiers(evenement)) return;
      evenement.preventDefault();
      profondeur.current = 0;
      setSurvol(false);
      void recevoir(recusDuDepot(evenement.dataTransfer));
    },
  };
  const voile = (
    <AnimatePresence>
      {survol && (
        <motion.div key="voile" className="ac-voile" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-essai="voile-depot">
          <motion.div className="ac-voile-cadre" variants={naissance} initial="cache" animate="visible" exit="sortie">
            <Icone nom="televerser" taille={36} />
            <strong>Déposez vos classeurs Excel</strong>
            <span>Un ou plusieurs fichiers .xlsx ou .xlsm&nbsp;: ils s'ajoutent à la liste.</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
  return { gestionnaires, voile };
}

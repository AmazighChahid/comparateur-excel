// Panneau d'aide (F1) : tiroir à droite, sans voile, l'écran reste utilisable ; mode d'emploi en six gestes, mémoire de la revue, lancement.
import { FloatingFocusManager, FloatingNode, FloatingPortal, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { useRef } from "react";
import { Bouton, BoutonIcone, cascade, Icone, transitionSortie, transitionSouple, type NomIcone } from "../ui";

const GESTES: { icone: NomIcone; titre: string; texte: string }[] = [
  { icone: "dossierOuvert", titre: "Ouvrir", texte: "Collez le chemin du dossier des classeurs, choisissez-le, ou rouvrez-le d'un clic dans «\u00a0Dossiers récents\u00a0». Vous pouvez aussi déposer des classeurs sur la page, ou les prendre par «\u00a0Ajouter des classeurs…\u00a0». «\u00a0Essayer avec l'exemple\u00a0» ouvre une revue de démonstration toute faite. Choisissez le classeur principal\u00a0: la version de référence, celle qu'on affiche. S'il porte déjà une revue, elle se rouvre." },
  { icone: "comparer", titre: "Monter une comparaison", texte: "Quatre étapes\u00a0: le tableau, la version comparée (le tableau du même nom est repris), la correspondance des colonnes, le pivot qui rapproche les lignes. Ctrl+Entrée passe à l'étape suivante." },
  { icone: "commentaire", titre: "Lire et justifier", texte: "Le tableau s'affiche en vue lisible, une table de données claire\u00a0; Maj+V passe en vue fidèle, le classeur tel qu'Excel l'affiche. Chaque cellule qui a changé prend un fond\u00a0: vert favorable, rouge défavorable, ambre neutre\u00a0; les lignes ajoutées et supprimées sont teintées. Maintenez Ctrl sur une cellule colorée\u00a0: sa mini-carte donne la valeur comparée et l'écart\u00a0; un clic ou Entrée l'épingle. Un commentaire justifie l'écart de lui-même\u00a0; la coche l'accepte dans l'état, sans texte\u00a0; le drapeau le marque à suivre, justifié ou non. Le clic droit commente aussi la ligne entière. Espace montre le texte entier d'une cellule coupée." },
  { icone: "filtre", titre: "Filtrer et suivre", texte: "«\u00a0Affichage\u00a0» garde les lignes modifiées, ajoutées ou supprimées (Maj+M, Maj+A, Maj+S\u00a0; Maj+X pour tout revoir) et règle les couleurs par sa légende\u00a0; Maj+C les retire. Le volet des écarts dort en rail à gauche\u00a0: un clic ou V l'ouvre par-dessus le tableau, la punaise l'ancre à côté\u00a0; J et K passent d'un écart à l'autre, A accepte, S marque à suivre, Maj+← et Maj+→ replient ou déplient ses groupes." },
  { icone: "tableauDeBord", titre: "Synthétiser", texte: "La vue Synthèse donne toute la place à la page\u00a0: «\u00a0Ajouter\u00a0», en haut, ouvre la palette des widgets (indicateurs, graphiques, pont, principaux écarts, textes)\u00a0; glissez-en un sur la page. Double-clic ou Entrée ouvre les réglages d'un widget\u00a0; les pages sont dans le pied." },
  { icone: "presenter", titre: "Présenter et exporter", texte: "Présenter, en haut à droite, déroule les écarts un par un, cellule mise en lumière et commentaire en grand\u00a0; C note la décision prise en séance, A accepte, S marque à suivre. Les exports (page figée, classeur des écarts, compte rendu, image de la vue) sont dans le menu «\u00a0⋯\u00a0» et dans la palette." },
];

export function Panneau({ ouvert, fermer, raccourcis, visite }: { ouvert: boolean; fermer: () => void; raccourcis: () => void; visite: () => void }) {
  const nodeId = useFloatingNodeId();
  const corps = useRef<HTMLDivElement>(null);
  // Élément actif à l'ouverture : il retrouve le focus à la fermeture ; rien d'actif (body) : focus laissé tel quel, sinon Floating UI le donnerait au premier bouton de la page.
  const retour = useRef<HTMLElement | null>(null);
  const etaitOuvert = useRef(false);
  if (ouvert && !etaitOuvert.current) retour.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  etaitOuvert.current = ouvert;
  const { refs, context } = useFloating({ nodeId, open: ouvert, onOpenChange: (etat) => { if (!etat) fermer(); } });
  const { getFloatingProps } = useInteractions([useDismiss(context, { outsidePress: false }), useRole(context, { role: "dialog" })]);
  let rang = 0;
  return (
    <FloatingNode id={nodeId}>
      <FloatingPortal>
        <AnimatePresence>
          {ouvert && (
            <FloatingFocusManager context={context} modal={false} initialFocus={corps} returnFocus={retour.current ? retour : false}>
              <motion.aside ref={refs.setFloating} className="ai-panneau" aria-label="Aide" data-essai="panneau-aide" initial={{ opacity: 0, x: 48 }} animate={{ opacity: 1, x: 0, transition: transitionSouple }} exit={{ opacity: 0, x: 32, transition: transitionSortie }} {...getFloatingProps()}>
                <header className="ai-panneau-entete">
                  <Icone nom="aide" taille={18} />
                  <h2>Aide</h2>
                  <BoutonIcone icone="fermer" libelle="Fermer l'aide" raccourci="Échap" onClick={fermer} />
                </header>
                <div ref={corps} className="ai-panneau-corps" tabIndex={-1}>
                  <div className="ai-panneau-actions">
                    <Bouton taille="petit" icone="clavier" raccourci="?" onClick={raccourcis}>Raccourcis</Bouton>
                    <Bouton taille="petit" icone="presenter" onClick={visite}>Rejouer la visite</Bouton>
                  </div>
                  <section aria-labelledby="ai-gestes">
                    <h3 id="ai-gestes">Mode d'emploi en six gestes</h3>
                    <ol className="ai-gestes">
                      {GESTES.map((g, i) => (
                        <motion.li key={g.titre} variants={cascade} custom={rang++} initial="cache" animate="visible">
                          <span className="ai-geste-rang chiffres">{i + 1}</span>
                          <div>
                            <h4><Icone nom={g.icone} taille={16} />{g.titre}</h4>
                            <p>{g.texte}</p>
                          </div>
                        </motion.li>
                      ))}
                    </ol>
                  </section>
                  <motion.section variants={cascade} custom={rang++} initial="cache" animate="visible" aria-labelledby="ai-outils">
                    <h3 id="ai-outils">Où sont les outils</h3>
                    <p>Au repos, l'écran ne montre que les données. En haut, une seule rangée&nbsp;: versions comparées, Tableau ou Synthèse, les outils de la vue (en Tableau&nbsp;: la loupe, «&nbsp;Affichage&nbsp;» pour la vue lisible ou fidèle, les filtres de lignes, les couleurs et leur légende, les repères d'Excel, les niveaux du plan&nbsp;; «&nbsp;Annoter&nbsp;»), Actualiser, la jauge, Enregistrer, Présenter et le menu «&nbsp;⋯&nbsp;» (exporter, annuler, rétablir, aide, préférences). En bas, le pied&nbsp;: les tableaux de la revue en onglets, le zoom.</p>
                    <p><b>Ctrl+K</b> ouvre la palette&nbsp;: tout ce que font les boutons, rangés ou non, s'y cherche par son nom. <b>Ctrl+Maj+E</b> passe en mode épuré&nbsp;: il ne reste que le tableau&nbsp;; la barre revient quand la souris touche le haut de l'écran, Échap quitte le mode.</p>
                  </motion.section>
                  <motion.section variants={cascade} custom={rang++} initial="cache" animate="visible" aria-labelledby="ai-memoire">
                    <h3 id="ai-memoire">Où va la revue</h3>
                    <p>Enregistrer écrit la revue dans le classeur principal, sans toucher au reste&nbsp;: l'onglet <b>Revue</b> liste chaque écart et son commentaire, lisible et filtrable dans Excel&nbsp;; l'onglet masqué <b>Revue_Param</b> garde tout l'état de la revue pour la rouvrir.</p>
                    <p>Ce que vous saisissez dans l'onglet <b>Revue</b> d'Excel (statut, «&nbsp;À suivre&nbsp;», cause, commentaire) revient dans l'outil par Actualiser (F5) ou à la réouverture de la revue&nbsp;; Ctrl+Z défait la reprise.</p>
                    <p>Avant chaque écriture, le classeur est copié dans le dossier <b>_backup</b>, à côté des classeurs, sous un nom daté et numéroté. Tant que la revue n'est pas enregistrée, chaque saisie est gardée en brouillon dans le navigateur.</p>
                  </motion.section>
                  <motion.section variants={cascade} custom={rang++} initial="cache" animate="visible" aria-labelledby="ai-lancer">
                    <h3 id="ai-lancer">Lire un dossier sans clic</h3>
                    <p>Lancez l'outil par le raccourci du projet, «&nbsp;Comparateur Excel&nbsp;» sur le Bureau (posé par <b>installer-raccourci.ps1</b>, il appelle <b>Lancer Comparateur Excel.vbs</b>)&nbsp;: Edge s'ouvre en fenêtre d'application avec un profil réservé à l'outil, qui a le droit de lire les fichiers. Collez une fois le chemin du dossier&nbsp;: il est retenu et relu à chaque lancement.</p>
                    <p>Ouverte d'un double-clic, la page ne lit pas un dossier par son chemin&nbsp;: «&nbsp;Choisir le dossier&nbsp;» à chaque session, ou déposez les classeurs.</p>
                  </motion.section>
                </div>
              </motion.aside>
            </FloatingFocusManager>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </FloatingNode>
  );
}

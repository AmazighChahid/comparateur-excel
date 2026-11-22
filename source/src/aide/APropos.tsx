// Fenêtre « À propos du Comparateur Excel » : version, mentions légales, licence Apache 2.0 et son texte, composants tiers et leur licence, journal des versions (CHANGELOG.md de la racine du dépôt, embarqué tel quel).
import { useState } from "react";
import journal from "../../CHANGELOG.md?raw";
import licence from "../../LICENSE?raw";
import paquet from "../../package.json";
import { Bouton, Fenetre } from "../ui";

/** Licence de chaque composant embarqué (dépendances de package.json). */
const LICENCES: Record<string, string> = { react: "MIT", "react-dom": "MIT", motion: "MIT", exceljs: "MIT", fflate: "MIT", numfmt: "MIT", "@tanstack/react-virtual": "MIT", "@floating-ui/react": "MIT", "react-rnd": "MIT", "html-to-image": "MIT" };

/** Versions du journal : titre de chaque « ## » et ses lignes, puces « - » comprises. */
const VERSIONS = journal.split(/^## /m).slice(1).map((bloc) => {
  const [titre, ...lignes] = bloc.trim().split(/\r?\n/);
  return { titre, lignes: lignes.filter((l) => l.trim()).map((l) => ({ puce: l.startsWith("- "), texte: l.replace(/^- /, "") })) };
});

export function APropos({ ouverte, fermer }: { ouverte: boolean; fermer: () => void }) {
  const [licenceOuverte, setLicenceOuverte] = useState(false);
  return (
    <Fenetre ouverte={ouverte} onFermer={fermer} titre="À propos du Comparateur Excel" description={`Version ${paquet.version}`} largeur={640} pied={<Bouton variante="principal" onClick={fermer}>Fermer</Bouton>}>
      <div className="ai-apropos" data-essai="apropos">
        <section>
          <h3>Propriété</h3>
          <p>© 2025-2026 ABII (Artificial and Business Intelligence Industry), SAS, SIREN 849 614 557.</p>
          <p>Auteur&nbsp;: Jonathan Benabdallah.</p>
          <p>Tout se passe sur ce poste&nbsp;: aucune donnée n'est envoyée.</p>
        </section>
        <section>
          <h3>Licence</h3>
          <p>Le Comparateur Excel est sous licence Apache 2.0&nbsp;: vous pouvez l'utiliser, le modifier et le redistribuer librement, à condition de conserver la mention de propriété, le fichier NOTICE et la licence.</p>
          <Bouton taille="petit" variante="secondaire" icone={licenceOuverte ? "chevronHaut" : "chevronBas"} onClick={() => setLicenceOuverte(!licenceOuverte)} data-essai="licence-complete">{licenceOuverte ? "Masquer la licence" : "Lire la licence complète"}</Bouton>
          {licenceOuverte && <pre className="ai-licence" data-essai="texte-licence">{licence}</pre>}
        </section>
        <section>
          <h3>Composants tiers</h3>
          <table className="ai-briques">
            <thead><tr><th>Composant</th><th>Version</th><th>Licence</th></tr></thead>
            <tbody>
              {Object.entries(paquet.dependencies).map(([nom, version]) => <tr key={nom}><td>{nom}</td><td className="chiffres">{version.replace(/^\^/, "")}</td><td>{LICENCES[nom]}</td></tr>)}
            </tbody>
          </table>
        </section>
        <section>
          <h3>Journal des versions</h3>
          <div className="ai-journal" data-essai="journal">
            {VERSIONS.map((v) => (
              <article key={v.titre}>
                <h4>{v.titre}</h4>
                {v.lignes.filter((l) => !l.puce).map((l) => <p key={l.texte}>{l.texte}</p>)}
                <ul>{v.lignes.filter((l) => l.puce).map((l) => <li key={l.texte}>{l.texte}</li>)}</ul>
              </article>
            ))}
          </div>
        </section>
      </div>
    </Fenetre>
  );
}

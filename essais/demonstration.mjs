// Fabrique Exemple\Démonstration\ (et sa copie d'essai essais\jeu-essai\Démonstration\) : les trois suivis du jeu d'essai de référence, celui d'octobre portant une revue faite par les modules du produit (essais\demonstration.ts), évalués dans la page construite.
//   construire.ps1 -Atelier cmpxl-l6 -SansControle, puis : node essais\demonstration.mjs
// Rien d'autre n'est touché dans Exemple\ ni dans essais\jeu-essai\.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "./cdp.mjs";

const projet = fileURLToPath(new URL("..", import.meta.url));
const atelier = join(process.env.LOCALAPPDATA, "Temp", "cmpxl-l6");
const travail = join(atelier, "demo");
const livree = join(projet, "Exemple", "Démonstration");
const essai = join(projet, "essais", "jeu-essai", "Démonstration");
const NOMS = ["Suivi coûts projet ATLAS - 2026-08.xlsx", "Suivi coûts projet ATLAS - 2026-09.xlsx", "Suivi coûts projet ATLAS - 2026-10.xlsx"];
// Dates des suivis dans l'ordre des mois (sélection « le plus récent ») ; octobre prend la date de l'enregistrement de sa revue.
const DATES = ["2026-09-04T17:30:00", "2026-10-05T17:30:00", "2026-11-09T17:40:00"];

if (!existsSync(join(atelier, "dist", "index.html"))) throw new Error(`Page construite absente : ${join(atelier, "dist", "index.html")} (construire.ps1 -Atelier cmpxl-l6 -SansControle)`);
rmSync(travail, { recursive: true, force: true });
mkdirSync(travail, { recursive: true });
copyFileSync(join(projet, "essais", "demonstration.ts"), join(travail, "entree.ts"));
writeFileSync(join(travail, "vite.config.mjs"), `export default { logLevel: "warn", publicDir: false, define: { "process.env.NODE_ENV": '"production"' }, build: { outDir: ${JSON.stringify(join(travail, "module"))}, emptyOutDir: true, lib: { entry: ${JSON.stringify(join(travail, "entree.ts"))}, name: "demonstration", formats: ["iife"], fileName: () => "demonstration.js" } } };`);
const construction = spawnSync(process.execPath, [join(atelier, "node_modules", "vite", "bin", "vite.js"), "build", "--config", join(travail, "vite.config.mjs")], { cwd: atelier, encoding: "utf8" });
if (construction.status !== 0) throw new Error(`Construction du module de démonstration : code ${construction.status}\n${construction.stderr}\n${construction.stdout}`);
const module = readFileSync(join(travail, "module", "demonstration.js"), "utf8");

const classeurs = Object.fromEntries(NOMS.map((nom) => [nom, readFileSync(join(projet, "essais", "jeu-essai", nom)).toString("base64")]));
const edge = await launch({ port: 9347, profile: join(travail, "profil"), args: ["--allow-file-access-from-files"] });
let resultat;
try {
  await edge.send("Page.navigate", { url: pathToFileURL(join(atelier, "dist", "index.html")).href });
  await edge.until("document.readyState === 'complete'", 15000);
  await edge.evaluate(module);
  console.log("Module évalué dans la page ; fabrication…");
  const delai = new Promise((_, refus) => setTimeout(() => refus(new Error(`Fabrication sans réponse après 120 s ; erreurs de la page : ${edge.errors.join(" | ") || "aucune"}`)), 120000));
  resultat = await Promise.race([edge.evaluate(`demonstration.fabriquer(${JSON.stringify(classeurs)})`), delai]);
} finally {
  await edge.close();
}

// Deux exemplaires : la démonstration livrée (Exemple\Démonstration\) et celle que lisent les essais (essais\jeu-essai\Démonstration\).
for (const cible of [livree, essai]) {
  mkdirSync(cible, { recursive: true });
  NOMS.forEach((nom, i) => {
    const chemin = join(cible, nom);
    if (i < 2) copyFileSync(join(projet, "essais", "jeu-essai", nom), chemin);
    else writeFileSync(chemin, Buffer.from(resultat.octobre, "base64"));
    utimesSync(chemin, new Date(DATES[i]), new Date(DATES[i]));
  });
  console.log(`Démonstration écrite dans ${cible} : ${resultat.bilan}`);
}

// Lancement : node essais\graphiques.mjs, après construire.ps1 -Atelier cmpxl-l9a -Banc synthese/graphiques ; captures dans l'atelier, dossier captures.
import { mkdir } from "node:fs/promises";
import { launch, sleep } from "./cdp.mjs";

const atelier = process.env.LOCALAPPDATA + "\\Temp\\cmpxl-l9a";
const dossier = atelier + "\\captures";
const page = "file:///" + (atelier + "\\dist-banc\\banc.html").replace(/\\/g, "/").replace(/ /g, "%20");
const carte = (i) => `document.querySelectorAll('.banc-carte')[${i}]`;
const cible = (i, j) => `${carte(i)}.querySelectorAll('.g-cible')[${j}]`;
const constats = [];

await mkdir(dossier, { recursive: true });
const edge = await launch({ port: 9349, profile: atelier + "\\profil", width: 1600, height: 1000 });
const capture = (nom) => edge.screenshot(`${dossier}\\${nom}.png`);
const survoler = async (expression) => { const p = await edge.center(expression); await edge.mouse("mouseMoved", p.x, p.y); };
const constater = async (libelle, expression) => constats.push(`${libelle} : ${await edge.evaluate(expression)}`);

try {
  // Entrée en sombre : début, milieu, fin.
  await edge.goto(page);
  await capture("01-sombre-entree-debut");
  await sleep(200);
  await capture("02-sombre-entree-milieu");
  await sleep(1600);
  await capture("03-sombre-rempli");

  // Survol d'une colonne de barres, glissement vers la voisine, survol du pont et de la courbe.
  await survoler(cible(0, 2));
  await sleep(400);
  await capture("04-survol-barres");
  await survoler(cible(0, 3));
  await sleep(50);
  await capture("05-survol-glisse-milieu");
  await sleep(500);
  await capture("06-survol-voisine");
  await constater("Infobulle des barres", "document.querySelector('.g-infobulle')?.innerText.replace(/\\n/g, ' | ')");
  await survoler(cible(3, 2));
  await sleep(500);
  await capture("07-survol-pont");
  await survoler(cible(4, 3));
  await sleep(500);
  await capture("08-survol-courbe");
  await survoler(cible(2, 1));
  await sleep(500);
  await capture("09-survol-ecarts");
  await edge.mouse("mouseMoved", 5, 990);
  await sleep(300);

  // Clavier : une tabulation entre dans le graphique, les flèches passent d'une colonne à l'autre, Échap ferme l'infobulle.
  await edge.evaluate("document.querySelector('[data-action=vide]').focus()");
  await edge.key("Tab");
  await edge.key("ArrowRight");
  await edge.key("ArrowRight");
  await sleep(500);
  await capture("10-clavier");
  await constater("Focus après Tab et deux flèches", "document.activeElement.getAttribute('aria-label')");
  await edge.key("Escape");
  await sleep(300);
  await constater("Infobulle après Échap", "String(document.querySelectorAll('.g-infobulle').length)");
  await edge.key("Tab");
  await sleep(400);
  await constater("Focus après une seconde tabulation", "document.activeElement.getAttribute('aria-label')");
  await edge.evaluate("document.activeElement.blur()");

  // Changement de données : début, milieu, fin.
  await edge.click("document.querySelector('[data-action=donnees]')");
  await sleep(40);
  await capture("11-donnees-debut");
  await sleep(160);
  await capture("12-donnees-milieu");
  await sleep(1400);
  await capture("13-donnees-fin");

  // Conteneur étroit : les graphiques suivent la largeur pendant la transition.
  await edge.click("document.querySelector('[data-action=taille]')");
  await sleep(110);
  await capture("14-etroit-milieu");
  await sleep(700);
  await capture("15-etroit");
  await edge.click("document.querySelector('[data-action=taille]')");
  await sleep(700);

  // Sans donnée, puis retour des données.
  await edge.click("document.querySelector('[data-action=vide]')");
  await sleep(700);
  await capture("16-vide");
  await edge.click("document.querySelector('[data-action=vide]')");
  await sleep(1800);

  // Habillage clair.
  await edge.goto(page + "?clair");
  await sleep(1800);
  await capture("17-clair");
  await survoler(cible(0, 1));
  await sleep(500);
  await capture("18-clair-survol-barres");
  await survoler(cible(4, 5));
  await sleep(500);
  await capture("19-clair-survol-courbe");
  await edge.mouse("mouseMoved", 5, 990);

  // Mouvement réduit : fondus au lieu des mouvements.
  await edge.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await edge.goto(page);
  await sleep(40);
  await capture("20-reduit-entree");
  await sleep(600);
  await capture("21-reduit-rempli");
  await edge.click("document.querySelector('[data-action=donnees]')");
  await sleep(50);
  await capture("22-reduit-changement");
  await sleep(500);
  await capture("23-reduit-change");
} finally {
  await edge.close();
}

for (const constat of constats) console.log(constat);
console.log(edge.errors.length ? "Erreurs de la page :\n" + edge.errors.join("\n") : "Aucune erreur dans la page.");

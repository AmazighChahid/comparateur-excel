import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// L'icône de la page n'est pas mise en ligne par viteSingleFile : elle est écrite en URL de données avant le traitement de la page.
const icone = `data:image/svg+xml;base64,${readFileSync(new URL("src/icone.svg", import.meta.url)).toString("base64")}`;

// Un seul fichier HTML, scripts et styles en ligne : il s'ouvre par double-clic, sans serveur ni installation.
export default defineConfig({
  plugins: [react(), viteSingleFile(), { name: "icone-en-ligne", transformIndexHtml: { order: "pre", handler: (html) => html.replace('href="/src/icone.svg"', `href="${icone}"`) } }],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});

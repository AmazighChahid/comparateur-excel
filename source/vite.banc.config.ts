import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Page d'essai d'un seul composant, hors de l'application : banc.html monte src/<COMPARATEUR_BANC>/banc.tsx.
const banc = process.env.COMPARATEUR_BANC;
if (!banc) throw new Error("COMPARATEUR_BANC manque : nom du dossier de src qui porte banc.tsx.");
const chemin = (relatif: string) => fileURLToPath(new URL(relatif, import.meta.url));

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  resolve: { alias: { "@banc": chemin(`./src/${banc}/banc.tsx`) } },
  build: { outDir: "dist-banc", emptyOutDir: true, chunkSizeWarningLimit: 4000, rollupOptions: { input: chemin("./banc.html") } },
});

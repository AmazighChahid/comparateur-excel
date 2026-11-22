import { defineConfig } from "vitest/config";

// Essais des modules sans interface (lecture, comparaison, revue, exports), sous Node ; le jeu d'essai se lit par COMPARATEUR_PROJET.
export default defineConfig({
  test: { environment: "node", include: ["src/**/*.test.ts"], testTimeout: 30000 },
});

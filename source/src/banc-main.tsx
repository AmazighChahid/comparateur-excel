// Banc d'essai : monte seul le composant de src/<dossier>/banc.tsx, choisi à la construction (construire.ps1 -Banc <dossier>).
import Banc from "@banc";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme.css";
import { FournisseurInterface } from "./ui";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FournisseurInterface>
      <Banc />
    </FournisseurInterface>
  </StrictMode>,
);

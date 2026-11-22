// Point d'entrée : jetons d'habillage, puis l'application.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme.css";
import { App } from "./App";

const racine = document.getElementById("root");
if (!racine) throw new Error("index.html : élément #root introuvable");
createRoot(racine).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Pose demandée par la palette de commandes : l'éditeur inscrit la reçoit ; sans éditeur, elle attend qu'il s'inscrive.
import { expect, test } from "vitest";
import type { SorteWidget } from "../types";
import { ajouterWidget, inscrirePoseur } from "./pose";

test("éditeur inscrit : la pose lui est passée tout de suite", () => {
  const recues: SorteWidget[] = [];
  const desinscrire = inscrirePoseur((sorte) => recues.push(sorte));
  ajouterWidget("pont");
  desinscrire();
  expect(recues).toEqual(["pont"]);
});

test("sans éditeur : la pose attend l'inscription suivante, puis n'est plus rejouée", () => {
  ajouterWidget("jauge");
  const recues: SorteWidget[] = [];
  const desinscrire = inscrirePoseur((sorte) => recues.push(sorte));
  desinscrire();
  inscrirePoseur((sorte) => recues.push(sorte))();
  expect(recues).toEqual(["jauge"]);
});

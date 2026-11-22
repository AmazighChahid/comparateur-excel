// Pilote Edge headless par le protocole DevTools (WebSocket intégré à Node) : vraie page, vraies images, vraie souris et vrai clavier.
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
export const sleep = (t) => new Promise((r) => setTimeout(r, t));
const KEYS = { Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Backspace: 8, a: 65, k: 75 };

export async function launch({ port = 9333, width = 1600, height = 1000, profile, args = [] }) {
  const child = spawn(EDGE, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`, ...args, "about:blank"], { stdio: "ignore" });
  let targets;
  for (let i = 0; i < 60 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); }
  }
  if (!targets) throw new Error("Edge ne répond pas sur le port de débogage");
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let next = 0;
  const pending = new Map(), errors = [];
  ws.onmessage = (message) => {
    const msg = JSON.parse(message.data);
    if (msg.id) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") errors.push("exception : " + (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text).split("\n").slice(0, 3).join(" ← "));
    else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push("console.error : " + msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
    else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") errors.push("journal : " + msg.params.entry.text.slice(0, 200) + " " + (msg.params.entry.url ?? ""));
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  for (const domain of ["Page", "Runtime", "Log"]) await send(`${domain}.enable`);

  /** Évalue une expression dans la page ; les promesses sont attendues. Un élément du DOM ne se rend pas par valeur : rendre un texte ou un booléen. */
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("dans la page : " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    return r.result.value;
  };
  /** Attend qu'une expression soit vraie ; rend sa valeur, ou null après le délai. */
  const until = async (expression, timeout = 6000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const value = await evaluate(expression).catch(() => null);
      if (value) return value;
      await sleep(60);
    }
    return null;
  };
  const mouse = (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : extra.buttons ?? 0, clickCount: 1, ...extra });
  /** Centre d'un élément désigné par une expression qui le rend ; il est d'abord amené à l'écran, sans défilement animé. */
  const center = async (target) => {
    const point = await evaluate(`(() => { const e = ${target}; if (!e) return null; e.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; })()`);
    if (!point) throw new Error("élément introuvable : " + target);
    return point;
  };
  const clickAt = async (x, y) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y, { buttons: 1 }); await mouse("mouseReleased", x, y); };
  const click = async (target) => { const p = await center(target); await clickAt(p.x, p.y); return p; };
  const key = async (name, modifiers = 0) => {
    const base = { key: name, code: name.length === 1 ? "Key" + name.toUpperCase() : name, windowsVirtualKeyCode: KEYS[name], modifiers };
    await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  };
  /** Remplace le contenu du champ actif par `text`. */
  const fill = async (text) => { await key("a", 2); if (text) await send("Input.insertText", { text }); else await key("Backspace"); };
  const screenshot = async (file) => writeFile(file, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  const goto = async (url) => { await send("Page.navigate", { url }); await until("document.readyState === 'complete'"); };
  /** Remet des fichiers du disque à un champ <input type="file"> désigné par un sélecteur CSS, comme le ferait la fenêtre de choix. */
  const files = async (selector, paths) => {
    const { root } = await send("DOM.getDocument");
    const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error("champ de fichiers introuvable : " + selector);
    await send("DOM.setFileInputFiles", { nodeId, files: paths });
  };
  /** Les téléchargements de la page vont dans ce dossier, sans fenêtre d'enregistrement. */
  const downloads = (folder) => send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: folder });
  const close = async () => { try { await send("Browser.close"); } catch { /* déjà fermé */ } child.kill(); };
  return { send, evaluate, until, mouse, center, click, clickAt, key, fill, screenshot, goto, files, downloads, close, errors };
}

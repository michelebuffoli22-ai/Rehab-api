// Test di api/immagine.js con un Notion finto.
// Uso: node tests/test_immagine_api.mjs
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "immagine-test-"));
fs.writeFileSync(path.join(dir, "notion.mjs"), `
export const chiamate = [];
export let errore = null;
export function impostaErrore(e) { errore = e; }
export default { pages: { update: async (a) => { if (errore) throw errore; chiamate.push(a); return {}; } } };
`);
fs.writeFileSync(path.join(dir, "immagine.mjs"), fs.readFileSync(path.join(root, "api/immagine.js"), "utf8").replace('"../lib/notion.js"', '"./notion.mjs"'));
const { default: handler } = await import(pathToFileURL(path.join(dir, "immagine.mjs")));
const finto = await import(pathToFileURL(path.join(dir, "notion.mjs")));

let falliti = 0;
const ok = (c, m) => { console.log((c ? "OK  " : "FAIL") + " " + m); if (!c) falliti++; };
const res = () => ({ code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const ID = "439fa9c7-3e56-816e-af07-f16038a49ffd";
const URL_OK = "https://i.ytimg.com/vi/3QC7dywOULw/hq2.jpg";

let r = res(); await handler({ method: "GET" }, r); ok(r.code === 405, "GET: 405");
r = res(); await handler({ method: "POST", body: { id: "x", url: URL_OK } }, r); ok(r.code === 400, "id non valido: 400");
r = res(); await handler({ method: "POST", body: { id: ID, url: "https://evil.test/a.jpg" } }, r); ok(r.code === 400, "immagine non YouTube: 400");
r = res(); await handler({ method: "POST", body: { id: ID, url: "https://i.ytimg.com/vi/abc123/hq2.jpg?x=1" } }, r); ok(r.code === 400, "url con parametri: 400");
r = res(); await handler({ method: "POST", body: { id: ID, url: URL_OK } }, r);
const c = finto.chiamate[0];
ok(r.code === 200 && c.page_id === ID && c.properties.Immagine.files[0].external.url === URL_OK, "salva il link esterno nel campo Immagine");
r = res(); await handler({ method: "POST", body: { id: ID, url: "https://rehab-api-xi.vercel.app/img/esercizi/clamshell-conchiglia.jpg" } }, r); ok(r.code === 200, "foto del sito img/esercizi accettata");
r = res(); await handler({ method: "POST", body: { id: ID, url: "https://rehab-api-xi.vercel.app/img/esercizi/../x.jpg" } }, r); ok(r.code === 400, "percorso furbo rifiutato");
r = res(); await handler({ method: "POST", body: { id: ID, url: URL_OK, video: "https://youtu.be/-aWN2VDU7O0" } }, r);
ok(r.code === 200 && finto.chiamate.at(-1).properties["Video Link"].url === "https://youtu.be/-aWN2VDU7O0", "aggiorna anche il video YouTube");
r = res(); await handler({ method: "POST", body: { id: ID, url: URL_OK, video: "https://evil.test/v" } }, r); ok(r.code === 400, "video non YouTube: 400");
ok(!("Video Link" in finto.chiamate[0].properties), "senza video il campo non viene toccato");
finto.impostaErrore(Object.assign(new Error("no"), { code: "restricted_resource", status: 403 }));
r = res(); await handler({ method: "POST", body: { id: ID, url: URL_OK } }, r); ok(r.code === 403 && /permesso/.test(r.body.error), "senza permesso di scrittura: messaggio chiaro");
fs.rmSync(dir, { recursive: true, force: true });
process.exit(falliti ? 1 : 0);

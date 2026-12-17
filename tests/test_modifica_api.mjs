// Test di api/modifica.js con un Notion finto. Uso: node tests/test_modifica_api.mjs
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "modifica-test-"));
fs.writeFileSync(path.join(dir, "notion.mjs"), `
export const databaseId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
export const pagine = {};
export const aggiornamenti = [];
export default { pages: {
  retrieve: async ({ page_id }) => pagine[page_id],
  update: async (a) => { aggiornamenti.push(a); return {}; },
} };
`);
fs.writeFileSync(path.join(dir, "modifica.mjs"), fs.readFileSync(path.join(root, "api/modifica.js"), "utf8").replace('"../lib/notion.js"', '"./notion.mjs"'));
const { default: handler } = await import(pathToFileURL(path.join(dir, "modifica.mjs")));
const finto = await import(pathToFileURL(path.join(dir, "notion.mjs")));

let falliti = 0;
const ok = (c, m) => { console.log((c ? "OK  " : "FAIL") + " " + m); if (!c) falliti++; };
const res = () => ({ code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const P = "11111111-1111-1111-1111-111111111111", F = "33333333-3333-3333-3333-333333333333";
finto.pagine[P] = { parent: { database_id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" } };
finto.pagine[F] = { parent: { database_id: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" } };
const post = async (body) => { const r = res(); await handler({ method: "POST", body }, r); return r; };

let r = res(); await handler({ method: "GET" }, r); ok(r.code === 405, "GET: 405");
ok((await post({ id: "x", nome: "a" })).code === 400, "id non valido: 400");
ok((await post({ id: P })).code === 400, "nessun campo: 400");
ok((await post({ id: P, difficolta: "Facile" })).code === 400, "difficoltà non valida: 400");
ok((await post({ id: P, distretto: "Caviglia" })).code === 400, "etichette non in lista: 400");
ok((await post({ id: P, nome: "" })).code === 400, "nome vuoto: 400");
ok((await post({ id: F, nome: "x" })).code === 400 && !finto.aggiornamenti.length, "fuori libreria: rifiutato");
r = await post({ id: P, nome: "Nuovo", note: "Testo", distretto: ["Caviglia", "Piede"], difficolta: "Media" });
const u = finto.aggiornamenti[0];
ok(r.code === 200 && u.page_id === P, "modifica: 200");
ok(u.properties["Nome Esercizio"].title[0].text.content === "Nuovo", "nome aggiornato");
ok(u.properties["Distretto"].multi_select.map((x) => x.name).join() === "Caviglia,Piede", "distretto aggiornato");
ok(u.properties["Difficoltà"].select.name === "Media" && !u.properties["Serie"], "solo i campi passati");
fs.rmSync(dir, { recursive: true, force: true });
process.exit(falliti ? 1 : 0);

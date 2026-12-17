// Test di api/unisci.js con un Notion finto. Uso: node tests/test_unisci_api.mjs
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "unisci-test-"));
fs.writeFileSync(path.join(dir, "notion.mjs"), `
export const databaseId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
export const pagine = {};
export const archiviate = [];
export default { pages: {
  retrieve: async ({ page_id }) => pagine[page_id],
  update: async ({ page_id, archived, properties }) => {
    if (archived) archiviate.push(page_id);
    if (properties) pagine[page_id].properties["Note Cliniche"] = { rich_text: properties["Note Cliniche"].rich_text.map((b) => ({ plain_text: b.text.content })) };
    return {};
  },
} };
`);
fs.writeFileSync(path.join(dir, "unisci.mjs"), fs.readFileSync(path.join(root, "api/unisci.js"), "utf8").replace('"../lib/notion.js"', '"./notion.mjs"'));
const { default: handler } = await import(pathToFileURL(path.join(dir, "unisci.mjs")));
const finto = await import(pathToFileURL(path.join(dir, "notion.mjs")));

let falliti = 0;
const ok = (c, m) => { console.log((c ? "OK  " : "FAIL") + " " + m); if (!c) falliti++; };
const res = () => ({ code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const D = "11111111-1111-1111-1111-111111111111", R = "22222222-2222-2222-2222-222222222222", F = "33333333-3333-3333-3333-333333333333";
const lib = { database_id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" };
finto.pagine[D] = { parent: lib, properties: {} };
finto.pagine[R] = { parent: lib, properties: { "Note Cliniche": { rich_text: [{ plain_text: "Nota vecchia" }] } } };
finto.pagine[F] = { parent: { database_id: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" }, properties: {} };
const note = () => finto.pagine[R].properties["Note Cliniche"].rich_text.map((t) => t.plain_text).join("");

let r = res(); await handler({ method: "GET" }, r); ok(r.code === 405, "GET: 405");
r = res(); await handler({ method: "POST", body: { doppione: "x", resta: R } }, r); ok(r.code === 400, "id non valido: 400");
r = res(); await handler({ method: "POST", body: { doppione: R, resta: R } }, r); ok(r.code === 400, "stesso esercizio: 400");
r = res(); await handler({ method: "POST", body: { doppione: F, resta: R } }, r); ok(r.code === 400 && !finto.archiviate.includes(F), "fuori libreria: rifiutato");
r = res(); await handler({ method: "POST", body: { doppione: D, resta: R, nota: "x".repeat(501) } }, r); ok(r.code === 400, "nota troppo lunga: 400");
r = res(); await handler({ method: "POST", body: { doppione: D, resta: R, nota: "Variante: in semi-ginocchio." } }, r);
ok(r.code === 200 && finto.archiviate.includes(D), "doppione archiviato");
ok(note() === "Nota vecchia\nVariante: in semi-ginocchio.", "nota aggiunta in coda");
finto.pagine[D].archived = false; finto.archiviate.length = 0;
r = res(); await handler({ method: "POST", body: { doppione: D, resta: R, nota: "Variante: in semi-ginocchio." } }, r);
ok(r.code === 200 && note() === "Nota vecchia\nVariante: in semi-ginocchio.", "nota non duplicata");
fs.rmSync(dir, { recursive: true, force: true });
process.exit(falliti ? 1 : 0);

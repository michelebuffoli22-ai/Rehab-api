// Test di api/archivia.js con un Notion finto. Uso: node tests/test_archivia_api.mjs
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "archivia-test-"));
fs.writeFileSync(path.join(dir, "notion.mjs"), `
export const pagine = {};
export const archiviate = [];
export default { pages: {
  retrieve: async ({ page_id }) => ({ properties: pagine[page_id] }),
  update: async ({ page_id, archived }) => { if (archived) archiviate.push(page_id); return {}; },
} };
`);
fs.writeFileSync(path.join(dir, "archivia.mjs"), fs.readFileSync(path.join(root, "api/archivia.js"), "utf8").replace('"../lib/notion.js"', '"./notion.mjs"'));
const { default: handler } = await import(pathToFileURL(path.join(dir, "archivia.mjs")));
const finto = await import(pathToFileURL(path.join(dir, "notion.mjs")));

let falliti = 0;
const ok = (c, m) => { console.log((c ? "OK  " : "FAIL") + " " + m); if (!c) falliti++; };
const res = () => ({ code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const VUOTA = "11111111-1111-1111-1111-111111111111", PIENA = "22222222-2222-2222-2222-222222222222";
const rt = (t) => ({ rich_text: t ? [{ plain_text: t }] : [] });
finto.pagine[VUOTA] = { Serie: rt(""), Dosaggio: rt(""), "Note Cliniche": rt(""), "Video Link": { url: null }, Immagine: { files: [] } };
finto.pagine[PIENA] = { Serie: rt("3"), Dosaggio: rt("10"), "Note Cliniche": rt("x"), "Video Link": { url: null }, Immagine: { files: [] } };

let r = res(); await handler({ method: "GET" }, r); ok(r.code === 405, "GET: 405");
r = res(); await handler({ method: "POST", body: { id: "x" } }, r); ok(r.code === 400, "id non valido: 400");
r = res(); await handler({ method: "POST", body: { id: PIENA } }, r); ok(r.code === 409 && !finto.archiviate.includes(PIENA), "pagina piena: non archiviata");
r = res(); await handler({ method: "POST", body: { id: VUOTA } }, r); ok(r.code === 200 && finto.archiviate.includes(VUOTA), "pagina vuota: archiviata");
fs.rmSync(dir, { recursive: true, force: true });
process.exit(falliti ? 1 : 0);

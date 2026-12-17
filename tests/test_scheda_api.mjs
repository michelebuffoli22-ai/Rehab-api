// Test della funzione api/scheda.js con un archivio finto in memoria.
// Uso: node tests/test_scheda_api.mjs
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scheda-test-"));
fs.writeFileSync(path.join(dir, "blob.mjs"), `
export const mem = {};
export async function put(p, body, o) { if (mem[p] && !o.allowOverwrite) throw new Error("exists"); mem[p] = body; return { url: "mem://" + p }; }
export async function get(p, o) { if (o.access !== "public") throw new Error("access"); if (!mem[p]) return null; return { stream: new Blob([mem[p]]).stream() }; }
`);
const src = fs.readFileSync(path.join(root, "api/scheda.js"), "utf8").replace('from "@vercel/blob"', 'from "./blob.mjs"');
fs.writeFileSync(path.join(dir, "scheda.mjs"), src);
const { default: handler } = await import(pathToFileURL(path.join(dir, "scheda.mjs")));
const { mem } = await import(pathToFileURL(path.join(dir, "blob.mjs")));

const res = () => ({ code: 0, body: null, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
let falliti = 0;
const ok = (c, m) => { console.log((c ? "OK  " : "FAIL") + " " + m); if (!c) falliti++; };

let r = res(); await handler({ method: "POST", body: { e: [["a"]] } }, r); ok(r.code === 503, "senza archivio: 503");
process.env.BLOB_STORE_ID = "store_test";
r = res(); await handler({ method: "POST", body: { n: "Mario", d: "LCA", t: "2026-12-16", c: "rehab", g: "note", e: [["Squat", "3", "10", "60s", "", "", ""]], extra: "x" } }, r);
ok(r.code === 200 && /^[A-Za-z0-9]{8}$/.test(r.body.id), "POST salva e restituisce un codice");
const salvato = mem[`schede/${r.body.id}.json`];
ok(!salvato.includes("Mario") && !salvato.includes("LCA") && !salvato.includes("extra"), "nome, diagnosi e campi estranei non salvati");
const id = r.body.id;
r = res(); await handler({ method: "GET", query: { id } }, r); ok(r.code === 200 && r.body.e.length === 1, "GET legge la scheda");
ok(r.body.f === "personale", "studio predefinito: personale");
r = res(); await handler({ method: "POST", body: { f: "vita", e: [["Squat"]] } }, r); let id2 = r.body.id;
r = res(); await handler({ method: "GET", query: { id: id2 } }, r); ok(r.body.f === "vita", "studio VITA salvato");
r = res(); await handler({ method: "POST", body: { f: "<script>", e: [["Squat"]] } }, r); id2 = r.body.id;
r = res(); await handler({ method: "GET", query: { id: id2 } }, r); ok(r.body.f === "personale", "studio non valido: personale");
r = res(); await handler({ method: "GET", query: { id: "nonesiste" } }, r); ok(r.code === 404, "codice inesistente: 404");
r = res(); await handler({ method: "GET", query: { id: "../x" } }, r); ok(r.code === 400, "codice non valido: 400");
r = res(); await handler({ method: "POST", body: { e: "no" } }, r); ok(r.code === 400, "scheda non valida: 400");
r = res(); await handler({ method: "POST", body: { e: [["x".repeat(40000)]] } }, r); ok(r.code === 413, "scheda troppo grande: 413");
r = res(); await handler({ method: "DELETE" }, r); ok(r.code === 405, "altri metodi: 405");
fs.rmSync(dir, { recursive: true, force: true });
process.exit(falliti ? 1 : 0);

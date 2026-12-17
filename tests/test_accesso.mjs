// Test della password del gestionale (middleware.js e api/accesso.js).
// Uso: node tests/test_accesso.mjs
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "accesso-test-"));
fs.mkdirSync(path.join(dir, "lib"));
fs.mkdirSync(path.join(dir, "api"));
fs.copyFileSync(path.join(root, "lib/accesso.js"), path.join(dir, "lib/accesso.mjs"));
fs.writeFileSync(path.join(dir, "next.mjs"), `export function next() { return { passa: true }; }`);
fs.writeFileSync(path.join(dir, "middleware.mjs"), fs.readFileSync(path.join(root, "middleware.js"), "utf8")
  .replace('from "@vercel/functions"', 'from "./next.mjs"').replace('"./lib/accesso.js"', '"./lib/accesso.mjs"'));
fs.writeFileSync(path.join(dir, "api/accesso.mjs"), fs.readFileSync(path.join(root, "api/accesso.js"), "utf8")
  .replace('"../lib/accesso.js"', '"../lib/accesso.mjs"'));
const { default: middleware } = await import(pathToFileURL(path.join(dir, "middleware.mjs")));
const { default: accesso } = await import(pathToFileURL(path.join(dir, "api/accesso.mjs")));
const { impronta } = await import(pathToFileURL(path.join(dir, "lib/accesso.mjs")));

let falliti = 0;
const ok = (c, m) => { console.log((c ? "OK  " : "FAIL") + " " + m); if (!c) falliti++; };
const req = (p, metodo = "GET", cookie = "") => new Request("https://x.test" + p, { method: metodo, headers: cookie ? { cookie } : {} });
const passa = (r) => r && r.passa === true;

delete process.env.GESTIONALE_PASSWORD;
ok(passa(await middleware(req("/"))), "senza password impostata: tutto aperto");

process.env.GESTIONALE_PASSWORD = "prova123";
for (const p of ["/s/8dtFWBur", "/scheda", "/accesso", "/accesso.html", "/vendor/qrcode.js", "/img/avatar.jpg", "/favicon.ico"])
  ok(passa(await middleware(req(p))), "libero: " + p);
ok(passa(await middleware(req("/api/accesso", "POST"))), "libero: POST /api/accesso");
ok(passa(await middleware(req("/api/scheda?id=abc12345"))), "libero: GET /api/scheda");

let r = await middleware(req("/"));
ok(r.status === 302 && r.headers.get("location") === "https://x.test/accesso", "gestionale senza cookie: va a /accesso");
r = await middleware(req("/index.html"));
ok(r.status === 302, "index.html senza cookie: va a /accesso");
r = await middleware(req("/api/exercises"));
ok(r.status === 401, "libreria senza cookie: 401");
r = await middleware(req("/api/scheda", "POST"));
ok(r.status === 401, "salvataggio scheda senza cookie: 401");
r = await middleware(req("/s/../index.html"));
ok(!passa(r), "percorso furbo /s/../ non passa");

const buono = "gs_accesso=" + await impronta("prova123");
ok(passa(await middleware(req("/", "GET", "altro=1; " + buono))), "cookie giusto: entra");
ok(passa(await middleware(req("/api/exercises", "GET", buono))), "cookie giusto: libreria");
ok(!passa(await middleware(req("/", "GET", "gs_accesso=" + await impronta("sbagliata")))), "cookie sbagliato: fuori");
process.env.GESTIONALE_PASSWORD = "nuova";
ok(!passa(await middleware(req("/", "GET", buono))), "cambiata la password: il vecchio cookie non vale più");
process.env.GESTIONALE_PASSWORD = "prova123";

const res = () => ({ code: 0, h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, status(c) { this.code = c; return this; },
  writeHead(c, h) { this.code = c; for (const k in h) this.h[k.toLowerCase()] = h[k]; return this; }, end() { return this; } });
let s = res(); await accesso({ method: "POST", body: { password: "prova123" } }, s);
ok(s.code === 303 && s.h.location === "/" && /gs_accesso=[0-9a-f]{64}; .*HttpOnly; Secure/.test(s.h["set-cookie"]), "password giusta: cookie e torna al gestionale");
ok(!s.h["set-cookie"].includes("prova123"), "il cookie non contiene la password");
s = res(); await accesso({ method: "POST", body: { password: "no" } }, s);
ok(s.code === 303 && s.h.location === "/accesso?errore=1" && !s.h["set-cookie"], "password sbagliata: errore, niente cookie");
s = res(); await accesso({ method: "POST", body: undefined }, s);
ok(s.code === 303 && s.h.location === "/accesso?errore=1", "richiesta vuota: errore");
s = res(); await accesso({ method: "GET" }, s);
ok(s.code === 405, "GET su /api/accesso: 405");

fs.rmSync(dir, { recursive: true, force: true });
process.exit(falliti ? 1 : 0);

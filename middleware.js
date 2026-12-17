import { next } from "@vercel/functions";
import { NOME_COOKIE, impronta, leggiCookie, uguali } from "./lib/accesso.js";

// Password per il gestionale.
// Libero per tutti: le schede dei pazienti (/s/<codice> e /scheda#s=...), la loro lettura
// (GET /api/scheda), la pagina di accesso e i file che servono alla scheda.
// Con password: il gestionale, la libreria esercizi, il salvataggio delle schede.
// Se la variabile GESTIONALE_PASSWORD non è impostata su Vercel, il sito resta aperto.

const LIBERI = [
  /^\/s\/[A-Za-z0-9]+\/?$/,
  /^\/scheda\/?$/,
  /^\/accesso(\.html)?$/,
  /^\/api\/accesso$/,
  /^\/vendor\//,
  /^\/img\//,
  /^\/favicon\.ico$/,
];

export default async function middleware(request) {
  const password = process.env.GESTIONALE_PASSWORD;
  if (!password) return next();

  const url = new URL(request.url);
  const percorso = url.pathname;

  if (LIBERI.some((re) => re.test(percorso))) return next();
  if (percorso === "/api/scheda" && request.method === "GET") return next();

  const cookie = leggiCookie(request.headers.get("cookie"), NOME_COOKIE);
  if (cookie && uguali(cookie, await impronta(password))) return next();

  if (percorso.startsWith("/api/")) {
    return new Response(JSON.stringify({ error: "Accesso richiesto" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return Response.redirect(new URL("/accesso", url), 302);
}

export const config = {
  matcher: "/((?!_vercel).*)",
};

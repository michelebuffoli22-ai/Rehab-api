import { NOME_COOKIE, DURATA_COOKIE, impronta, uguali } from "../lib/accesso.js";

// Riceve la password dalla pagina /accesso e, se è giusta, lascia un cookie
// che il sito riconosce per 180 giorni su quel dispositivo.
export default async function handler(req, res) {
  const password = process.env.GESTIONALE_PASSWORD;

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).end();
    return;
  }
  if (!password) {
    res.writeHead(303, { Location: "/" }).end();
    return;
  }

  const inviata = typeof req.body === "object" && req.body ? String(req.body.password || "") : "";
  const attesa = await impronta(password);

  if (uguali(await impronta(inviata), attesa)) {
    res.setHeader(
      "Set-Cookie",
      `${NOME_COOKIE}=${attesa}; Path=/; Max-Age=${DURATA_COOKIE}; HttpOnly; Secure; SameSite=Lax`
    );
    res.writeHead(303, { Location: "/" }).end();
    return;
  }

  // Piccola attesa sui tentativi sbagliati, per rallentare chi prova a indovinare
  await new Promise((r) => setTimeout(r, 800));
  res.writeHead(303, { Location: "/accesso?errore=1" }).end();
}

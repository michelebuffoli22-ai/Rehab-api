import { put, get } from "@vercel/blob";
import crypto from "crypto";

// Archivio delle schede inviate come link corto (/s/<codice>).
// Si salvano SOLO esercizi, dosaggi, note, categoria e studio (formato): nome e diagnosi del
// paziente non arrivano mai qui (il nome resta nel link, dopo il "#").

const MAX_BYTE = 30000;
const ALFABETO = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RE_ID = /^[A-Za-z0-9]{6,16}$/;

function nuovoId(lunghezza = 8) {
  const bytes = crypto.randomBytes(lunghezza);
  let id = "";
  for (let i = 0; i < lunghezza; i++) id += ALFABETO[bytes[i] % ALFABETO.length];
  return id;
}

// L'archivio creato su Vercel per le schede si chiama "scheda": Vercel ha
// aggiunto SCHEDA_STORE_ID e il sito si autentica da solo (OIDC).
const STORE_ID = (process.env.SCHEDA_STORE_ID || "").trim();
const OPZIONI_STORE = STORE_ID ? { storeId: STORE_ID } : {};

function archivioAttivo() {
  return Boolean(STORE_ID || process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

// Salva come pubblico; se l'archivio è stato creato privato, riprova in privato
async function salva(percorso, contenuto) {
  const base = { addRandomSuffix: false, contentType: "application/json", ...OPZIONI_STORE };
  try {
    await put(percorso, contenuto, { ...base, access: "public" });
  } catch (e) {
    await put(percorso, contenuto, { ...base, access: "private" });
  }
}

async function leggi(percorso) {
  for (const access of ["public", "private"]) {
    try {
      const r = await get(percorso, { access, ...OPZIONI_STORE });
      if (r && r.stream) return await new Response(r.stream).json();
      if (r === null) return null;
    } catch (e) {
      if (access === "private") throw e;
    }
  }
  return null;
}

function testo(v, max = 2000) {
  return typeof v === "string" ? v.slice(0, max) : "";
}

// Tiene solo i campi attesi, così nell'archivio non finisce altro
function pulisci(p) {
  if (!p || typeof p !== "object" || !Array.isArray(p.e) || p.e.length > 60) return null;
  return {
    v: 1,
    t: testo(p.t, 20),
    c: testo(p.c, 20),
    f: ["personale", "vita", "moraschi"].includes(p.f) ? p.f : "personale",
    g: testo(p.g, 4000),
    e: p.e.map((r) => (Array.isArray(r) ? r.slice(0, 7).map((x) => testo(x)) : [])),
  };
}

export default async function handler(req, res) {
  if (!archivioAttivo()) {
    res.status(503).json({ error: "Archivio non attivo" });
    return;
  }

  try {
    if (req.method === "POST") {
      const grezzo = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
      if (Buffer.byteLength(grezzo) > MAX_BYTE) {
        res.status(413).json({ error: "Scheda troppo grande" });
        return;
      }
      const dati = pulisci(typeof req.body === "string" ? JSON.parse(req.body) : req.body);
      if (!dati) {
        res.status(400).json({ error: "Scheda non valida" });
        return;
      }
      const id = nuovoId();
      await salva(`schede/${id}.json`, JSON.stringify(dati));
      res.status(200).json({ id });
      return;
    }

    if (req.method === "GET") {
      const id = String(req.query.id || "");
      if (!RE_ID.test(id)) {
        res.status(400).json({ error: "Codice non valido" });
        return;
      }
      const dati = await leggi(`schede/${id}.json`);
      if (!dati) {
        res.status(404).json({ error: "Scheda non trovata" });
        return;
      }
      // Una scheda salvata non cambia: può restare in cache a lungo
      res.setHeader("Cache-Control", "public, s-maxage=86400, max-age=3600");
      res.status(200).json(dati);
      return;
    }

    res.setHeader("Allow", "GET, POST");
    res.status(405).json({ error: "Metodo non permesso" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Errore dell'archivio" });
  }
}

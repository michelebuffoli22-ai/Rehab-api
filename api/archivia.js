import notion from "../lib/notion.js";

// Archivia (sposta nel cestino di Notion, recuperabile) una pagina della libreria,
// ma SOLO se è vuota: nessuna serie, dosaggio, note cliniche, video o immagine.
// Serve a togliere i doppioni vuoti creati da un import CSV. Protetta da password (middleware.js).
const ID_PAGINA = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

function testo(p) {
  if (!p) return "";
  if (p.rich_text) return p.rich_text.map((t) => t.plain_text).join("").trim();
  if (p.url !== undefined) return String(p.url || "").trim();
  if (p.files) return p.files.length ? "file" : "";
  return "";
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Metodo non consentito" });
  }
  const id = String((req.body && req.body.id) || "");
  if (!ID_PAGINA.test(id)) return res.status(400).json({ error: "Esercizio non valido" });

  try {
    const pagina = await notion.pages.retrieve({ page_id: id });
    const p = pagina.properties || {};
    const pieni = ["Serie", "Dosaggio", "Note Cliniche", "Video Link", "Immagine", "Indicazioni Terapeutiche"].filter((k) => testo(p[k]));
    if (pieni.length) return res.status(409).json({ error: "La pagina non è vuota: " + pieni.join(", ") });
    await notion.pages.update({ page_id: id, archived: true });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Errore Notion: " + (err && err.message) });
  }
}

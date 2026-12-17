import notion, { databaseId } from "../lib/notion.js";

// Unisce un esercizio doppione a quello che resta: aggiunge una nota (la variante)
// alle Note Cliniche dell'esercizio che resta, poi sposta il doppione nel cestino di Notion
// (recuperabile). Entrambe le pagine devono stare nella libreria. Protetta da password (middleware.js).
const ID_PAGINA = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const pulito = (id) => String(id || "").replace(/-/g, "").toLowerCase();

function nellaLibreria(pagina) {
  if (!databaseId) return true;
  const parent = (pagina && pagina.parent) || {};
  return pulito(parent.database_id) === pulito(databaseId);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Metodo non consentito" });
  }
  const body = req.body || {};
  const doppione = String(body.doppione || "");
  const resta = String(body.resta || "");
  const nota = String(body.nota || "").trim();
  if (!ID_PAGINA.test(doppione) || !ID_PAGINA.test(resta)) return res.status(400).json({ error: "Esercizio non valido" });
  if (pulito(doppione) === pulito(resta)) return res.status(400).json({ error: "Stesso esercizio" });
  if (nota.length > 500) return res.status(400).json({ error: "Nota troppo lunga" });

  try {
    const [pD, pR] = await Promise.all([
      notion.pages.retrieve({ page_id: doppione }),
      notion.pages.retrieve({ page_id: resta }),
    ]);
    if (!nellaLibreria(pD) || !nellaLibreria(pR)) return res.status(400).json({ error: "Pagina fuori dalla libreria" });
    if (pD.archived || pR.archived) return res.status(409).json({ error: "Esercizio già nel cestino" });

    if (nota) {
      const attuale = ((pR.properties || {})["Note Cliniche"] || {}).rich_text || [];
      const giaPresente = attuale.map((t) => t.plain_text).join("").includes(nota);
      if (!giaPresente) {
        const blocchi = attuale.map((t) => ({ type: "text", text: { content: t.plain_text }, annotations: t.annotations }));
        blocchi.push({ type: "text", text: { content: (attuale.length ? "\n" : "") + nota } });
        await notion.pages.update({ page_id: resta, properties: { "Note Cliniche": { rich_text: blocchi } } });
      }
    }
    await notion.pages.update({ page_id: doppione, archived: true });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Errore Notion: " + (err && err.message) });
  }
}

import notion, { databaseId } from "../lib/notion.js";

// Modifica i campi di testo e le etichette di un esercizio della libreria
// (nome, serie, dosaggio, note, indicazioni, distretto, categoria, strumenti, difficoltà).
// Cambia solo i campi passati. Protetta da password (middleware.js).
const ID_PAGINA = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const pulito = (id) => String(id || "").replace(/-/g, "").toLowerCase();
const TESTI = { serie: "Serie", dosaggio: "Dosaggio", note: "Note Cliniche", indicazioni: "Indicazioni Terapeutiche" };
const ETICHETTE = { distretto: "Distretto", categoria: "Categoria", strumenti: "Strumenti" };
const DIFFICOLTA = ["Bassa", "Media", "Alta"];

function costruisci(body) {
  const props = {};
  if (body.nome !== undefined) {
    const nome = String(body.nome).trim();
    if (!nome || nome.length > 200) throw new Error("Nome non valido");
    props["Nome Esercizio"] = { title: [{ type: "text", text: { content: nome } }] };
  }
  for (const [k, campo] of Object.entries(TESTI)) {
    if (body[k] === undefined) continue;
    const t = String(body[k]).trim();
    if (t.length > 2000) throw new Error("Testo troppo lungo: " + k);
    props[campo] = { rich_text: t ? [{ type: "text", text: { content: t } }] : [] };
  }
  for (const [k, campo] of Object.entries(ETICHETTE)) {
    if (body[k] === undefined) continue;
    if (!Array.isArray(body[k]) || body[k].length > 15) throw new Error("Etichette non valide: " + k);
    const nomi = body[k].map((x) => String(x).trim()).filter(Boolean);
    if (nomi.some((n) => n.length > 60 || n.includes(","))) throw new Error("Etichette non valide: " + k);
    props[campo] = { multi_select: nomi.map((name) => ({ name })) };
  }
  if (body.difficolta !== undefined) {
    if (!DIFFICOLTA.includes(body.difficolta)) throw new Error("Difficoltà non valida");
    props["Difficoltà"] = { select: { name: body.difficolta } };
  }
  return props;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Metodo non consentito" });
  }
  const body = req.body || {};
  const id = String(body.id || "");
  if (!ID_PAGINA.test(id)) return res.status(400).json({ error: "Esercizio non valido" });
  let props;
  try { props = costruisci(body); } catch (e) { return res.status(400).json({ error: e.message }); }
  if (!Object.keys(props).length) return res.status(400).json({ error: "Nessun campo da modificare" });

  try {
    const pagina = await notion.pages.retrieve({ page_id: id });
    if (databaseId && pulito((pagina.parent || {}).database_id) !== pulito(databaseId)) return res.status(400).json({ error: "Pagina fuori dalla libreria" });
    if (pagina.archived) return res.status(409).json({ error: "Esercizio nel cestino" });
    await notion.pages.update({ page_id: id, properties: props });
    return res.status(200).json({ ok: true, campi: Object.keys(props) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Errore Notion: " + (err && err.message) });
  }
}

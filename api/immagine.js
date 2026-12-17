import notion from "../lib/notion.js";

// Salva nel campo "Immagine" di Notion l'immagine scelta per un esercizio.
// Accetta solo le immagini di YouTube (copertina o fotogrammi del video) o le foto in img/esercizi del sito,
// e lo salva come link esterno, che non scade come i file caricati su Notion.
// Protetta dalla password del gestionale (middleware.js).
const ID_PAGINA = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const YOUTUBE = /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{6,20}\/(hqdefault|hq1|hq2|hq3|maxresdefault)\.jpg$/;
// Foto degli esercizi pubblicate nel sito stesso (cartella img/esercizi)
const FOTO_SITO = /^https:\/\/rehab-api-xi\.vercel\.app\/img\/esercizi\/[a-z0-9-]{1,120}\.(jpg|jpeg|png|webp)$/;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Metodo non consentito" });
  }
  const body = typeof req.body === "object" && req.body ? req.body : {};
  const id = String(body.id || "");
  const url = String(body.url || "");
  if (!ID_PAGINA.test(id)) return res.status(400).json({ error: "Esercizio non valido" });
  if (url && !YOUTUBE.test(url) && !FOTO_SITO.test(url)) return res.status(400).json({ error: "Immagine non valida" });

  try {
    await notion.pages.update({
      page_id: id,
      properties: {
        Immagine: {
          files: url ? [{ type: "external", name: url.split("/").slice(-2).join("-"), external: { url } }] : [],
        },
      },
    });
    return res.status(200).json({ ok: true, immagine: url });
  } catch (err) {
    console.error(err);
    const permesso = err && (err.code === "restricted_resource" || err.status === 403);
    return res.status(permesso ? 403 : 500).json({
      error: permesso ? "Notion non permette la modifica: manca il permesso di scrittura" : "Errore Notion: " + (err && err.message),
    });
  }
}

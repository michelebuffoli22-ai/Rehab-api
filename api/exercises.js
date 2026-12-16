import notion, { databaseId } from "../lib/notion";

function getTitle(prop) {
  return prop?.title?.[0]?.plain_text || "";
}

function getRichText(prop) {
  return prop?.rich_text?.map(t => t.plain_text).join("") || "";
}

function getUrl(prop) {
  return prop?.url || "";
}

function getImageUrl(prop) {
  const file = prop?.files?.[0];

  if (!file) return "";

  if (file.type === "external") {
    return file.external?.url || "";
  }

  if (file.type === "file") {
    return file.file?.url || "";
  }

  return "";
}

function getSelect(prop) {
  return prop?.select?.name || "";
}

function getMultiSelect(prop) {
  return prop?.multi_select?.map(v => v.name) || [];
}

export default async function handler(req, res) {
  try {
    // Notion restituisce al massimo 100 righe per richiesta: leggiamo tutte le pagine.
    const pagine = [];
    let cursore;
    do {
      const response = await notion.databases.query({
        database_id: databaseId,
        page_size: 100,
        start_cursor: cursore,
      });
      pagine.push(...response.results);
      cursore = response.has_more ? response.next_cursor : undefined;
    } while (cursore);

    const exercises = pagine.map((page) => {
      const p = page.properties;

     return {

  id: page.id,   
      
  nome: getTitle(p["Nome Esercizio"]),

  serie: getRichText(p["Serie"]),

  dosaggio: getRichText(p["Dosaggio"]),

  note: getRichText(p["Note Cliniche"]),

  video: getUrl(p["Video Link"]),

  immagine: getImageUrl(p["Immagine"]),

  distretto: getMultiSelect(p["Distretto"]),

  categoria: getMultiSelect(p["Categoria"]),

  strumenti: getMultiSelect(p["Strumenti"]),

  contrazione: getMultiSelect(p["Contrazione"]),

  rom: getMultiSelect(p["ROM"]),

  carico: getMultiSelect(p["Carico"]),

  difficolta: getSelect(p["Difficoltà"]),

  priorita: getSelect(p["Priorità"]),

  indicazioni: getRichText(p["Indicazioni Terapeutiche"]),

  url: page.url
};
    });

    // Cache sul server Vercel: risposta immediata, aggiornamento in background.
    // 5 minuti sono sotto la scadenza (1 ora) dei link alle immagini caricate su Notion.
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    res.status(200).json(exercises);

  } catch (err) {
    console.error(err);

    res.status(500).json({
      error: err.message
    });
  }
}
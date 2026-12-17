// Funzioni condivise per la password del gestionale.
// Il cookie contiene solo un'impronta (SHA-256) della password, mai la password.
export const NOME_COOKIE = "gs_accesso";
export const DURATA_COOKIE = 60 * 60 * 24 * 180; // 180 giorni

export async function impronta(password) {
  const dati = new TextEncoder().encode("gestionale-schede-v1:" + password);
  const hash = await crypto.subtle.digest("SHA-256", dati);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function leggiCookie(intestazione, nome) {
  for (const parte of String(intestazione || "").split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nome) return decodeURIComponent(v.join("="));
  }
  return "";
}

// Confronto a tempo costante, per non dare indizi sulla password
export function uguali(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

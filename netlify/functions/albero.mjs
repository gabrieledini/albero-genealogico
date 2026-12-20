// API dell'albero genealogico: GET legge, PUT salva.
// I dati stanno in Netlify Blobs (store "albero", chiave "persone.json"), non nella cartella pubblica del sito.
// Password: variabile d'ambiente ALBERO_PASSWORD (Site configuration > Environment variables).
import { getStore } from "@netlify/blobs";
import { timingSafeEqual, createHash } from "node:crypto";

const KEY = "persone.json";
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

// confronto a tempo costante (hash per avere lunghezze uguali)
const same = (a, b) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export default async (req) => {
  const pw = (globalThis.Netlify?.env.get("ALBERO_PASSWORD") ?? process.env.ALBERO_PASSWORD) || "";
  if (!pw) return json({ error: "ALBERO_PASSWORD non impostata su Netlify" }, 500);

  const given = req.headers.get("x-password") || "";
  if (!same(given, pw)) {
    await new Promise((r) => setTimeout(r, 400)); // rallenta i tentativi
    return json({ error: "Password errata" }, 401);
  }

  const store = getStore({ name: "albero", consistency: "strong" });
  const current = (await store.get(KEY, { type: "json" })) || { rev: 0, persone: {} };

  if (req.method === "GET") return json(current);

  if (req.method === "PUT") {
    let body;
    try { body = await req.json(); } catch { return json({ error: "JSON non valido" }, 400); }
    if (!body || typeof body.persone !== "object" || Array.isArray(body.persone))
      return json({ error: "Formato non valido" }, 400);
    // un altro dispositivo ha salvato nel frattempo: rimando la versione attuale
    if ((body.rev | 0) !== (current.rev | 0)) return json(current, 409);

    const next = { rev: (current.rev | 0) + 1, agg: new Date().toISOString(), persone: body.persone };
    // copia di sicurezza giornaliera
    const day = next.agg.slice(0, 10);
    await store.setJSON(`backup/${day}.json`, next);
    await store.setJSON(KEY, next);
    return json({ rev: next.rev, agg: next.agg });
  }

  return json({ error: "Metodo non consentito" }, 405);
};

export const config = { path: "/api/albero" };

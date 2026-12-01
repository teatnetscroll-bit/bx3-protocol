// Controllo opzionale su VirusTotal (solo se VT_API_KEY è impostata). Cerca l'impronta SHA-256 del file.
// Intercetta i file GIÀ noti come malevoli; non scopre virus nuovi. Se il servizio non risponde, non blocca.
export async function isKnownMalware(sha256) {
  const key = process.env.VT_API_KEY;
  if (!key || !/^[0-9a-f]{64}$/i.test(sha256)) return false;
  try {
    const r = await fetch('https://www.virustotal.com/api/v3/files/' + sha256, {
      headers: { 'x-apikey': key },
      signal: AbortSignal.timeout(4000)
    });
    if (r.status !== 200) return false; // 404 = sconosciuto, altri errori = non blocchiamo
    const j = await r.json();
    const st = (j && j.data && j.data.attributes && j.data.attributes.last_analysis_stats) || {};
    return Number(st.malicious || 0) >= 3; // soglia: almeno 3 motori, per evitare falsi positivi
  } catch {
    return false;
  }
}

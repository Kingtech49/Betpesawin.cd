// Temporary, read-only Bzzoiro feed diagnostic. API token remains server-side.
const BASE = "https://sports.bzzoiro.com/api/v2";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=300");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, message: "Method not allowed" });
  }

  const token = process.env.BZZOIRO_API_KEY;
  if (!token) {
    return res.status(503).json({
      ok: false,
      message: "Bzzoiro API key is not configured on the server."
    });
  }

  const now = new Date();
  const dateFrom = now.toISOString().slice(0, 10);
  const end = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const dateTo = end.toISOString().slice(0, 10);
  const headers = {
    Authorization: `Token ${token}`,
    Accept: "application/json"
  };

  async function get(path) {
    const response = await fetch(BASE + path, {
      headers,
      signal: AbortSignal.timeout(12000)
    });
    const raw = await response.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; }
    catch { data = { provider_message: raw.slice(0, 300) }; }
    if (!response.ok) {
      const error = new Error("Bzzoiro request failed");
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  try {
    const feed = await get(
      `/events/?status=upcoming&date_from=${dateFrom}&date_to=${dateTo}&limit=200`
    );
    const allEvents = Array.isArray(feed) ? feed : (feed.results || []);
    const events = allEvents
      .slice()
      .sort((a, b) => new Date(a.event_date || a.start_time || a.date || 0) - new Date(b.event_date || b.start_time || b.date || 0))
      .slice(0, 20);

    const checked = await Promise.all(events.map(async event => {
      const id = event.id ?? event.event_id;
      if (!id) return { id: null, odds_available: false };
      try {
        const payload = await get(`/odds/?event_id=${encodeURIComponent(id)}&market=1x2&is_live=false&limit=10`);
        const rows = Array.isArray(payload) ? payload : (payload.results || []);
        const byOutcome = {};
        for (const row of rows) {
          const outcome = String(row.outcome || "").toUpperCase();
          const price = Number(row.decimal_odds);
          if (["HOME", "DRAW", "AWAY"].includes(outcome) && Number.isFinite(price) && price > 1) {
            byOutcome[outcome] = price;
          }
        }
        const available = ["HOME", "DRAW", "AWAY"].every(key => byOutcome[key] > 1);
        return {
          id,
          home: event.home_team?.name || event.home_team || event.home || null,
          away: event.away_team?.name || event.away_team || event.away || null,
          competition: event.league?.name || event.league_name || null,
          kickoff: event.event_date || event.start_time || event.date || null,
          status: event.status || null,
          odds_available: available,
          odds: available ? { home: byOutcome.HOME, draw: byOutcome.DRAW, away: byOutcome.AWAY } : null,
          rows_returned: rows.length,
          updated_at: rows.reduce((latest, row) => {
            const stamp = row.updated_at || "";
            return stamp > latest ? stamp : latest;
          }, "") || null
        };
      } catch (error) {
        return {
          id,
          odds_available: false,
          provider_status: error.status || null,
          provider_error: error.data?.detail || error.data?.message || error.message
        };
      }
    }));

    const priced = checked.filter(match => match.odds_available);
    return res.status(200).json({
      ok: true,
      provider: "Bzzoiro Sports Data",
      plan_data: "Free consensus odds (not individual bookmaker prices)",
      checked_at: new Date().toISOString(),
      window: { from: dateFrom, to: dateTo },
      fixtures_returned: allEvents.length,
      fixtures_checked: checked.length,
      fixtures_with_1x2: priced.length,
      fixtures_without_1x2: checked.length - priced.length,
      matches: checked
    });
  } catch (error) {
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 502;
    return res.status(status).json({
      ok: false,
      provider: "Bzzoiro Sports Data",
      provider_status: error.status || null,
      message: error.data?.detail || error.data?.message || error.message || "Feed check failed"
    });
  }
};

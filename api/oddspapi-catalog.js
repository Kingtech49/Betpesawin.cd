module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, message: "Method not allowed" }));
  }
  const apiKey = process.env.ODDSPAPI_API_KEY;
  if (!apiKey) {
    res.statusCode = 503;
    return res.end(JSON.stringify({ ok: false, message: "Odds provider is not configured" }));
  }
  const base = "https://api.oddspapi.io/v4";
  const request = async (path) => {
    const url = new URL(base + path);
    url.searchParams.set("apiKey", apiKey);
    const response = await fetch(url.toString(), { headers: { Accept: "application/json" } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error("Odds provider request failed");
      error.status = response.status;
      error.providerCode = body && (body.code || body.errorCode);
      throw error;
    }
    return body;
  };
  try {
    const [account, bookmakers] = await Promise.all([
      request("/account"),
      request("/bookmakers")
    ]);
    const list = Array.isArray(bookmakers) ? bookmakers : (bookmakers.bookmakers || []);
    const preferred = ["betika", "betpawa.cm", "1xbet", "22bet", "betway", "sportybet", "melbet", "afrikabet", "betwinner"];
    const matches = list.filter((book) => preferred.includes(String(book.slug || "").toLowerCase()));
    res.statusCode = 200;
    return res.end(JSON.stringify({
      ok: true,
      provider: "OddsPapi",
      apiVersion: "v4",
      account: {
        plan: account.plan || account.planName || null,
        requestsRemaining: account.requestsRemaining ?? account.remainingRequests ?? null,
        bookmakersAllowed: account.bookmakers || account.allowedBookmakers || null
      },
      availableBookmakers: matches.map((book) => ({
        name: book.bookmakerName || book.name || book.slug,
        slug: book.slug,
        liveOdds: book.liveOdds ?? null,
        cloneOf: book.cloneOf ?? null
      })),
      catalogueCount: list.length
    }));
  } catch (error) {
    res.statusCode = error.status || 502;
    return res.end(JSON.stringify({
      ok: false,
      message: "Could not verify bookmaker access",
      providerStatus: error.status || null,
      providerCode: error.providerCode || null
    }));
  }
};
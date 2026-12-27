module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") { res.statusCode = 405; return res.end(JSON.stringify({ok:false,message:"Method not allowed"})); }
  const apiKey = process.env.ODDSPAPI_API_KEY;
  if (!apiKey) { res.statusCode = 503; return res.end(JSON.stringify({ok:false,message:"Odds provider is not configured"})); }
  const api = async (path) => {
    const url = new URL("https://api.oddspapi.io/v4/" + path);
    url.searchParams.set("apiKey", apiKey);
    const response = await fetch(url, {headers:{Accept:"application/json"}});
    const body = await response.json().catch(()=>({}));
    if (!response.ok) { const e=new Error("Odds provider request failed"); e.status=response.status; e.code=body.code||body.errorCode||null; throw e; }
    return body;
  };
  try {
    const [account, catalogue] = await Promise.all([api("account"), api("bookmakers")]);
    const subscriptions = Array.isArray(account.subscriptions) ? account.subscriptions.filter(s=>s.is_active) : [];
    const entitled = new Set();
    for (const sub of subscriptions) {
      const books = sub.bookmakers && typeof sub.bookmakers === "object" ? sub.bookmakers : {};
      Object.keys(books).forEach(slug=>entitled.add(slug.toLowerCase()));
    }
    const all = Array.isArray(catalogue) ? catalogue : [];
    const available = all.filter(b=>entitled.has(String(b.slug||"").toLowerCase()));
    const preferred = ["1xbet","22bet","betika","sportybet","melbet","betway","betwinner","afrikabet","betpawa.cm"];
    available.sort((a,b)=>{
      const ai=preferred.indexOf(String(a.slug).toLowerCase()); const bi=preferred.indexOf(String(b.slug).toLowerCase());
      return (ai<0?999:ai)-(bi<0?999:bi) || String(a.bookmakerName||a.slug).localeCompare(String(b.bookmakerName||b.slug));
    });
    res.statusCode=200;
    return res.end(JSON.stringify({
      ok:true, provider:"OddsPapi", apiVersion:"v4",
      account:{activeSubscriptions:subscriptions.length, requestLimit:subscriptions.reduce((n,s)=>n+(Number(s.request_limit)||0),0), requestCount:subscriptions.reduce((n,s)=>n+(Number(s.request_count)||0),0), sportIds:[...new Set(subscriptions.flatMap(s=>s.sport_ids||[]))]},
      availableBookmakers:available.map(b=>({name:b.bookmakerName||b.slug,slug:b.slug,liveOdds:b.liveOdds??null,cloneOf:b.cloneOf??null})),
      entitledBookmakerCount:entitled.size, catalogueCount:all.length
    }));
  } catch(e) {
    res.statusCode=e.status||502;
    return res.end(JSON.stringify({ok:false,message:"Could not verify bookmaker access",providerStatus:e.status||null,providerCode:e.code||null}));
  }
};
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=3600");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") { res.statusCode=405; return res.end(JSON.stringify({ok:false,message:"Method not allowed"})); }
  const apiKey=process.env.ODDSPAPI_API_KEY;
  if(!apiKey){res.statusCode=503;return res.end(JSON.stringify({ok:false,message:"Odds provider is not configured"}));}
  const api=async(path,params={})=>{
    const url=new URL("https://api.oddspapi.io/v4/"+path);
    url.searchParams.set("apiKey",apiKey);
    Object.entries(params).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=="")url.searchParams.set(k,String(v));});
    const response=await fetch(url,{headers:{Accept:"application/json"}});
    const body=await response.json().catch(()=>({}));
    if(!response.ok){const detail=body.error&&typeof body.error==="object"?body.error:body;const e=new Error("Odds provider request failed");e.status=response.status;e.code=detail.code||body.code||body.errorCode||null;e.retryMs=Number(detail.retryMs||body.retryMs||0)||null;throw e;}
    return body;
  };
  try{
    const account=await api("account");
    await new Promise(resolve=>setTimeout(resolve,650));
    const active=(account.subscriptions||[]).filter(s=>s.is_active);
    const sports=new Set(active.flatMap(s=>s.sport_ids||[]));
    if(sports.size && !sports.has(10)){res.statusCode=200;return res.end(JSON.stringify({ok:true,fixtures:[],message:"Football is not included in this API plan."}));}
    const books=[...new Set(active.flatMap(s=>Object.keys(s.bookmakers||{})))];
    const from=new Date();
    const to=new Date(from.getTime()+14*24*60*60*1000);
    const rows=await api("fixtures",{sportId:10,from:from.toISOString(),to:to.toISOString(),statusId:0,hasOdds:true,bookmakers:books.length?books.join(","):undefined,language:"en"});
    const list=Array.isArray(rows)?rows:[];
    const fixtures=list.filter(f=>f.statusId===0&&f.hasOdds===true&&f.participant1Name&&f.participant2Name&&!/simulated reality|\\bsrl\\b|virtual|esoccer|e-soccer|cyber/i.test([f.tournamentName,f.categoryName,f.sportName].filter(Boolean).join(" ")))
      .sort((a,b)=>new Date(a.startTime)-new Date(b.startTime)).slice(0,21)
      .map(f=>({provider:"oddspapi",provider_event_id:f.fixtureId,sport_key:"soccer",competition_name:[f.categoryName,f.tournamentName].filter(Boolean).join(" · ")||"Football",home_team:f.participant1Name,away_team:f.participant2Name,starts_at:f.startTime,match_status:"NS",provider_updated_at:f.updatedAt||null}));
    return res.end(JSON.stringify({ok:true,provider:"OddsPapi",fixtures,count:fixtures.length,windowDays:14}));
  }catch(e){
    res.statusCode=e.status||502;
    return res.end(JSON.stringify({ok:false,message:"Could not load upcoming matches",providerStatus:e.status||null,providerCode:e.code||null,retryMs:e.retryMs||null}));
  }
};
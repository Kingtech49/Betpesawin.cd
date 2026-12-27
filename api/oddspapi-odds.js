module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, max-age=10, stale-while-revalidate=20");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if(req.method!=="GET"){res.statusCode=405;return res.end(JSON.stringify({ok:false,message:"Method not allowed"}));}
  const fixtureId=String(req.query&&req.query.fixtureId||"");
  if(!/^id[0-9]+$/.test(fixtureId)){res.statusCode=400;return res.end(JSON.stringify({ok:false,message:"A valid fixture ID is required"}));}
  const apiKey=process.env.ODDSPAPI_API_KEY;
  if(!apiKey){res.statusCode=503;return res.end(JSON.stringify({ok:false,message:"Odds provider is not configured"}));}
  try{
    const accountUrl=new URL("https://api.oddspapi.io/v4/account");accountUrl.searchParams.set("apiKey",apiKey);
    const ar=await fetch(accountUrl,{headers:{Accept:"application/json"}});
    const account=await ar.json().catch(()=>({}));
    if(!ar.ok)throw Object.assign(new Error("Account verification failed"),{status:ar.status,code:account.code||account.errorCode});
    const active=(account.subscriptions||[]).filter(s=>s.is_active);
    const books=[...new Set(active.flatMap(s=>Object.keys(s.bookmakers||{})))];
    if(!books.length){res.statusCode=403;return res.end(JSON.stringify({ok:false,message:"No bookmaker access is enabled for this API key"}));}
    const preferred=["betpawa","betika","1xbet","22bet","betway","sportybet","melbet","betwinner","18bet","betfair-ex","pinnacle"];
    const selected=preferred.flatMap(p=>books.filter(b=>b.toLowerCase()===p||b.toLowerCase().startsWith(p+".")||b.toLowerCase().startsWith(p+"+"))).slice(0,12);
    const requestBooks=selected.length?selected:books.slice(0,12);
    await new Promise(resolve=>setTimeout(resolve,650));
    const url=new URL("https://api.oddspapi.io/v4/odds");url.searchParams.set("apiKey",apiKey);url.searchParams.set("fixtureId",fixtureId);url.searchParams.set("bookmakers",requestBooks.join(","));
    const response=await fetch(url,{headers:{Accept:"application/json"}});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Object.assign(new Error("Odds request failed"),{status:response.status,code:data.code||data.errorCode});
    const bookmakerOdds=data.bookmakerOdds&&typeof data.bookmakerOdds==="object"?data.bookmakerOdds:{};
    const validBooks=Object.entries(bookmakerOdds).filter(([,b])=>b&&b.bookmakerIsActive!==false&&b.suspended!==true);
    return res.end(JSON.stringify({ok:true,fixtureId,hasOdds:validBooks.length>0,bookmakerOdds:Object.fromEntries(validBooks),bookmakerCount:validBooks.length,updatedAt:data.updatedAt||null}));
  }catch(e){
    res.statusCode=e.status||502;
    return res.end(JSON.stringify({ok:false,message:"Could not load verified match odds",providerStatus:e.status||null,providerCode:e.code||null}));
  }
};
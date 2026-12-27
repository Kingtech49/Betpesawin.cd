module.exports = async function handler(req,res){
  res.setHeader("Cache-Control","public, s-maxage=86400, stale-while-revalidate=86400");
  res.setHeader("Content-Type","application/json; charset=utf-8");
  if(req.method!=="GET"){res.statusCode=405;return res.end(JSON.stringify({ok:false,message:"Method not allowed"}));}
  const key=process.env.ODDSPAPI_API_KEY;
  if(!key){res.statusCode=503;return res.end(JSON.stringify({ok:false,message:"Odds provider is not configured"}));}
  try{
    const url=new URL("https://api.oddspapi.io/v4/markets");url.searchParams.set("apiKey",key);url.searchParams.set("language","en");
    const response=await fetch(url,{headers:{Accept:"application/json"}});
    const data=await response.json().catch(()=>[]);
    if(!response.ok){res.statusCode=response.status;return res.end(JSON.stringify({ok:false,message:"Could not load market catalogue"}));}
    const markets=Array.isArray(data)?data.filter(m=>Number(m.sportId)===10):[];
    return res.end(JSON.stringify({ok:true,markets, count:markets.length}));
  }catch(_){res.statusCode=502;return res.end(JSON.stringify({ok:false,message:"Could not load market catalogue"}));}
};
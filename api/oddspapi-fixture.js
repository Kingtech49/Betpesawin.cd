module.exports=async function(req,res){
 res.setHeader("Cache-Control","private, no-store");res.setHeader("Content-Type","application/json; charset=utf-8");
 if(req.method!=="GET"){res.statusCode=405;return res.end(JSON.stringify({ok:false,message:"Method not allowed"}));}
 const key=process.env.ODDSPAPI_API_KEY;const id=String(req.query&&req.query.fixtureId||"");
 if(!key){res.statusCode=503;return res.end(JSON.stringify({ok:false,message:"Odds provider is not configured"}));}
 if(!/^id[0-9]+$/.test(id)){res.statusCode=400;return res.end(JSON.stringify({ok:false,message:"A valid fixture ID is required"}));}
 try{const url=new URL("https://api.oddspapi.io/v4/fixture");url.searchParams.set("apiKey",key);url.searchParams.set("fixtureId",id);url.searchParams.set("language","en");
 const r=await fetch(url,{headers:{Accept:"application/json"}});const data=await r.json().catch(()=>({}));
 if(!r.ok){res.statusCode=r.status;return res.end(JSON.stringify({ok:false,message:"Could not verify fixture status"}));}
 return res.end(JSON.stringify({ok:true,fixtureId:data.fixtureId,statusId:data.statusId,statusName:data.statusName,startTime:data.startTime,updatedAt:data.updatedAt}));
 }catch(_){res.statusCode=502;return res.end(JSON.stringify({ok:false,message:"Could not verify fixture status"}));}
};
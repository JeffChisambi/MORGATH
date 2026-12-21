import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { createPlaces } from './src/places.js';
import { exportLeads } from './src/export.js';
import { enrichWebsite } from './src/enrichment.js';
import { auditWebsite } from './src/audit.js';

const port=Number(process.env.PORT||3000), key=process.env.GOOGLE_MAPS_API_KEY;
function limit(name,fallback){const n=Number(process.env[name]);return Number.isSafeInteger(n)&&n>0?n:fallback}
const maxRequests=limit('MAX_GOOGLE_REQUESTS_PER_SEARCH',6),monthlyLimit=limit('MAX_GOOGLE_REQUESTS_PER_MONTH',100);
const places=createPlaces({key,maxRequests,monthlyLimit});
let enrichments=0,activeEnrichments=0;const enrichmentLimit=limit('MAX_ENRICHMENTS_PER_PROCESS',25);
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
async function body(req,max=10000){let s='';for await(const c of req){s+=c;if(s.length>max)throw Error('Request too large')}return JSON.parse(s||'{}')}
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),path=url.pathname;
 if(path==='/api/config'&&req.method==='GET')return json(res,200,{configured:!!key,maxRequests,usage:{...places.usage(),enrichments,enrichmentLimit},browserMapKey:process.env.GOOGLE_MAPS_BROWSER_KEY||null});
 // Browser POST requests must originate from this host; this is not authentication.
 if(req.method==='POST'&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return json(res,403,{error:'Cross-origin request rejected.'});
 if(path==='/api/search'&&req.method==='POST')return json(res,200,await places.search(await body(req)));
 if(path==='/api/export'&&req.method==='POST'){const input=await body(req,1000000);const data=await exportLeads(input.format,input);res.writeHead(200,{'Content-Type':input.format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename=prospect-leads.${input.format}`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(data);}
 if(path==='/api/audit'&&req.method==='POST'){if(activeEnrichments>=2||enrichments>=enrichmentLimit)return json(res,429,{error:'Website check limit reached.'});const input=await body(req);activeEnrichments++;enrichments++;try{return json(res,200,await auditWebsite(input.website));}finally{activeEnrichments--;}}
 if(path==='/api/enrich'&&req.method==='POST'){if(activeEnrichments>=2)return json(res,429,{error:'Too many enrichment operations in progress.'});if(enrichments>=enrichmentLimit)return json(res,429,{error:'Enrichment process limit reached.'});const input=await body(req);activeEnrichments++;enrichments++;try{return json(res,200,await enrichWebsite(input.website));}finally{activeEnrichments--;}}
 if(path==='/api/place'&&req.method==='POST'){const input=await body(req);return json(res,200,await places.detail(input.id));}
 if(req.method!=='GET')return json(res,405,{error:'Method not allowed'});
 const files={'/':'public/index.html','/app.js':'public/app.js','/style.css':'public/style.css','/qualification.js':'src/qualification.js','/leads.js':'src/leads.js','/insights.js':'src/insights.js'};if(!files[path])return json(res,404,{error:'Not found'});
 const data=await readFile(files[path]);res.writeHead(200,{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(data);
 }catch(e){json(res,400,{error:e.message||'Unexpected error'});}});
server.listen(port,'0.0.0.0',()=>console.log(`Prospect running on ${port}`));

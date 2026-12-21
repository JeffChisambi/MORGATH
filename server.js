import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createPlaces } from './src/places.js';
import { exportLeads } from './src/export.js';
import { enrichWebsite } from './src/enrichment.js';
import { auditWebsite } from './src/audit.js';
import { createAuth } from './src/auth.js';
import QRCode from 'qrcode';

function limit(value,fallback){const n=Number(value);return Number.isSafeInteger(n)&&n>0?n:fallback}
const json=(res,status,data,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...headers});res.end(JSON.stringify(data))};
async function body(req,max=10000){if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw Error('Content-Type must be application/json.');let size=0,chunks=[];for await(const c of req){size+=c.length;if(size>max)throw Error('Request too large.');chunks.push(c)}return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}')}
function sameOrigin(req,secure){try{const origin=new URL(req.headers.origin);return origin.host===req.headers.host&&origin.protocol===(secure?'https:':'http:')}catch{return false}}
function cookieValue(req,name){const pairs=(req.headers.cookie||'').split(';').map(v=>v.trim().split('='));const matches=pairs.filter(v=>v[0]===name);return matches.length===1?matches[0][1]:null}
export async function createApplication(options={}){
 const env=process.env,key=options.key??env.GOOGLE_MAPS_API_KEY,secure=options.cookieSecure??(env.ALLOW_INSECURE_COOKIES!=='true');
const cookieName=secure?'__Host-prospect_session':'prospect_session',challengeName=secure?'__Host-prospect_mfa':'prospect_mfa';
 const cookie=(token,clear=false,challenge=false)=>`${challenge?challengeName:cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; ${secure?'Secure; ':''}Max-Age=${clear?0:challenge?300:43200}`;
 const auth=await createAuth({dbPath:options.dbPath??env.ACCOUNTS_DB_PATH??'data/accounts.sqlite',adminEmail:options.adminEmail??env.ADMIN_EMAIL,adminPassword:options.adminPassword??env.ADMIN_PASSWORD,mfaKey:options.mfaKey??env.MFA_ENCRYPTION_KEY});
 const maxRequests=limit(env.MAX_GOOGLE_REQUESTS_PER_SEARCH,6),monthlyLimit=limit(env.MAX_GOOGLE_REQUESTS_PER_MONTH,100),places=createPlaces({key,maxRequests,monthlyLimit});
 let enrichments=0,activeEnrichments=0;const enrichmentLimit=limit(env.MAX_ENRICHMENTS_PER_PROCESS,25);
 const throttle=(req,scope='login',max=10)=>auth.rate(scope,req.socket.remoteAddress||'unknown',max);
 const files={'/':'public/landing.html','/app':'public/index.html','/landing.css':'public/landing.css','/landing.js':'public/landing.js','/hero-atmosphere.png':'public/hero-atmosphere.png','/hero-motion.mp4':'public/hero-motion.mp4','/login':'public/login.html','/login.js':'public/login.js','/app.js':'public/app.js','/style.css':'public/style.css','/qualification.js':'src/qualification.js','/leads.js':'src/leads.js','/insights.js':'src/insights.js'};
 const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),path=url.pathname,token=cookieValue(req,cookieName),user=auth.session(token);
  if(req.method!=='GET'&&!sameOrigin(req,secure))return json(res,403,{error:'A same-origin request is required.'});
  if(path==='/api/auth/setup'&&req.method==='GET')return json(res,200,{configured:auth.configured()});
  if(path==='/api/auth/login'&&req.method==='POST'){if(!throttle(req))return json(res,429,{error:'Too many attempts. Please try again later.'});if(!auth.configured())return json(res,503,{error:'No administrator configured. Set ADMIN_EMAIL and ADMIN_PASSWORD on the server.'});const input=await body(req);const result=await auth.login(input.email,input.password);if(!result){auth.audit('login',null,null,'failed');return json(res,401,{error:'Invalid email or password.'})}if(result.mfaRequired)return json(res,200,{mfaRequired:true},{'Set-Cookie':cookie(result.challenge,false,true)});auth.audit('login',result.user.id);return json(res,200,{user:result.user},{'Set-Cookie':[cookie(result.token),cookie('',true,true)]})}
  if(path==='/api/auth/mfa/verify'&&req.method==='POST'){if(!throttle(req,'mfa'))return json(res,429,{error:'Too many attempts. Please try again later.'});const input=await body(req),result=auth.verifyChallenge(cookieValue(req,challengeName),input.code);if(!result){auth.audit('mfa_login',null,null,'failed');return json(res,401,{error:'Invalid or expired verification.'})}auth.audit('mfa_login',result.user.id);return json(res,200,{user:result.user},{'Set-Cookie':[cookie(result.token),cookie('',true,true)]})}
  if(path.startsWith('/api/')&&!user)return json(res,401,{error:'Sign in required.'});
  if(path.startsWith('/api/')&&!throttle(req,'api',300))return json(res,429,{error:'Request limit reached. Please try again later.'});
  if(path==='/api/auth/me'&&req.method==='GET')return json(res,200,{user,mfaAvailable:auth.mfaAvailable});
  if(path==='/api/auth/logout'&&req.method==='POST'){auth.audit('logout',user.id);auth.logout(token);return json(res,200,{ok:true},{'Set-Cookie':[cookie('',true),cookie('',true,true)]})}
  if(path==='/api/auth/password'&&req.method==='POST'){if(!throttle(req,'sensitive'))return json(res,429,{error:'Too many attempts. Please try again later.'});const input=await body(req);try{await auth.changePassword(user.id,input.currentPassword,input.newPassword);auth.audit('password_changed',user.id,user.id);return json(res,200,{ok:true},{'Set-Cookie':cookie('',true)})}catch(error){auth.audit('password_changed',user.id,user.id,'failed');throw error}}
  if(path==='/api/auth/mfa/setup'&&req.method==='POST'){if(!throttle(req,'mfa_setup'))return json(res,429,{error:'Too many attempts.'});const input=await body(req);try{const info=await auth.beginMfa(user.id,input.password);auth.audit('mfa_setup_started',user.id);return json(res,200,{secret:info.secret,qr:await QRCode.toDataURL(info.uri)})}catch(error){auth.audit('mfa_setup_started',user.id,user.id,'failed');throw error}}
  if(path==='/api/auth/mfa/confirm'&&req.method==='POST'){if(!throttle(req,'mfa_setup'))return json(res,429,{error:'Too many attempts.'});const input=await body(req);try{const codes=auth.confirmMfa(user.id,input.code);auth.audit('mfa_enabled',user.id,user.id);return json(res,200,{codes},{'Set-Cookie':cookie('',true)})}catch(error){auth.audit('mfa_enabled',user.id,user.id,'failed');throw error}}
  if(path==='/api/auth/mfa/disable'&&req.method==='POST'){if(!throttle(req,'mfa_sensitive'))return json(res,429,{error:'Too many attempts.'});const input=await body(req);try{await auth.disableMfa(user.id,input.password,input.code);auth.audit('mfa_disabled',user.id,user.id);return json(res,200,{ok:true},{'Set-Cookie':cookie('',true)})}catch(error){auth.audit('mfa_disabled',user.id,user.id,'failed');throw error}}
  if(path==='/api/auth/mfa/recovery'&&req.method==='POST'){if(!throttle(req,'mfa_sensitive'))return json(res,429,{error:'Too many attempts.'});const input=await body(req);try{const codes=await auth.rotateRecovery(user.id,input.password,input.code);auth.audit('recovery_codes_rotated',user.id,user.id);return json(res,200,{codes})}catch(error){auth.audit('recovery_codes_rotated',user.id,user.id,'failed');throw error}}
  if(path.startsWith('/api/team/')){if(user.role!=='admin'){auth.audit('team_access',user.id,null,'denied');return json(res,403,{error:'Administrator access required.'})}
   if(path==='/api/team/users'&&req.method==='GET')return json(res,200,{users:auth.list()});
   if(path==='/api/team/users'&&req.method==='POST'){try{const created=await auth.add(await body(req),user.id);auth.audit('account_created',user.id,created.id);return json(res,201,{user:created})}catch(error){auth.audit('account_created',user.id,null,'failed');throw error}}
   if(path==='/api/team/update'&&req.method==='POST'){const input=await body(req);try{const updated=auth.update(input.id,input);auth.audit('account_updated',user.id,updated.id);return json(res,200,{user:updated})}catch(error){auth.audit('account_updated',user.id,null,'failed');throw error}}
   if(path==='/api/team/reset-password'&&req.method==='POST'){const input=await body(req);try{if(!throttle(req,'sensitive'))return json(res,429,{error:'Too many attempts.'});await auth.reauthenticate(user.id,input.actorPassword,input.actorCode);await auth.resetPassword(input.id,input.password,user.id);auth.audit('password_reset',user.id,input.id);return json(res,200,{ok:true})}catch(error){auth.audit('password_reset',user.id,null,'failed');throw error}}
   if(path==='/api/team/reset-mfa'&&req.method==='POST'){if(!throttle(req,'mfa_sensitive'))return json(res,429,{error:'Too many attempts.'});const input=await body(req);try{await auth.resetMfa(user.id,input.id,input.password,input.code);auth.audit('mfa_admin_reset',user.id,input.id);return json(res,200,{ok:true})}catch(error){auth.audit('mfa_admin_reset',user.id,input.id||null,'failed');throw error}}
   if(path==='/api/team/audit'&&req.method==='GET')return json(res,200,{events:auth.events()});
   return json(res,404,{error:'Not found.'});
  }
  if(path==='/api/config'&&req.method==='GET')return json(res,200,{configured:!!key,maxRequests,usage:{...places.usage(),enrichments,enrichmentLimit},browserMapKey:env.GOOGLE_MAPS_BROWSER_KEY||null});
  if(path==='/api/search'&&req.method==='POST')return json(res,200,await places.search(await body(req)));
  if(path==='/api/export'&&req.method==='POST'){const input=await body(req,1000000);const data=await exportLeads(input.format,input);res.writeHead(200,{'Content-Type':input.format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename=prospect-leads.${input.format}`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(data)}
  if((path==='/api/audit'||path==='/api/enrich')&&req.method==='POST'){if(activeEnrichments>=2||enrichments>=enrichmentLimit)return json(res,429,{error:'Website check limit reached.'});const input=await body(req);activeEnrichments++;enrichments++;try{return json(res,200,await (path==='/api/audit'?auditWebsite(input.website):enrichWebsite(input.website)))}finally{activeEnrichments--}}
  if(path==='/api/place'&&req.method==='POST'){const input=await body(req);return json(res,200,await places.detail(input.id))}
  if(req.method!=='GET')return json(res,405,{error:'Method not allowed.'});
  if(path==='/app'&&!user){res.writeHead(302,{Location:'/login','Cache-Control':'no-store'});return res.end()}
  if(path==='/login'&&user){res.writeHead(302,{Location:'/app','Cache-Control':'no-store'});return res.end()}
  if(!files[path])return json(res,404,{error:'Not found.'});
  if(!user&&!['/','/login','/login.js','/style.css','/landing.css','/landing.js','/hero-atmosphere.png','/hero-motion.mp4'].includes(path))return json(res,401,{error:'Sign in required.'});
  const data=await readFile(files[path]);
  if(path==='/hero-motion.mp4'){
   const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
   if(req.headers.range){const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);if(!match||(!match[1]&&!match[2])){res.writeHead(416,{...headers,'Content-Range':`bytes */${data.length}`});return res.end()}let start,end;if(!match[1]){const length=Number(match[2]);start=Math.max(data.length-length,0);end=data.length-1}else{start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),data.length-1):data.length-1}if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=data.length||start>end){res.writeHead(416,{...headers,'Content-Range':`bytes */${data.length}`});return res.end()}res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${data.length}`,'Content-Length':end-start+1});return res.end(data.subarray(start,end+1))}
   res.writeHead(200,{...headers,'Content-Length':data.length});return res.end(data);
  }
  res.writeHead(200,{'Content-Type':path.endsWith('.js')?'text/javascript; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':path.endsWith('.png')?'image/png':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(data);
 }catch(error){json(res,400,{error:error.message||'Unexpected error.'})}});
 server.headersTimeout=15000;server.requestTimeout=30000;
 return {server,auth};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{process.loadEnvFile?.()}catch{}const {server}=await createApplication();const port=Number(process.env.PORT||3000);server.listen(port,'0.0.0.0',()=>console.log(`Prospect running on ${port}`));}

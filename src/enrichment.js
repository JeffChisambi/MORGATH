import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import ipaddr from 'ipaddr.js';
import robotsParser from 'robots-parser';
import {Parser} from 'htmlparser2';

const agent='ProspectDiscovery';
export function safePublicAddress(ip){try{let parsed=ipaddr.parse(ip);if(parsed.kind()==='ipv6'&&parsed.isIPv4MappedAddress())parsed=parsed.toIPv4Address();return parsed.range()==='unicast'}catch{return false}}
export function cleanWebsite(raw){let u;try{u=new URL(raw)}catch{throw Error('Invalid website URL.')};if(!['http:','https:'].includes(u.protocol)||u.username||u.password||(u.port&&u.port!==(u.protocol==='https:'?'443':'80')))throw Error('Only public HTTP(S) websites on standard ports are supported.');u.hash='';u.search='';return u}
export async function requestPage(u,max=300000){
 const records=await dns.lookup(u.hostname,{all:true,verbatim:true});if(!records.length||records.some(r=>!safePublicAddress(r.address)))throw Error('Website resolved to a non-public address.');const record=records.find(r=>r.family===4);if(!record)throw Error('Website has no public IPv4 address.');
 return new Promise((resolve,reject)=>{let done=false;const finish=(err,result)=>{if(done)return;done=true;err?reject(err):resolve(result)};
  const req=(u.protocol==='https:'?https:http).get(u,{headers:{'User-Agent':`${agent}/1.0`,Accept:'text/html,text/plain;q=0.9','Accept-Encoding':'identity'},family:4,lookup:(_name,_opts,cb)=>cb(null,record.address,4)},res=>{let size=0,chunks=[];res.on('data',chunk=>{size+=chunk.length;if(size>max){res.destroy();finish(Error('Website response too large.'))}else chunks.push(chunk)});res.on('end',()=>finish(null,{status:res.statusCode,type:res.headers['content-type']||'',body:Buffer.concat(chunks).toString('utf8')}));res.on('error',e=>finish(e))});req.setTimeout(8000,()=>req.destroy(Error('Website request timed out.')));req.on('error',e=>finish(e));
 });
}
// Extract only explicitly published mailto and tel links; never guess or imply ownership.
export function extract(html,pageUrl){const emails=[],phones=[],contacts=[];let inIgnored=0;const parser=new Parser({onopentag(name,attrs){if(['script','style','noscript'].includes(name))inIgnored++;if(inIgnored||name!=='a'||!attrs.href)return;const href=attrs.href.trim();if(/^mailto:/i.test(href)){let value;try{value=decodeURIComponent(href.slice(7).split('?')[0]).trim()}catch{return}if(/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(value))emails.push(value)}else if(/^tel:/i.test(href)){let value;try{value=decodeURIComponent(href.slice(4).split('?')[0]).trim()}catch{return}if(/^[+\d(). -]{6,30}$/.test(value))phones.push(value)}else{try{const u=new URL(href,pageUrl),base=new URL(pageUrl);if(u.origin===base.origin&&!u.search&&/\b(contact|contacts|contact-us|contactus)\b/i.test(u.pathname)){u.hash='';contacts.push(u.href)}}catch{}}},onclosetag(name){if(['script','style','noscript'].includes(name)&&inIgnored)inIgnored--}},{decodeEntities:true});parser.write(html);parser.end();return {emails:[...new Set(emails)],phones:[...new Set(phones)],contactPages:[...new Set(contacts)]}}
export async function enrichWebsite(raw,{get=requestPage}={}){
 const url=cleanWebsite(raw),robotsUrl=new URL('/robots.txt',url),robotsResponse=await get(robotsUrl,100000);
 if(![200,404,410].includes(robotsResponse.status))throw Error('Could not verify robots.txt permission; enrichment skipped.');
 const robots=robotsParser(robotsUrl.href,robotsResponse.status===200?robotsResponse.body:'');
 const pages=[],emails=[],phones=[];
 async function visit(u){if(robots.isAllowed(u.href,agent)!==true)throw Error('Website robots.txt does not permit this page.');const result=await get(u);if(result.status!==200||!/^text\/html\b/i.test(result.type))throw Error('Website returned an unsupported or inaccessible page.');const found=extract(result.body,u.href);pages.push(u.href);for(const e of found.emails)emails.push({value:e,source:u.href,verification:'Publicly listed; ownership unverified'});for(const p of found.phones)phones.push({value:p,source:u.href,verification:'Publicly listed; ownership unverified'});return found}
 const first=await visit(url);if(first.contactPages[0]&&first.contactPages[0]!==url.href){const next=new URL(first.contactPages[0]);if(robots.isAllowed(next.href,agent)===true){try{await visit(next)}catch{/* Keep valid findings from the first page. */}}}
 return {emails,phones,pages,note:'Only explicit mailto and tel links were checked. No result does not prove absence.'};
}

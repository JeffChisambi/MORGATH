// Query the Internet Archive CDX index for the listed host's homepage. This is
// public archival evidence, not a site launch date or proof of site ownership.
export async function findHomepageSnapshot(website,{fetcher=fetch}={}){
 let homepage;
 try{const u=new URL(website);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||!u.hostname||u.port)return {status:'unavailable'};homepage=`${u.protocol}//${u.host}/`;}catch{return {status:'unavailable'}}
 const endpoint=new URL('https://web.archive.org/cdx/search/cdx');
 endpoint.search=new URLSearchParams({url:homepage,output:'json',fl:'timestamp',filter:'statuscode:200',limit:'1'}).toString();
 try{
  const response=await fetcher(endpoint,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(6000)});
  if(!response.ok)return {status:'unavailable'};
  const data=await response.json();if(!Array.isArray(data))return {status:'unavailable'};
  if(data.length===0||(data.length===1&&Array.isArray(data[0])&&data[0][0]==='timestamp'))return {status:'not_found',homepage};
  const rows=data.filter(row=>Array.isArray(row)&&/^\d{14}$/.test(row[0]));if(!rows.length)return {status:'unavailable'};
  const stamp=rows[0][0],date=`${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}`;
  const parsed=new Date(`${date}T00:00:00Z`);if(Number.isNaN(parsed.valueOf())||parsed.toISOString().slice(0,10)!==date)return {status:'unavailable'};
  return {status:'found',date,homepage,source:`https://web.archive.org/web/${stamp}/${homepage}`};
 }catch{return {status:'unavailable'}}
}

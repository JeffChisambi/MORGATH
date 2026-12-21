import { evaluate } from './qualification.js';
import { findHomepageSnapshot } from './archive.js';

export const SEARCH_FIELDS='places.id,places.displayName,places.formattedAddress,places.location,places.primaryTypeDisplayName,places.googleMapsUri,places.websiteUri,places.nationalPhoneNumber,places.rating,places.userRatingCount,places.regularOpeningHours,places.editorialSummary,places.photos,nextPageToken';
export const DETAIL_FIELDS='id,displayName,formattedAddress,location,primaryTypeDisplayName,googleMapsUri,websiteUri,nationalPhoneNumber,rating,userRatingCount,regularOpeningHours,editorialSummary,photos';
export const CRITERIA=['no_website','has_website','has_phone','no_phone','low_reviews','low_rating','no_reviews','missing_hours','missing_description','no_photos','incomplete','no_email','has_email'];
export function distanceKm(a,b){const rad=Math.PI/180;const dLat=(b.latitude-a.latitude)*rad,dLng=(b.longitude-a.longitude)*rad;const h=Math.sin(dLat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dLng/2)**2;return 6371.0088*2*Math.asin(Math.min(1,Math.sqrt(h)))}
export function createPlaces({key, maxRequests=6, monthlyLimit=100, fetcher=fetch, now=()=>new Date(), archiveLookup=findHomepageSnapshot, maxArchiveLookups=20}) {
 let month='',requests=0,searches=0,placesRetrieved=0;
 function refresh(){const current=now().toISOString().slice(0,7);if(current!==month){month=current;requests=0;searches=0;placesRetrieved=0}}
 function usage(){refresh();return {month,requests,searches,placesRetrieved,monthlyLimit,remaining:Math.max(0,monthlyLimit-requests)};}
 async function call(path,options,mask,budget){
  if(!key)throw new Error('Google Places is not configured. Add GOOGLE_MAPS_API_KEY to the server environment.');
  let attempt=0;
  while(true){
   refresh();if(requests>=monthlyLimit)throw new Error('Monthly Google request limit reached.');
   if(budget&&budget.used>=maxRequests)throw new Error('Search request limit reached.');
   requests++;if(budget)budget.used++;
   const response=await fetcher(`https://places.googleapis.com/v1/${path}`,{...options,headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':mask},signal:AbortSignal.timeout(20000)});
   if(response.ok)return response.json();
   if((response.status===429||response.status===503)&&attempt<2&&(!budget||budget.used<maxRequests)&&requests<monthlyLimit){
    const retryAfter=Number(response.headers?.get?.('retry-after'));const delay=Number.isFinite(retryAfter)&&retryAfter>0?Math.min(retryAfter*1000,3000):250*2**attempt;attempt++;await new Promise(resolve=>setTimeout(resolve,delay));continue;
   }
   let message=`Google Places request failed (${response.status}).`;try{const e=await response.json();message=e.error?.message||message}catch{}throw new Error(message);
  }
 }
 async function search(input){
  const terms=String(input.terms||'').split(',').map(x=>x.trim()).filter(Boolean);const locations=String(input.location||'').split(';').map(x=>x.trim()).filter(Boolean);
  if(!terms.length||!locations.length)throw Error('Enter at least one search term and location.');
  if(terms.length>5||locations.length>5||terms.some(x=>x.length>120)||locations.some(x=>x.length>120))throw Error('Use up to five terms and locations, each under 120 characters.');
  if(!Array.isArray(input.criteria)||input.criteria.some(x=>!CRITERIA.includes(x))||!['AND','OR'].includes(input.logic))throw Error('Invalid qualification criteria.');
  let archiveFilter=null;
  if(input.archiveFilter!=null){const {operator,date}=input.archiveFilter;const d=typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)?new Date(`${date}T00:00:00Z`):new Date(NaN);if(!['before','on_or_after'].includes(operator)||Number.isNaN(d.valueOf())||d.toISOString().slice(0,10)!==date)throw Error('Choose a valid archive date and comparison.');archiveFilter={operator,date}}
  let area=null;
  if(input.area!==null&&input.area!==undefined){const {latitude,longitude,radiusKm}=input.area;if(!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180||!Number.isFinite(radiusKm)||radiusKm<1||radiusKm>50)throw Error('Select a valid map centre and radius between 1 and 50 km.');area={latitude,longitude,radiusKm}}
  refresh();searches++;let truncated=false;const budget={used:0},places=new Map();
  for(const location of locations)for(const term of terms){let token;do{
   if(budget.used>=maxRequests){truncated=true;break;}
   const payload={textQuery:`${term} in ${location}`,pageSize:20,...(area?{locationBias:{circle:{center:{latitude:area.latitude,longitude:area.longitude},radius:area.radiusKm*1000}}}:{}),...(token?{pageToken:token}:{})};
   const data=await call('places:searchText',{method:'POST',body:JSON.stringify(payload)},SEARCH_FIELDS,budget);
   for(const p of data.places||[]){placesRetrieved++;if(p.id&&!places.has(p.id))places.set(p.id,p)}token=data.nextPageToken;
  }while(token)}
  let outsideArea=0;const candidates=[];for(const p of places.values()){
   let areaStatus=null;if(area){if(Number.isFinite(p.location?.latitude)&&Number.isFinite(p.location?.longitude)){areaStatus=distanceKm(area,p.location)<=area.radiusKm?'inside':'outside';if(areaStatus==='outside'){outsideArea++;continue}}else areaStatus='unknown'}
   candidates.push({...p,areaStatus});
  }
  let archiveChecked=0,archiveLimited=0;
  if(archiveFilter){
   const cache=new Map();let next=0;
   async function worker(){while(next<candidates.length){const p=candidates[next++];if(!p.websiteUri){p.archiveEvidence={status:'unavailable'};continue}let homepage;try{const u=new URL(p.websiteUri);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port)throw Error();homepage=`${u.protocol}//${u.host}/`}catch{p.archiveEvidence={status:'unavailable'};continue}
    if(!cache.has(homepage)){if(cache.size>=maxArchiveLookups){archiveLimited++;p.archiveEvidence={status:'limit'};continue}archiveChecked++;cache.set(homepage,Promise.resolve().then(()=>archiveLookup(homepage)).catch(()=>({status:'unavailable'})))}p.archiveEvidence=await cache.get(homepage);
   }}
   await Promise.all(Array.from({length:Math.min(3,candidates.length)},()=>worker()));
  }
  const results=candidates.map(p=>{const qualification=evaluate(p,input.criteria,input.logic,archiveFilter);if(p.areaStatus==='unknown'){qualification.checks.push({criterion:'area',label:'Within selected radius',value:null});if(qualification.status==='Qualified')qualification.status='Needs review'}return {...p,qualification}});
  return {results,requests:budget.used,truncated,discovered:places.size,outsideArea,archiveChecked,archiveLimited,usage:usage()};
 }
 async function detail(id){if(typeof id!=='string'||!/^[-_a-zA-Z0-9]{1,300}$/.test(id))throw new Error('Invalid Place ID.');return call(`places/${encodeURIComponent(id)}`,{method:'GET'},DETAIL_FIELDS)}
 return {search,detail,usage};
}

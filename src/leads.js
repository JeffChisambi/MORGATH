// Exports contain only Place IDs and user-authored CRM metadata, never Google content.
export const EXPORT_FIELDS={id:'Place ID',status:'Status',notes:'Notes',tags:'Tags',list:'List',assignee:'Assignee',followUp:'Follow-up date',added:'Saved at',history:'Communication history',contacts:'Website contacts and provenance'};
export function csv(leads,fields=Object.keys(EXPORT_FIELDS)){
 const chosen=fields.filter(f=>Object.hasOwn(EXPORT_FIELDS,f));
 const cell=v=>{let s=String(v??'');if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s;return `"${s.replaceAll('"','""')}"`};
 return '\ufeff'+[chosen.map(f=>cell(EXPORT_FIELDS[f])).join(','),...leads.map(l=>chosen.map(f=>cell(f==='history'?(l.history||[]).map(x=>`${x.date}: ${x.text}`).join(' | '):f==='contacts'?(l.contacts||[]).map(x=>`${x.type}: ${x.value} | ${x.source} | ${x.verification} | ${x.checkedAt}`).join(' ; '):l[f])).join(','))].join('\r\n');
}
export function newLead(id,now=new Date().toISOString()){return {id,status:'New',notes:'',tags:'',list:'',assignee:'',followUp:'',added:now,history:[],contacts:[]}}

import {zipSync,strToU8} from 'fflate';
import PDFDocument from 'pdfkit';
import {EXPORT_FIELDS} from './leads.js';
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const value=(lead,key)=>key==='contacts'?(Array.isArray(lead.contacts)?lead.contacts.map(x=>`${x.type||''}: ${x.value||''} | ${x.source||''} | ${x.verification||''} | ${x.checkedAt||''}`).join(' ; '):''):key==='history'?(Array.isArray(lead.history)?lead.history.map(h=>`${h.date||''}: ${h.text||''}`).join(' | '):''):lead[key]??'';
function validated(input){
 if(!Array.isArray(input.leads)||input.leads.length>500||!Array.isArray(input.fields)||!input.fields.length||input.fields.some(f=>!Object.hasOwn(EXPORT_FIELDS,f)))throw Error('Choose valid fields and up to 500 leads.');
 const fields=[...new Set(input.fields)];return {fields,rows:input.leads.map(l=>fields.map(f=>String(value(l||{},f)).slice(0,5000)))};
}
export async function exportLeads(format,input){
 const {fields,rows}=validated(input);const headings=fields.map(f=>EXPORT_FIELDS[f]);
 if(format==='xlsx'){
  const col=i=>{let n=i+1,s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}return s};
  const table=[headings,...rows].map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>`<c r="${col(j)}${i+1}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`).join('');
  const files={
   '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
   '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
   'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Leads" sheetId="1" r:id="rId1"/></sheets></workbook>',
   'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
   'xl/worksheets/sheet1.xml':`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${table}</sheetData></worksheet>`};
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))));
 }
 if(format==='pdf')return new Promise((resolve,reject)=>{try{const doc=new PDFDocument({margin:45,info:{Title:'Prospect leads'}}),chunks=[];doc.on('data',chunk=>chunks.push(chunk));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',reject);doc.fontSize(18).text('Prospect leads');doc.fontSize(9).fillColor('#666').text('Place IDs and user-authored lead information. Google Places details are not included.').moveDown();for(const [i,row] of rows.entries()){doc.fillColor('#252533').fontSize(11).text(`Lead ${i+1}`,{continued:false});row.forEach((v,j)=>doc.fontSize(9).text(`${headings[j]}: ${v||'—'}`));doc.moveDown()}doc.end()}catch(error){reject(error)}});
 throw Error('Unsupported export format.');
}

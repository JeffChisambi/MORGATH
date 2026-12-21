// An omitted Places field is not evidence of absence. Only positive, observable
// values and numeric thresholds are decisive; negative claims remain unknown.
export function evaluate(p,criteria,logic='AND',archiveFilter=null){
 const tests={
 no_website:()=>p.websiteUri?false:null,has_website:()=>p.websiteUri?true:null,
 has_phone:()=>p.nationalPhoneNumber?true:null,no_phone:()=>p.nationalPhoneNumber?false:null,
 low_reviews:()=>typeof p.userRatingCount==='number'?p.userRatingCount<10:null,
 no_reviews:()=>typeof p.userRatingCount==='number'?p.userRatingCount===0:null,
 low_rating:()=>typeof p.rating==='number'?p.rating<3.5:null,
 missing_hours:()=>p.regularOpeningHours?false:null,missing_description:()=>p.editorialSummary?false:null,
 no_photos:()=>p.photos?.length?false:null,incomplete:()=>null,no_email:()=>p.enrichment?.emails?.length?false:null,has_email:()=>p.enrichment?.emails?.length?true:null
 };
 const labels={no_website:'No website',has_website:'Website available',has_phone:'Phone available',no_phone:'No phone',low_reviews:'Fewer than 10 reviews',no_reviews:'No reviews',low_rating:'Rating below 3.5',missing_hours:'Missing hours',missing_description:'Missing description',no_photos:'No photos',incomplete:'Incomplete profile',no_email:'No email',has_email:'Email available'};
 const checks=criteria.map(c=>({criterion:c,label:labels[c],value:tests[c]?.()??null}));
 if(archiveFilter){const snapshot=p.archiveEvidence?.status==='found'?p.archiveEvidence.date:null;checks.push({criterion:'archive_date',label:`Earliest homepage snapshot ${archiveFilter.operator==='before'?'before':'on or after'} ${archiveFilter.date}`,value:snapshot?(archiveFilter.operator==='before'?snapshot<archiveFilter.date:snapshot>=archiveFilter.date):null});}
 let status='Qualified'; if(checks.length){if(logic==='AND')status=checks.some(x=>x.value===false)?'Not qualified':checks.some(x=>x.value===null)?'Needs review':'Qualified';else status=checks.some(x=>x.value===true)?'Qualified':checks.some(x=>x.value===null)?'Needs review':'Not qualified';}
 return {status,checks};
}

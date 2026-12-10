import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../backend/functions/gav-fs12/index.ts",import.meta.url),"utf8");
const code=src.slice(src.indexOf("function normalize("),src.indexOf("async function authorized(")).replace(/:unknown\b|:any\[\]|:any\b/g,"").replace(/\):(?:"[^"]+"\|)*null\{/g,"){").replace(/new Set<number>/g,"new Set").replace(/new Map<string,string>/g,"new Map");
const inactivity=new Function(code+"\nreturn fs12Inactivity;")();
const months=[{"year":2025,"month":12,"key":"2025-12"},{"year":2026,"month":1,"key":"2026-01"},{"year":2026,"month":2,"key":"2026-02"},{"year":2026,"month":3,"key":"2026-03"},{"year":2026,"month":4,"key":"2026-04"},{"year":2026,"month":5,"key":"2026-05"},{"year":2026,"month":6,"key":"2026-06"},{"year":2026,"month":7,"key":"2026-07"},{"year":2026,"month":8,"key":"2026-08"},{"year":2026,"month":9,"key":"2026-09"},{"year":2026,"month":10,"key":"2026-10"},{"year":2026,"month":11,"key":"2026-11"}];const marks=[{"start_year":2026,"start_month":3,"end_year":null,"end_month":null}];const docs=[{"year":2026,"month":11,"file_name":"Relatório Folha 112026.pdf","category":"FOLHA","mime_type":"application/pdf","relative_path":"X2026/112026","review_status":"APROVADO"}];
assert.deepEqual([...inactivity(months,marks,docs,[]).keys()],["2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10"]);assert.equal(inactivity(months,[],docs,[]).size,0);assert.equal(inactivity(months,marks,[],[{year:2026,month:5,report_totals:{vencimentosCents:1000}}]).size,2);assert.equal(inactivity(months,[{...marks[0],end_year:2026,end_month:4}],[],[]).size,2);
console.log("FS12 inactivity: início, fim, retomada e dado positivo — OK");

const annualOnly=[{start_year:2026,start_month:13,end_year:null,end_month:null}];
assert.equal(inactivity([{year:2027,month:1,key:"2027-01"}],annualOnly,[],[]).size,0);
console.log("13º sem movimento não interrompe competências mensais futuras.");

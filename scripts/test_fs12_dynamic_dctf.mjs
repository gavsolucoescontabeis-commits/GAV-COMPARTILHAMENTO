import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseCppDctfComplete} from "../fs12-extract.js";
const src=readFileSync(new URL("../backend/functions/gav-fs12/index.ts",import.meta.url),"utf8");
const code=src.slice(src.indexOf("function periods("),src.indexOf("function normalize(")).replace("pa:string","pa").replace("const result:{year:number;month:number;key:string;inFactorR:boolean}[]=[];","const result=[];");
const periods=new Function("deny",code+"\nreturn periods;")(m=>{throw Error(m)});
for(const [pa,start,end] of [["2026-12","2025-11","2026-11"],["2027-01","2025-12","2026-12"],["2027-02","2026-01","2027-01"]]){const a=periods(pa);assert.equal(a.length,13);assert.equal(a[0].key,start);assert.equal(a.at(-1).key,end);assert.equal(a[0].inFactorR,false);assert.equal(a.filter(m=>m.inFactorR).length,12);}
const lines=["RELATÓRIO DA DECLARAÇÃO COMPLETA - DCTFWeb","Período apuração 08/2026","Código da Receita 1138-01 Descrição CP PATRONAL","Período Apuração Débito 08/2026","Débito Apurado 1.275,63","Deduções Retenção Lei 9711/98: 1.275,63","Saldo a Pagar 0,00","Código da Receita 1646-01 Descrição CP PATRONAL - GILRAT","Período Apuração Débito 08/2026","Débito Apurado 382,68","Código da Receita 2985-04 Descrição CPRB","Período Apuração Débito 08/2026","Débito Apurado 1.215,93"];
for(const input of [lines,lines.join(" ").split(/\s+/)]){const r=parseCppDctfComplete([{lines:input}],{year:2026,month:8});assert.equal(r.status,"OK");assert.equal(r.totals.cppTotalCents,165831);}
assert.equal(parseCppDctfComplete([{lines}],{year:2026,month:7}).status,"NO_TOTAL");
console.log("FS12: períodos móveis e declaração completa OK");

const kindSrc=src.slice(src.indexOf("function normalize("),src.indexOf("// Classify annual documents")).replace(/:unknown\b|:any\b/g,"").replace(/\):(?:"[^"]+"\|)*null\{/g,"){");
const kind=new Function(kindSrc+"\nreturn kind;")();
for(const file_name of ["DeclaracaoCompletaDCTFWEB 102026.pdf","DeclaracaoCompleta_DCTFWEB 102026.pdf","DeclaracaoCompleta_DCTF WEB 102026.pdf","ResumoDebitos_1022026.pdf"])assert.equal(kind({file_name,mime_type:"application/pdf",category:"FOLHA",year:2026,month:10,relative_path:"102026"}),"dctf");

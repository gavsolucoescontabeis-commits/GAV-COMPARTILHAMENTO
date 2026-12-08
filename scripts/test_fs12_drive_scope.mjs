import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../backend/functions/gav-drive-index/index.ts",import.meta.url),"utf8");
const code=src.slice(src.indexOf("function comp("),src.indexOf("Deno.serve(")).replace(/:any\b|:string\b/g,"");
const scope=new Function("function fail(msg){throw Error(msg)}\n"+code+"\nreturn fs12IndexScope;")();
const a=scope(["2026-03"],[]);assert.equal(a.folder("X2026/032026/ret"),true);assert.equal(a.folder("X2026/042026"),false);assert.equal(a.folder("X2025"),false);assert.equal(a.file("X2026/042026","Folha.pdf"),false);assert.equal(a.file("X2026/032026","Folha.pdf"),true);
const ann=scope(["2025-12"],[2025]);assert.equal(ann.folder("X2025/112025"),true);assert.equal(ann.file("X2025/112025/ret","RELATÓRIO FOLHA 1325.pdf"),true);assert.equal(ann.file("X2025/112025","Folha 112025.pdf"),false);assert.equal(ann.file("X2025/1325","DARF.pdf"),true);assert.equal(scope(undefined,undefined),null);assert.throws(()=>scope(["2026-03"],[2025]));
console.log("FS12: escopo do Drive e 13º deslocado — OK");

import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const portal=readFileSync(new URL("../portal.js",import.meta.url),"utf8");
const start=portal.indexOf('const PROCESSING_COMPETENCE_KEY=');
const end=portal.indexOf('let processingData=',start);
assert.ok(start>0&&end>start,"Bloco de preferência da competência não encontrado");
const code=portal.slice(start,end);
class FixedDate extends Date{
 constructor(...args){super(...(args.length?args:["2026-11-30T15:00:00.000Z"]));}
 static now(){return Date.parse("2026-11-30T15:00:00.000Z");}
}
const createStore=(initial,broken=false)=>{
 const map=new Map(initial?Object.entries(initial):[]);
 return {getItem:key=>{if(broken)throw Error("Bloqueado");return map.get(key)??null;},
  setItem:(key,val)=>{if(broken)throw Error("Bloqueado");map.set(key,String(val));},
  read:key=>map.get(key)};
};
const instance=store=>{
 const ctx=vm.createContext({localStorage:store,Date:FixedDate});
 return vm.runInContext(code+';({year:processingYear,month:processingMonth,'+
   'set:(year,month)=>{processingYear=year;processingMonth=month;saveProcessingCompetence()}})',ctx);
};
const storage=createStore();
const first=instance(storage);
assert.equal(first.year,2026);
assert.equal(first.month,10,"Sem preferência, mantém o padrão anterior do Processamento");
first.set(2026,11);
assert.equal(storage.read("gav-processing-last-competence"),"2026-11");
const second=instance(storage);
assert.equal(second.month,11,"A última competência deve permanecer após reabrir");
second.set(2027,13);
assert.equal(instance(storage).month,13,"Décimo terceiro também pode ser lembrado");
assert.equal(instance(storage).year,2027);
assert.equal(instance(createStore({"gav-processing-last-competence":"2026-14"})).month,10);
assert.equal(instance(createStore({"gav-processing-last-competence":"informação inválida"})).month,10);
assert.equal(instance(createStore({},true)).month,10,"Sem armazenamento disponível, tela continua abrindo");
assert.ok(portal.includes('processingMonth=Number(e.target.value);saveProcessingCompetence();'));
assert.ok(portal.includes('processingYear=Number(e.target.value);saveProcessingCompetence();'));
const changeOffice=portal.slice(portal.indexOf('async function changeOffice('),
 portal.indexOf('async function changeCompany('));
assert.ok(!/processing(?:Year|Month)\s*=/.test(changeOffice),"Troca de escritório não deve redefinir a competência");
console.log("Processamento: persistência do mês/ano, reabertura, 13º, troca de escritório e fallback OK.");

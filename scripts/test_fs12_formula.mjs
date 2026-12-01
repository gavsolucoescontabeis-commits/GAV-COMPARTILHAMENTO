import {strict as assert} from "node:assert";
import {compileFormula,calculateFormula,formulaTerms,formulaWarnings,DEFAULT_FORMULA}
 from "../fs12-formula.js";

const make=values=>({
 v:100000,v13:25000,vDoc:125000,bfg:135000,binss:100000,
 fgtsMensal:8000,fgts13:666,fgtsGuide:8666,
 cppEmployer:29391,cppRat:1469,cpp13:5250,cppTotal:30860,...values
});
assert.equal(DEFAULT_FORMULA,"TOTAL_VENCIMENTOS + FGTS_TOTAL + CPP_TOTAL");
const evaluated=calculateFormula(compileFormula(DEFAULT_FORMULA),make());
assert.equal(evaluated.status,"ok");
assert.equal(evaluated.cents,125000+8666+30860);
assert.equal(calculateFormula(compileFormula("CPP_EMPRESA + RAT"),make()).cents,30860);
assert.equal(calculateFormula(compileFormula("VENCIMENTOS + DECIMO_TERCEIRO"),make()).cents,125000);
assert.equal(calculateFormula(compileFormula("(TOTAL_VENCIMENTOS + FGTS_TOTAL) * 0,5"),make()).cents,
 Math.round((125000+8666)/2));
assert.equal(calculateFormula(compileFormula("CPP_TOTAL / 2 + 10"),make()).cents,20430);
assert.equal(calculateFormula(compileFormula("TOTAL_VENCIMENTOS - FGTS_TOTAL"),make()).cents,116334);
assert.equal(calculateFormula(compileFormula("FGTS_TOTAL + RAT"),make({fgtsGuide:null})).status,"missing");
assert.deepEqual(calculateFormula(compileFormula("FGTS_TOTAL"),make({fgtsGuide:null})).missing,
 ["FGTS_TOTAL"]);
assert.equal(calculateFormula(compileFormula("1 / (RAT - RAT)"),make()).status,"error");
for(const bad of ["", "TOTAL_VENCIMENTOS +", "FGTS_TOTAL + INVÁLIDO",
 "window.alert(1)","CPP_TOTAL;process.exit()","(FGTS_TOTAL + CPP_TOTAL","TOTAL_VENCIMENTOS **) RAT",
 "FGTS_TOTAL + 1.000,00","TOTAL_VENCIMENTOS FGTS_TOTAL"]){
 assert.throws(()=>compileFormula(bad),"Rejeitar fórmula malformada: "+bad);
}
const terms=formulaTerms(DEFAULT_FORMULA);
assert.ok(terms.has("TOTAL_VENCIMENTOS")&&terms.has("FGTS_TOTAL")&&terms.has("CPP_TOTAL"));
assert.equal(formulaTerms("CPP_TOTAL / 2").size,0);
assert.ok(formulaWarnings("FGTS_TOTAL + FGTS_MENSAL").length>0);
assert.ok(formulaWarnings("CPP_TOTAL + RAT").length>0);
assert.ok(formulaWarnings("TOTAL_VENCIMENTOS + VENCIMENTOS").length>0);
assert.ok(formulaWarnings("CPP_EMPRESA + CPP_13").length>0);
assert.equal(formulaWarnings(DEFAULT_FORMULA).length,0);
console.log("FS12: cálculo de fórmula configurável e proteções — OK.");

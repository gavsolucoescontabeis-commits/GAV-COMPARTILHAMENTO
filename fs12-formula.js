/**
 * FS12 — fórmula configurável para a COLUNA PROVISÓRIA do PGDAS-D.
 * O avaliador não usa eval/new Function: só admite nomes conhecidos,
 * números e operadores aritméticos. Entradas e saídas usam centavos,
 * números digitados na fórmula representam reais ou multiplicadores.
 */
export const DEFAULT_FORMULA="TOTAL_VENCIMENTOS + FGTS_TOTAL + CPP_TOTAL";
export const FORMULA_FIELDS=Object.freeze([
 {key:"VENCIMENTOS",label:"Vencimentos mensais",source:"v"},
 {key:"DECIMO_TERCEIRO",label:"13º integral",source:"v13"},
 {key:"TOTAL_VENCIMENTOS",label:"Vencimentos + 13º",source:"vDoc"},
 {key:"BASE_FGTS",label:"Base FGTS",source:"bfg"},
 {key:"BASE_INSS",label:"Base INSS empresa",source:"binss"},
 {key:"FGTS_MENSAL",label:"FGTS mensal",source:"fgtsMensal"},
 {key:"FGTS_13",label:"FGTS 13º",source:"fgts13"},
 {key:"FGTS_TOTAL",label:"FGTS total",source:"fgtsGuide"},
 {key:"CPP_EMPRESA",label:"CPP empresa",source:"cppEmployer"},
 {key:"RAT",label:"RAT",source:"cppRat"},
 {key:"CPP_13",label:"CPP 13º (já incluída na CPP)",source:"cpp13"},
 {key:"CPP_TOTAL",label:"CPP total",source:"cppTotal"}
]);
const known=new Set(FORMULA_FIELDS.map(f=>f.key));
const NUM=/^(?:\d+(?:[.,]\d+)?)/;
const NAME=/^[A-Z_][A-Z0-9_]*/;

export function formulaTerms(expression){
 const parts=String(expression||"").trim().toUpperCase().split(/\s*\+\s*/);
 return parts.length&&parts.every(k=>known.has(k))?new Set(parts):new Set();
}
export function formulaWarnings(expression){
 const keys=new Set((String(expression||"").toUpperCase().match(/[A-Z_][A-Z0-9_]*/g)||[]));
 const issues=[];
 if(keys.has("TOTAL_VENCIMENTOS")&&(keys.has("VENCIMENTOS")||keys.has("DECIMO_TERCEIRO")))
  issues.push("Vencimentos + 13º já inclui as parcelas separadas.");
 if(keys.has("FGTS_TOTAL")&&(keys.has("FGTS_MENSAL")||keys.has("FGTS_13")))
  issues.push("FGTS total já inclui FGTS mensal e 13º.");
 if(keys.has("CPP_TOTAL")&&(keys.has("CPP_EMPRESA")||keys.has("RAT")||keys.has("CPP_13")))
  issues.push("CPP total já inclui CPP empresa, RAT e CPP do 13º.");
 if(keys.has("CPP_13")&&(keys.has("CPP_EMPRESA")||keys.has("RAT")))
  issues.push("CPP empresa e RAT de dezembro já incluem o 13º; confira duplicidade.");
 return issues;
}

export function compileFormula(input){
 const expr=String(input||"").trim().toUpperCase();
 if(!expr||expr.length>240)throw Error("Informe uma fórmula com até 240 caracteres.");
 const tokens=[];
 for(let i=0;i<expr.length;){
  if(/\s/.test(expr[i])){i++;continue;}
  const part=expr.slice(i),number=part.match(NUM),name=part.match(NAME);
  if(number){
   tokens.push({type:"number",value:Number(number[0].replace(",","."))});
   i+=number[0].length;
  }else if(name){
   if(!known.has(name[0]))throw Error("Campo desconhecido: "+name[0]);
   tokens.push({type:"field",value:name[0]});i+=name[0].length;
  }else if("()+-*/".includes(expr[i])){
   tokens.push({type:expr[i]});i++;
  }else{
   throw Error("Símbolo não permitido na fórmula.");
  }
  if(tokens.length>120)throw Error("Fórmula muito extensa.");
 }
 let at=0;
 const accept=k=>tokens[at]?.type===k?(at++,true):false;
 const factor=()=>{
  if(accept("+"))return factor();
  if(accept("-"))return {op:"neg",term:factor()};
  if(accept("(")){
   const inner=add();
   if(!accept(")"))throw Error("Confira os parênteses da fórmula.");
   return inner;
  }
  const t=tokens[at++];
  if(t?.type==="number")return {op:"number",value:t.value};
  if(t?.type==="field")return {op:"field",value:t.value};
  throw Error("Fórmula incompleta ou operador em posição incorreta.");
 };
 const mul=()=>{
  let lhs=factor();
  while(tokens[at]&&["*","/"].includes(tokens[at].type)){
   const op=tokens[at++].type;
   lhs={op,lhs,rhs:factor()};
  }
  return lhs;
 };
 const add=()=>{
  let lhs=mul();
  while(tokens[at]&&["+","-"].includes(tokens[at].type)){
   const op=tokens[at++].type;
   lhs={op,lhs,rhs:mul()};
  }
  return lhs;
 };
 const ast=add();
 if(at!==tokens.length)throw Error("Confira os operadores da fórmula.");
 const refs=[...new Set(tokens.filter(t=>t.type==="field").map(t=>t.value))];
 return {expression:expr,ast,refs};
}

export function calculateFormula(compiled,values){
 const missing=new Set();
 const fields=new Map(FORMULA_FIELDS.map(f=>[f.key,f.source]));
 const run=node=>{
  if(node.op==="number")return node.value;
  if(node.op==="field"){
   const cents=values?.[fields.get(node.value)];
   if(cents===null||cents===undefined||!Number.isSafeInteger(cents)){
    missing.add(node.value);return null;
   }
   return cents/100;
  }
  if(node.op==="neg"){const v=run(node.term);return v===null?null:-v;}
  const l=run(node.lhs),r=run(node.rhs);
  if(l===null||r===null)return null;
  if(node.op==="+")return l+r;
  if(node.op==="-")return l-r;
  if(node.op==="*")return l*r;
  if(node.op==="/"){
   if(r===0)throw Error("Não é possível dividir por zero.");
   return l/r;
  }
  throw Error("Operação inválida.");
 };
 let n;
 try{n=run(compiled.ast);}catch(e){return {status:"error",error:String(e.message||e)};}
 if(missing.size)return {status:"missing",missing:[...missing]};
 const cents=Math.round(n*100);
 if(!Number.isFinite(n)||!Number.isSafeInteger(cents))
  return {status:"error",error:"Resultado fora do intervalo permitido."};
 return {status:"ok",cents};
}

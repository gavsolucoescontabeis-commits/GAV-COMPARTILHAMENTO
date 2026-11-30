/* Leitura factual de totais, sem interpretação tributária.
   Não conclui FS12, não atesta pagamento e nunca soma recibos por funcionário. */
export function centsBR(raw){
 const txt=String(raw||"").trim();
 if(!/^\d{1,3}(?:\.\d{3})*,\d{2}$|^\d+,\d{2}$/.test(txt))return null;
 const n=Number(txt.replace(/\./g,"").replace(",","."));
 return Number.isSafeInteger(Math.round(n*100))&&n>=0?Math.round(n*100):null;
}
const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ").trim();
const amounts=line=>[...String(line).matchAll(/(?:^|[^\d])(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})(?!\d)/g)]
 .map(m=>centsBR(m[1])).filter(n=>n!==null);
function afterLabel(line,label){
 const text=normalize(line),at=text.search(label);
 if(at<0)return null;
 const next=text.slice(at).replace(label,"");
 return amounts(next)[0]??null;
}
/** Linhas do resumo final: valores por centro de custo nas páginas anteriores não entram duas vezes. */
export function parseFolha(pages){
 const flat=(pages||[]).flatMap(p=>(p.lines||[]).map(text=>({page:p.page,text:String(text||""),norm:normalize(text)})));
 const anchors=flat.map((x,i)=>({i,x})).filter(({x})=>/\bTOTAL DE VENCIMENTOS\b/.test(x.norm)&&
  !/\bSALARIO LIQUIDO A RECEBER\b/.test(x.norm)&&!/\.{3,}/.test(x.norm)&&
  amounts(x.text).length);
 if(!anchors.length)return {status:"NO_TOTAL",totals:{},reason:"Resumo geral de vencimentos não localizado."};
 const selected=anchors.at(-1);
 // Conjunto final do mesmo resumo; não utiliza valores de páginas anteriores.
 const segment=flat.slice(selected.i,Math.min(flat.length,selected.i+32));
 const nextHeading=segment.findIndex((x,i)=>i>0&&/\bTOTAL DE VENCIMENTOS\b/.test(x.norm));
 const scope=nextHeading>0?segment.slice(0,nextHeading):segment;
 const label=(pattern)=>scope.find(x=>pattern.test(x.norm))?.text||"";
 const total=afterLabel(selected.x.text,/\bTOTAL DE VENCIMENTOS\b/);
 const data={
  vencimentosCents:total,
  baseFgtsCents:afterLabel(label(/\bBASE DE CALCULO FGTS\b/),/\bBASE DE CALCULO FGTS\b/),
  baseInssEmpCents:afterLabel(label(/\bBASE DE CALCULO INSS EMPR\b/),/\bBASE DE CALCULO INSS EMPR\b/),
  baseInssFuncCents:afterLabel(label(/\bBASE DE CALCULO INSS FUNC\b/),/\bBASE DE CALCULO INSS FUNC\b/),
  fgtsCalculadoCents:afterLabel(label(/\bVALOR DO FGTS DO MES\b/),/\bVALOR DO FGTS DO MES\b/),
  liquidoCents:afterLabel(label(/\bSALARIO LIQUIDO A RECEBER\b/),/\bSALARIO LIQUIDO A RECEBER\b/)
 };
 return {status:total===null?"NO_TOTAL":"OK",totals:data,
  reason:anchors.length>1?"Último resumo geral identificado; verificar se abrange a empresa toda.":"Resumo geral identificado.",
  page:selected.x.page};
}
export function parseFgts(pages){
 const flat=(pages||[]).flatMap(p=>(p.lines||[]).map(x=>normalize(x)));
 const line=flat.filter(s=>/\bTOTAL FGTS\s*:/.test(s)).at(-1)||
  flat.filter(s=>/\bTOTAL DA GUIA\s*:/.test(s)).at(-1);
 if(!line)return {status:"NO_TOTAL",totals:{},reason:"Total de FGTS não localizado na guia."};
 const list=amounts(line);
 if(!list.length)return {status:"NO_TOTAL",totals:{},reason:"Sem valor monetário legível na guia."};
 return {status:"OK",totals:{fgtsGuiaCents:list.at(-1)},
  reason:/\bTOTAL FGTS\s*:/.test(line)?"Total FGTS (guia emitida; pagamento não comprovado).":
   "Total da guia; conferir se inclui consignado ou outras parcelas."};
}
export function parseDctf(pages){
 const lines=(pages||[]).flatMap(p=>(p.lines||[]).map(normalize));
 const codes=[];
 for(const line of lines){
  const m=line.match(/\b(1138-01|1138-04|1646-01|2985-04)\b/);
  if(!m)continue;
  const vals=amounts(line.slice(line.indexOf(m[0])+m[0].length));
  if(!vals.length)continue;
  // Descrição e coluna de Débito Apurado conforme DCTFWeb. Mantido discriminado:
  // não há decisão aqui sobre quais códigos compõem a CPP da FS12.
  codes.push({code:m[1],debitCents:vals[0]});
 }
 return {status:codes.length?"OK":"NO_TOTAL",codes,
  reason:"Valores de débito por código; não são CPP da FS12 automaticamente."};
}

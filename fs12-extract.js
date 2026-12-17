/* Leitura factual de totais, sem interpretação tributária.
   Não conclui FS12 nem atesta pagamento; recibos podem complementar a leitura documental sem duplicar vias. */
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
// Relatório analítico do GAV Folha: os cartões são lidos na ordem interna
// do PDF e também na ordem visual (PDF impresso/OCR). Nunca soma lotações.
function gavReportHeader(pages){
 const first=normalize((pages?.[0]?.lines||[]).join(" "));
 return /\bSISTEMA DE FOLHA DE PAGAMENTO\b/.test(first)&&
  (/\bRELATORIO ANALITICO DA FOLHA\b/.test(first)||/\bVISAO GERAL DA COMPETENCIA\b/.test(first)||/\bCNPJ\b/.test(first));
}
function gavPayroll(pages,expected={}){
 if(!gavReportHeader(pages))return null;
 const fail=reason=>({status:"NO_TOTAL",totals:{},reason});
 const first=normalize((pages[0].lines||[]).join(" "));
 const company=String(expected.cnpj||"").replace(/\D/g,"");
 if(company.length===14&&!new RegExp(company.split("").join("[ .\\/-]*")).test(first))
  return fail("CNPJ do relatório GAV Folha não confere com a empresa selecionada.");
 if(expected.year&&expected.month&&!new RegExp("\\b0?"+Number(expected.month)+"\\s*/\\s*"+Number(expected.year)+"\\b").test(first))return fail("Competência do relatório GAV Folha não confere.");
 const streams=(pages||[]).flatMap(p=>(p.stream?.length?p.stream:p.lines||[]).map(normalize));
 const rows=(pages||[]).flatMap(p=>(p.lines||[]).map(normalize));
 const finalIndex=streams.findLastIndex(x=>/\bTOTAL GERAL DA EMPRESA\b/.test(x));
 const visualIndex=rows.findLastIndex(x=>/\bTOTAL GERAL DA EMPRESA\b/.test(x));
 if(finalIndex<0&&visualIndex<0)return fail("Relatório GAV Folha localizado, mas falta o Total Geral da Empresa.");
 const trimScope=(xs,i)=>i<0?[]:xs.slice(i+1).filter(Boolean);
 const limit=xs=>{const i=xs.findIndex(x=>/^(?:CONSOLIDADO DE RUBRICAS|FGTS (?:—|-|DE NOVEMBRO|RECOLHIMENTO)|DOCUMENTO DE CONFERENCIA)/.test(x));return i>=0?xs.slice(0,i):xs;};
 const scope=limit(trimScope(streams,finalIndex)),visual=limit(trimScope(rows,visualIndex));
 // PDF digital: ordem interna dos cartões, cada rótulo seguido do próprio valor.
 const value=(xs,re)=>{for(let i=0;i<xs.length;i++){if(!re.test(xs[i]))continue;
  const tail=xs[i].replace(re,""); if(amounts(tail).length===1)return amounts(tail)[0];
  if(amounts(tail).length>1)continue;
  for(let j=i+1;j<Math.min(xs.length,i+4);j++){const l=xs[j];
   if(/^R\$\s*[\d.,]+$/.test(l))return amounts(l)[0]??null;
   if(l==="R$"&&/^\d[\d.,]*,\d{2}$/.test(xs[j+1]||""))return centsBR(xs[j+1]);
   if(!/^(?:PATRONAL|MENSAL\)|RESCISOES\)|FOLHA SALARIAL\)|EMPRESA|— DCTFWEB)$/.test(l))break;
  }
 }return null;};
 let data={
  vencimentosCents:value(scope,/^PROVENTOS\b/),
  liquidoCents:value(scope,/^LIQUIDO\b/),
  baseFgtsCents:value(scope,/^BASE FGTS(?:\s*\(FOLHA SALARIAL\))?\b/),
  baseInssFuncCents:value(scope,/^BASE INSS(?:\s*\(MENSAL \+ 13[ºO]?)?\b/),
  fgtsCalculadoCents:value(scope,/^(?:FGTS DO MES|FGTS A RECOLHER)\b/),
  baseInssEmpCents:value(scope,/^BASE PREVIDENCIARIA(?:\s+PATRONAL)?\b/)
 };
 let discounts=value(scope,/^DESCONTOS\b/);
 // Grade visual: valores em uma linha, sob rótulos em outra. Exige o
 // cabeçalho completo e a prova aritmética do bruto, descontos e líquido.
 function valueRow(xs,i,count){for(let j=i+1;j<Math.min(xs.length,i+4);j++){
  const a=amounts(xs[j]); if(a.length===count)return a;
  if(a.length&&j===i+1)return null;
 }return null;}
 if(data.vencimentosCents===null){
  const i=visual.findIndex(x=>/\bPROVENTOS\b.*\bDESCONTOS\b.*\bLIQUIDO\b.*\bINSS RETIDO\b/.test(x));
  const a=i>=0?valueRow(visual,i,4):null;
  if(a){data.vencimentosCents=a[0];discounts=a[1];data.liquidoCents=a[2];}
 }
 if(data.baseFgtsCents===null||data.baseInssFuncCents===null){
  const i=visual.findIndex(x=>/\bIRRF RETIDO\b.*\bFGTS\b.*\bBASE INSS\b.*\bBASE IRRF\b.*\bBASE FGTS\b/.test(x));
  const a=i>=0?valueRow(visual,i,5):null;
  if(a){data.fgtsCalculadoCents=a[1];data.baseInssFuncCents=a[2];data.baseFgtsCents=a[4];}
 }
 if(data.baseInssEmpCents===null){
  const i=visual.findIndex(x=>/^BASE PREVIDENCIARIA\b.*\bCPP\b/.test(x));
  // No leiaute impresso a base patronal pode quebrar em uma linha exclusiva.
  if(i>=0){for(let j=i+1;j<Math.min(visual.length,i+4);j++){
   if(/^R\$\s*[\d.,]+$/.test(visual[j])){data.baseInssEmpCents=amounts(visual[j])[0];break;}
  }}
  // Versão anterior do GAV: memória de cálculo anterior ao resumo final,
  // com base patronal integral explicitamente separada em mensal/13º.
  const memory=rows.find(x=>/^BASE PATRONAL INTEGRAL\b/.test(x));
  const a=amounts(memory||"");
  if(data.baseInssEmpCents===null&&a.length===2)data.baseInssEmpCents=a[0]+a[1];
 }
 if(![data.vencimentosCents,discounts,data.liquidoCents].every(Number.isSafeInteger)||
    data.vencimentosCents-discounts!==data.liquidoCents)
  return fail("Resumo geral do GAV Folha localizado, mas proventos, descontos e líquido não reconciliam.");
 // Se o cartão representa a guia completa, não comparar seu total com
 // FGTS mensal puro: o relatório novo discrimina o mensal separadamente.
 if(scope.some(x=>/^FGTS A RECOLHER\b/.test(x))||visual.some(x=>/FGTS A RECOLHER/.test(x))){
  data.fgtsCalculadoCents=value(streams.slice(finalIndex+1),/^TOTAL FGTS MENSAL\b/);
 }
 const ocr=pages.some(p=>p.ocr);
 if(ocr){
  const overviewIndex=rows.findIndex(x=>/\bVISAO GERAL DA COMPETENCIA\b/.test(x));
  const grossIndex=rows.findIndex((x,i)=>i>overviewIndex&&/\bPROVENTOS\b.*\bDESCONTOS\b.*\bLIQUIDO\b.*\bINSS RETIDO\b/.test(x));
  const baseIndex=rows.findIndex((x,i)=>i>grossIndex&&/\bIRRF RETIDO\b.*\bFGTS\b.*\bBASE INSS\b.*\bBASE IRRF\b.*\bBASE FGTS\b/.test(x));
  const a=overviewIndex>=0&&grossIndex>=0?valueRow(rows,grossIndex,4):null;
  const b=baseIndex>=0?valueRow(rows,baseIndex,5):null;
  if(!a||!b||a[0]!==data.vencimentosCents||a[1]!==discounts||a[2]!==data.liquidoCents||b[2]!==data.baseInssFuncCents||b[4]!==data.baseFgtsCents)
   return fail("OCR: a visão geral e o resumo final não reconciliam; não gravados valores incertos.");
 }
 if(ocr&&![data.baseFgtsCents,data.baseInssEmpCents,data.baseInssFuncCents].every(Number.isSafeInteger))
  return fail("Reconhecimento visual do resumo GAV Folha incompleto; confira as bases no PDF.");
 return {status:"OK",totals:data,reason:ocr?"Total Geral da Empresa — GAV Folha, reconhecimento visual reconciliado.":"Total Geral da Empresa — GAV Folha, proventos reconciliados."};
}

/** Linhas do resumo final: valores por centro de custo nas páginas anteriores não entram duas vezes. */
export function parseFolha(pages,expected={}){
 const gav=gavPayroll(pages,expected);
 if(gav)return gav;
 if((pages||[]).some(p=>p.ocr))return {status:"NO_TOTAL",totals:{},reason:"OCR: leiaute sem resumo verificável; valores não gravados."};
 if(!(pages||[]).some(p=>(p.lines||[]).some(x=>String(x||"").trim())))return {status:"NO_TOTAL",totals:{},reason:"PDF sem camada de texto pesquisável; exige reconhecimento visual (OCR)."};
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
 // Não usar "Total da Guia" como FGTS: pode incluir consignado.
 const line=flat.filter(s=>/\bTOTAL FGTS\s*:/.test(s)).at(-1);
 if(!line)return {status:"NO_TOTAL",totals:{},reason:"Total de FGTS não localizado na guia."};
 const list=amounts(line);
 if(!list.length)return {status:"NO_TOTAL",totals:{},reason:"Sem valor monetário legível na guia."};
 const composition=list.length===5&&list.slice(0,4).reduce((a,b)=>a+b,0)===list[4];
 return {status:"OK",totals:{fgtsGuiaCents:list.at(-1),...(composition?{fgtsPrincipalCents:list[0],fgtsRescisorioCents:list[1],fgtsIndenizacaoCents:list[2],fgtsEncargosCents:list[3]}:{})},
  reason:"Total FGTS (guia emitida; pagamento não comprovado)."};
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


/**
 * Fallback documental quando não existe resumo da folha.
 * Lê somente recibos de SALÁRIO, sem confundir com 13º, férias e adiantamentos.
 * Recibos multipágina podem conter duas vias idênticas.
 * Conflitos da mesma identificação bloqueiam a soma.
 */
export function parseRecibos(files,expected={}) {
 const moneyPattern=/^\d{1,3}(?:\.\d{3})*,\d{2}|^\d+,\d{2}/;
 const after=(text,re)=>{
  const hit=re.exec(text);
  if(!hit)return null;
  const remaining=text.slice(hit.index+hit[0].length).trim();
  return centsBR(remaining.match(moneyPattern)?.[0]||"");
 };
 const pick=(text,re)=>{
  const match=re.exec(text);
  return match?match[1]:null;
 };
 const months={JAN:1,FEV:2,MAR:3,ABR:4,MAI:5,JUN:6,JUL:7,AGO:8,SET:9,OUT:10,NOV:11,DEZ:12};
 const all=new Map();
 let rejected=0,conflict=0,missingId=0,nonSalary=0;
 const sourceMap=new Map();
 for(const file of files||[]){
  const fileId=String(file.id||"");
  const name=normalize(file.name||"");
  if(!fileId||/\b(13\s*O|13O|FERIAS|RESCISAO|ADIANTAMENTO)\b/.test(name)){nonSalary++;continue;}
  for(const page of file.pages||[]){
   const whole=normalize((page.lines||[]).join(" "));
   const segments=whole.split(/(?=RECIBO DE PAGAMENTO DE SALARIO\b)/).filter(x=>x.startsWith("RECIBO DE PAGAMENTO DE SALARIO"));
   for(const segment of segments){
    const period=segment.match(/\bMES DE REFERENCIA\s+([A-Z]{3})\/(\d{4})\b/);
    if(!period||!months[period[1]]||
       (expected.month&&months[period[1]]!==Number(expected.month))||
       (expected.year&&Number(period[2])!==Number(expected.year))){rejected++;continue;}
    const receiptId=pick(segment,/\bNUM\.?\s*RECIBO\s+([0-9][0-9.\-]{5,})\b/);
    const employeeId=pick(segment,/\bCODIGO\s+([0-9]{3,6}(?:-\d+)?)\b/);
    if(!receiptId&&!employeeId){missingId++;continue;}
    const vencimentos=after(segment,/\bTOTAIS\s*:/);
    if(vencimentos===null){rejected++;continue;}
    const key=period[2]+"-"+period[1]+":"+(receiptId||employeeId);
    const record={
     vencimentosCents:vencimentos,
     baseFgtsCents:after(segment,/\bBASE DE CALCULO FGTS\b/),
     baseInssFuncCents:after(segment,/\bSALARIO CONTRIB\.?\s*INSS\b/),
     fgtsCalculadoCents:after(segment,/\bVALOR FGTS DO MES\b/),
     liquidoCents:after(segment,/\bVALOR LIQUIDO\s*:/),
     id:fileId
    };
    const before=all.get(key);
    if(before){
     const fields=["vencimentosCents","baseFgtsCents","baseInssFuncCents","fgtsCalculadoCents","liquidoCents"];
     if(fields.some(k=>before[k]!==record[k]))conflict++;
     continue;
    }
    all.set(key,record);
    sourceMap.set(fileId,file.name||"Recibo de salário");
   }
  }
 }
 if(conflict||missingId||rejected){
  return {status:"NO_TOTAL",totals:{},sources:[],reason:
   "Recibos exigem revisão ("+conflict+" divergente(s), "+missingId+" sem identificação, "+rejected+" fora da competência/incompleto(s))."};
 }
 if(!all.size)return {status:"NO_TOTAL",totals:{},sources:[],
  reason:nonSalary?"Recibos de salário válidos não localizados.":"Nenhum recibo salarial com total e funcionário identificados."};
 const entries=[...all.values()];
 const sum=k=>entries.every(r=>r[k]!==null)?
  entries.reduce((a,r)=>a+r[k],0):null;
 return {status:"OK",
  totals:{vencimentosCents:sum("vencimentosCents"),baseFgtsCents:sum("baseFgtsCents"),
   baseInssFuncCents:sum("baseInssFuncCents"),fgtsCalculadoCents:sum("fgtsCalculadoCents"),
   liquidoCents:sum("liquidoCents"),receiptCount:entries.length},
  sources:[...sourceMap.keys()],reason:
   entries.length+" recibo(s) salarial(is) distinto(s) extraído(s), sem duplicar vias. Conferir férias e pró-labore em outros documentos."};
}


/**
 * Conferência do detalhamento da guia FGTS Digital, por "Tipo de Valor".
 * Código 11 = mensal; código 12 = 13º salário. Exige reconciliação exata
 * com o TOTAL da guia: juros, multa, rescisão e demais itens desconhecidos
 * nunca são rotulados erroneamente como "divergência mensal".
 */
export function parseFgtsDetalhe(pages,fgtsGuiaCents){
 const unchecked={status:"UNVERIFIED",totals:{},
  reason:"Não foi possível comprovar a composição mensal/13º no detalhamento da guia."};
 if(!Number.isSafeInteger(fgtsGuiaCents)||fgtsGuiaCents<0)return unchecked;
 for(const page of pages||[]){
  const lines=(page.lines||[]).map(normalize);
  const entire=lines.join(" ");
  if(!/\bTIPO DE VALOR\b/.test(entire))continue;
  const pat=/\b(?:0?[1-9]|1[0-2])\s*\/\s*20\d{2}\s+(11|12)\s*[-–]\s*FGTS\s+(MENSAL|13\s*[°ºO]?\s*SALARIO)\b/g;
  const matches=[...entire.matchAll(pat)];
  if(!matches.length)continue;
  const byCode={11:0,12:0};
  let invalid=false;
  for(let i=0;i<matches.length;i++){
   const current=matches[i];
   const start=current.index+current[0].length;
   const next=matches[i+1]?.index??entire.length;
   const totalIndex=entire.indexOf("TOTAL FGTS",start);
   const stop=totalIndex>=0?Math.min(totalIndex,next):next;
   const values=amounts(entire.slice(start,stop));
   if(values.length<2){invalid=true;break;}
   // Depois da identificação e quantidade: 1º valor=base, 2º=depósito FGTS.
   const amount=values[1],code=current[1];
   byCode[code]+=amount;
  }
  if(invalid)continue;
  // Somente linhas do RESUMO POR TIPO DE VALOR, nunca totais das páginas
  // que repetem trabalhadores/estabelecimentos.
  const totalLine=lines.find(x=>x.startsWith("TOTAL FGTS")&&amounts(x).length>=2);
  const reportTotal=totalLine?amounts(totalLine).at(-1):null;
  const mensal=byCode[11],thirteenth=byCode[12];
  if(reportTotal===fgtsGuiaCents&&mensal+thirteenth===fgtsGuiaCents)
   return {status:"VERIFIED",totals:{
    fgtsMensalGuiaCents:mensal,fgts13GuiaCents:thirteenth,
    fgtsDetalheTotalCents:reportTotal},
    reason:"Composição comprovada no relatório por tipo de valor (11 mensal; 12 décimo terceiro)."};
 }
 return unchecked;
}


/** Retorna as linhas VISUAIS do PDF. Em páginas rotacionadas, o viewport
 * converte as coordenadas originais da folha em X/Y de tela antes de ordenar. */
export function groupPdfTextItems(items,viewport=null){
 const positions=[];
 for(const item of items||[]){
  if(!item?.str)continue;
  let x=Number(item.transform?.[4]||0),y=Number(item.transform?.[5]||0);
  if(viewport)[x,y]=viewport.convertToViewportPoint(x,y);
  positions.push({x,y,s:String(item.str)});
 }
 positions.sort((a,b)=>(viewport?a.y-b.y:b.y-a.y)||a.x-b.x);
 const grouped=[];
 const tolerance=viewport?2.3:0.51;
 for(const part of positions){
  let line=grouped.at(-1);
  if(!line||Math.abs(line.y-part.y)>tolerance){
   line={y:part.y,parts:[]};
   grouped.push(line);
  }
  line.parts.push(part);
 }
 return grouped.map(line=>line.parts.sort((a,b)=>a.x-b.x).map(x=>x.s).join(" ").trim()).filter(Boolean);
}


/**
 * Leitura DOCUMENTAL do resumo anual da folha de 13º (2ª parcela).
 * O relatório do exemplo mostra o valor bruto integral do 13º em "TOTAL DE
 * VENCIMENTOS" e o adiantamento da 1ª parcela como DESCONTO. O desconto não
 * reduz o valor bruto e não é adicionado uma segunda vez.
 * Outros leiautes sem resumo válido permanecem pendentes (sem presunção).
 */
export function parseFolha13(pages,expectedYear){
 const all=(pages||[]).flatMap(p=>p.lines||[]);
 const full=normalize(all.join(" "));
 const year=Number(expectedYear);
 if(!Number.isInteger(year)||year<2000||year>2100){
  return {status:"NO_TOTAL",totals:{},reason:"Ano do 13º inválido."};
 }
 const is13=/\b13\b[\s\S]{0,30}\b(SAL|SALARIO)\b|\bDECIMO TERCEIRO\b/.test(full);
 const isSecond=/\b(2A|2ª|2O|SEGUNDA)\b[\s\S]{0,25}\bPARCELA\b/.test(full);
 const hasYear=new RegExp("\\b"+year+"\\b").test(full);
 if(!is13||!isSecond||!hasYear){
  return {status:"NO_TOTAL",totals:{},
   reason:"Folha anual do 13º não identificada com segunda parcela e ano correto."};
 }
 const base=parseFolha(pages);
 if(base.status!=="OK"||!Number.isSafeInteger(base.totals?.vencimentosCents)){
  return {status:"NO_TOTAL",totals:{},
   reason:"Total bruto do 13º não localizado no resumo da segunda parcela."};
 }
 return {status:"OK",totals:{decimo13BrutoCents:base.totals.vencimentosCents},
  reason:"13º bruto integral do resumo da folha anual; adiantamento da primeira parcela não somado."};
}

/**
 * DARF previdenciário: valores de PRINCIPAL (apurado, não pago).
 * 1138 = contribuição patronal da empresa; 1646 = GILRAT/RAT ajustado.
 * Ignora 1082 (segurado empregado), outras entidades/terceiros e encargos
 * financeiros. Nunca inventa RAT nem deduz FAP a partir da base da folha.
 */

// A guide can be complete without 1138/1646, especially Simples companies.
// Zero here means no principal of that code on this DARF, not zero assessed debt.
export function parseCompleteDarf(pages,expected={}){
 const lines=(pages||[]).flatMap(p=>p.lines||[]).map(normalize).filter(Boolean);
 const text=lines.join(" "),y=Number(expected.year),m=Number(expected.month);
 const fail=()=>null;
 if(!Number.isInteger(y)||!Number.isInteger(m)||m<1||m>13)return fail();
 if(!/\bCOMPOSICAO DO DOCUMENTO DE ARRECADACAO\b/.test(text)||!/\bCODIGO DENOMINACAO PRINCIPAL MULTA JUROS TOTAL\b/.test(text))return fail();
 const start=lines.findIndex(l=>/\bCOMPOSICAO DO DOCUMENTO DE ARRECADACAO\b/.test(l));
 const end=lines.findIndex((l,j)=>j>start&&/^TOTAIS\b/.test(l));
 if(start<0||end<=start)return fail();
 const body=lines.slice(start+1,end);
 const hits=body.map((l,j)=>({j,match:l.match(/^(\d{4})\s+[A-Z]/)})).filter(z=>z.match);
 if(!hits.length)return fail();
 // Exact per-row competency is required; no inference from folder or filename.
 const period=m===13?String(y):"0?"+m+"\\s*/\\s*"+y;
 const pa=new RegExp("\\bPA\\s*:\\s*"+period+"\\b");
 let principal=0,charges=0,total=0,employer=0,rat=0;
 const components=new Set();
 for(let k=0;k<hits.length;k++){
  const hit=hits[k],code=hit.match[1],chunk=body.slice(hit.j,hits[k+1]?.j??body.length);
  const at=chunk.findIndex(l=>/^(?:\d{2}\s+[A-Z]|PA\s*:)/.test(l));
  if(at<0||!pa.test(chunk.join(" ")))return fail();
  const nums=amounts(chunk.slice(0,at).join(" "));
  if(nums.length<2||nums.length>4||nums.slice(0,-1).reduce((a,b)=>a+b,0)!==nums.at(-1))return fail();
  const sub=chunk.find(l=>/^\d{2}\s+[A-Z]/.test(l))?.slice(0,2)||"";
  if(!sub||components.has(code+"-"+sub))return fail();
  components.add(code+"-"+sub);
  principal+=nums[0];total+=nums.at(-1);charges+=nums.at(-1)-nums[0];
  if(code==="1138")employer+=nums[0];
  if(code==="1646")rat+=nums[0];
 }
 // SENDA may place the numeric cells a few points below the TOTAIS label.
 // Accept only adjacent lines made entirely of monetary values; stop before
 // the footer/barcode/another block. Still require exact reconciliation.
 let totalText=lines[end];
 for(let i=end+1;i<Math.min(end+5,lines.length);i++){
  if(!/^(?:\d[\d.]*,\d{2})(?:\s+\d[\d.]*,\d{2})*$/.test(lines[i]))break;
  if(amounts(totalText).length>=4)break;
  totalText+=" "+lines[i];
 }
 const totals=amounts(totalText);
 if(totals.length<2||totals.length>4||totals[0]!==principal||totals.at(-1)!==total||totals.slice(1,-1).reduce((a,b)=>a+b,0)!==charges||principal+charges!==total)return fail();
 if(!Number.isSafeInteger(total))return fail();
 return {status:"OK",totals:{cppEmpresaCents:employer,cppRatCents:rat,cppTotalCents:employer+rat},
 reason:"DARF: composição integral reconciliada com os totais da guia. Principal dos códigos 1138 e 1646; código ausente = zero nesta guia. INSS segurados, CPRB e encargos excluídos. Não comprova pagamento nem ausência de débitos compensados."};
}

export function parseCppDarf(pages,expected={}) {
 const verified=parseCompleteDarf(pages,expected);
 if(verified)return verified;
 const raw=(pages||[]).flatMap(p=>p.lines||[]).map(x=>String(x||""));
 const norm=normalize(raw.join(" "));
 const year=Number(expected.year),month=Number(expected.month);
 if(!Number.isInteger(year)||year<2000||year>2100||
    !Number.isInteger(month)||month<1||month>13){
  return {status:"NO_TOTAL",totals:{},reason:"Competência DARF inválida."};
 }
 const annual=month===13;
 if(annual){
  if(!/\b13\b\s*SALARIO\b/.test(norm)||!new RegExp("\\b"+year+"\\b").test(norm))
   return {status:"NO_TOTAL",totals:{},reason:"DARF anual do 13º não identificado."};
 }else{
  const months=["","JANEIRO","FEVEREIRO","MARCO","ABRIL","MAIO","JUNHO",
   "JULHO","AGOSTO","SETEMBRO","OUTUBRO","NOVEMBRO","DEZEMBRO"];
  const comp=new RegExp("\\bPA\\s*:?\\s*0?"+month+"\\s*[/ -]\\s*"+year+"\\b");
  const named=new RegExp("\\b"+months[month]+"\\s*[/ -]\\s*"+year+"\\b");
  if(!comp.test(norm)&&!named.test(norm))
   return {status:"NO_TOTAL",totals:{},
    reason:"Competência do DARF diferente da competência consultada."};
 }
 const codes={1138:[],1646:[]};
 // Em DARFs da Receita, código/descrição podem ter a linha-base do PDF
 // alguns pontos acima do PRINCIPAL e do TOTAL. A extração PDF.js pode
 // retornar "1138 CONTRIB..." e "200,00 200,00" em linhas separadas.
 // Agrupa somente até a subrubrica "01 CP"/"21 CP", próxima competência
 // ou próximo código. Jamais captura montantes de outro tributo/competência.
 for(let i=0;i<raw.length;i++){
  const line=raw[i].trim();
  const match=line.match(/^(1138|1646)\b\s*(.*)$/);
  if(!match)continue;
  const content=[match[2]];
  for(let j=i+1;j<raw.length&&j<=i+5;j++){
   const next=raw[j].trim();
   if(/^(?:\d{4}\s+[A-ZÀ-ÿ]|(?:0?1|21)\s+CP\b|PA\s*:|TOTAIS\b)/i.test(next))break;
   content.push(next);
  }
  const vals=amounts(content.join(" "));
  if(vals.length)codes[match[1]].push(vals[0]); // PRIMEIRO valor = principal.
 }
 const unique=(code)=>{
  const values=codes[code];
  if(!values.length)return null;
  if(values.length>1)return "AMBIGUOUS";
  return values[0];
 };
 const employer=unique(1138),rat=unique(1646);
 if(employer==="AMBIGUOUS"||rat==="AMBIGUOUS")
  return {status:"NO_TOTAL",totals:{},reason:"Mais de uma linha do mesmo código; exige identificação das subrubricas."};
 const total=(employer!==null&&rat!==null)?employer+rat:null;
 const totals={cppEmpresaCents:employer,cppRatCents:rat,cppTotalCents:total};
 return {status:total!==null?"OK":(employer!==null||rat!==null?"PARTIAL":"NO_TOTAL"),
  totals,reason:total!==null?
   "CPP do DARF: principal 1138 (empresa) + 1646 (RAT ajustado). INSS do trabalhador e terceiros excluídos; emissão não comprova pagamento nem débito original.":
   "Não foi possível reconciliar a composição do DARF. Código ausente em guia completa vale zero; documento incompleto exige conferência."};
}

export function parseCppDctf(pages,expected={}){
 const lines=(pages||[]).flatMap(p=>p.lines||[]).map(normalize);
 const full=lines.join(" "),y=Number(expected.year),m=Number(expected.month);
 const fail=reason=>({status:"NO_TOTAL",totals:{},reason});
 if(!/\bRESUMO DE DEBITOS\b/.test(full)||!/\bVALOR ORIGINAL\b/.test(full))return fail("Resumo de débitos DCTFWeb não identificado.");
 if(!Number.isInteger(y)||!Number.isInteger(m)||m<1||m>13)return fail("Competência inválida.");
 const comp=m===13?new RegExp("\\bPERIODO DE APURACAO\\s+"+y+"\\b"):new RegExp("\\bPERIODO DE APURACAO\\s+0?"+m+"\\s*/\\s*"+y+"\\b");
 if(!comp.test(full))return fail("DCTFWeb de outra competência.");
 const codes={1138:new Map(),1646:new Map()};
 const rowPeriod=m===13?new RegExp("\\b"+y+"\\b"):new RegExp("\\b0?"+m+"\\s*/\\s*"+y+"\\b");
 for(let i=0;i<lines.length;i++){
  const hit=lines[i].match(/^(1138|1646)\s*-\s*(\d{2})\b/);
  if(!hit)continue;
  if(m===13&&hit[2]!=="21")continue;
  if(m!==13&&hit[2]==="21")continue;
  let line=lines[i];
  for(let j=i+1;j<lines.length&&j<=i+3&&!/^\d{4}\s*-\s*\d{2}\b|^GRUPO:/.test(lines[j])&&amounts(line).length<3;j++)line+=" "+lines[j];
  const found=line.match(rowPeriod);
  if(!found)continue;
  const vals=amounts(line.slice(found.index+found[0].length));
  if(vals.length!==3||vals[0]!==vals[1]+vals[2])return fail("Débito original, créditos e saldo não reconciliados.");
  if(codes[hit[1]].has(hit[2]))return fail("Mesmo subcodigo CPP/RAT repetido; revisar composicao.");
  codes[hit[1]].set(hit[2],vals[0]);
 }
 const sum=code=>codes[code].size?[...codes[code].values()].reduce((a,b)=>a+b,0):null;
 const a=sum(1138),r=sum(1646);
 return {status:a!==null&&r!==null?"OK":a!==null||r!==null?"PARTIAL":"NO_TOTAL",totals:{cppEmpresaCents:a,cppRatCents:r,cppTotalCents:a!==null&&r!==null?a+r:null},reason:"DCTFWeb: débito original 1138 e 1646, antes de créditos/compensações; não comprova pagamento. Código ausente não presumido zero."};
}

/** DCTFWeb complete declaration: read only "Débito Apurado" within each coded block. */
export function parseCppDctfComplete(pages,expected={}){
 const full=normalize((pages||[]).flatMap(p=>p.lines||[]).join(" "));
 const y=Number(expected.year),m=Number(expected.month);
 const fail=reason=>({status:"NO_TOTAL",totals:{},reason});
 if(!Number.isInteger(y)||!Number.isInteger(m)||m<1||m>13)return fail("Competência inválida.");
 if(!/\bDECLARACAO COMPLETA\s*[-–]?\s*DCTF\s*WEB\b/.test(full))return fail("Declaração completa DCTFWeb não identificada.");
 const period=m===13?String(y):"0?"+m+"\\s*/\\s*"+y;
 const head=new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s*:?\\s*"+period+"\\b");
 if(!head.test(full))return fail("Declaração completa de outra competência.");
 const codePattern=/\bCODIGO\s+DA\s+RECEITA\s*:?\s*(\d{4})\s*[-–]\s*(\d{2})\b/g;
 const matches=[...full.matchAll(codePattern)];
 if(!matches.length)return fail("Códigos da Receita não identificados.");
 const values=new Map();
 for(let i=0;i<matches.length;i++){
  const hit=matches[i],code=hit[1],sub=hit[2];
  if(!["1138","1646"].includes(code))continue;
  if(m===13?sub!=="21":sub==="21")return fail("Código de competência incompatível.");
  const chunk=full.slice(hit.index+hit[0].length,matches[i+1]?.index??full.length);
  const row=new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s+(?:DO\\s+)?DEBITO\\s*:?\\s*"+period+"\\b");
  if(!row.test(chunk))return fail("Débito de outra competência.");
  const money=chunk.match(/\bDEBITO\s+APURADO\s*:?\s*(?:R\$\s*)?(\d[\d.]*,\d{2})(?!\d)/);
  const cents=money?centsBR(money[1]):null;
  if(cents===null||values.has(code+"-"+sub))return fail("Débito apurado não identificado ou código repetido.");
  values.set(code+"-"+sub,cents);
 }
 const sum=prefix=>{const rows=[...values].filter(([key])=>key.startsWith(prefix+"-"));return rows.length?rows.reduce((acc,[,val])=>acc+val,0):null;};
 const a=sum("1138"),r=sum("1646");
 return {status:a!==null&&r!==null?"OK":a!==null||r!==null?"PARTIAL":"NO_TOTAL",totals:{cppEmpresaCents:a,cppRatCents:r,cppTotalCents:a!==null&&r!==null?a+r:null},reason:"Declaração completa DCTFWeb: débito apurado por código 1138 e 1646, antes das retenções; não comprova pagamento. CPRB excluída."};
}

/** Protocol and actual transmission, rather than a filename/copy timestamp. */
export function dctfIdentity(pages){
 const text=normalize((pages||[]).flatMap(p=>p.lines||[]).join(" "));
 const number=text.match(/\b(?:NUMERO DO RECIBO|N[Oº°.]?\s*DO RECIBO DE ENTREGA)\s*:?\s*(\d{10,})\b/);
 const when=text.match(/(?:TRANSMISSAO|SERPRO EM)\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}:\d{2}:\d{2})/);
 return {receipt:number?number[1].replace(/^0+/,""):"",transmission:when?when[3]+"-"+when[2]+"-"+when[1]+"T"+when[4]:""};
}
/** A missing code is zero only if the full declaration and matching receipt prove the composition. */
export function confirmCppAbsence(pages,receiptPages,expected,result){
 if(result.status!=="PARTIAL"||Number(expected.month)!==13)return result;
 const src=normalize((pages||[]).flatMap(p=>p.lines||[]).join(" "));
 const rec=normalize((receiptPages||[]).flatMap(p=>p.lines||[]).join(" "));
 const a=dctfIdentity(pages),b=dctfIdentity(receiptPages);
 if(!a.receipt||a.receipt!==b.receipt||!/\bRECIBO DE ENTREGA\b/.test(rec))return result;
 if(!new RegExp("\\bPERIODO DE APURACAO\\s+"+Number(expected.year)+"\\b").test(rec))return result;
 const codes=[...src.matchAll(/\bCODIGO DA RECEITA\s*:?\s*(\d{4})\s*[-–]\s*(\d{2})\b/g)];
 if(!codes.length||codes.some(m=>!["1082","1099","1138","1646"].includes(m[1])||m[2]!=="21"))return result;
 const seen=new Set();let total=0,patronal=0;
 for(let i=0;i<codes.length;i++){
  const m=codes[i],key=m[1]+"-"+m[2];
  if(seen.has(key))return result;seen.add(key);
  const block=src.slice(m.index+m[0].length,codes[i+1]?.index??src.length);
  const value=block.match(/\bDEBITO APURADO\s*:?\s*(?:R\$\s*)?(\d[\d.]*,\d{2})(?!\d)/);
  const n=value?centsBR(value[1]):null;
  if(n===null||!new RegExp("\\bPERIODO\\s+(?:DE\\s+)?APURACAO\\s+(?:DO\\s+)?DEBITO\\s+"+Number(expected.year)+"\\b").test(block))return result;
  total+=n;if(["1138","1646"].includes(m[1]))patronal+=n;
 }
 const get=pattern=>{const m=rec.match(pattern);return m?centsBR(m[1]):null;};
 const receiptPat=get(/\bCONTRIBUICAO PREVIDENCIARIA PATRONAL\s*(?:R\$\s*)?(\d[\d.]*,\d{2})/);
 const receiptTotal=get(/\bTOTAL\s+(?:R\$\s*)?(\d[\d.]*,\d{2})\s*(?:R\$\s*)?\d[\d.]*,\d{2}/);
 if(receiptPat!==patronal||receiptTotal!==total)return result;
 const employer=result.totals.cppEmpresaCents??0,rat=result.totals.cppRatCents??0;
 if(employer+rat!==patronal)return result;
 return {...result,status:"OK",totals:{cppEmpresaCents:employer,cppRatCents:rat,cppTotalCents:patronal},reason:"Declaração completa DCTFWeb e recibo do mesmo protocolo "+a.receipt+" reconciliados: código ausente sem débito declarado (zero); valores apurados, não comprovam pagamento."};
}
/** Annual payroll receipt fallback: second installment only, deduplicate identical copies. */
export function parseRecibos13(pages,year){
 const src=normalize((pages||[]).flatMap(p=>p.lines||[]).join(" "));
 const blocks=src.split(/\bRECIBO DE PAGAMENTO DE SALARIO\b/).slice(1);
 const seen=new Map();
 for(const block of blocks){
  if(!new RegExp("\\b2\\s*[AªOº]?\\s*P\\s*/\\s*"+Number(year)+"\\b").test(block))continue;
  const id=block.match(/\bNUM\s*\.?\s*RECIBO\s+([0-9.-]+)/)?.[1];
  const item=block.match(/\b200\s+2\s*[AªOº]?\s*\.?\s*PARCELA\s+13\s*\.?\s*SALARIO\s+\d[\d.,]*\s+(\d[\d.]*,\d{2})/);
  const total=block.match(/\bTOTAIS\s*:\s*(\d[\d.]*,\d{2})/);
  if(!id||!item||!total)return {status:"NO_TOTAL",totals:{},reason:"Recibo anual sem evento/identificação ou total verificável."};
  const n=centsBR(item[1]),t=centsBR(total[1]);
  if(n===null||t!==n||seen.has(id)&&seen.get(id)!==n)return {status:"NO_TOTAL",totals:{},reason:"Recibos anuais conflitantes ou vencimentos adicionais."};
  seen.set(id,n);
 }
 if(!seen.size)return {status:"NO_TOTAL",totals:{},reason:"Recibos da segunda parcela não encontrados."};
 return {status:"OK",totals:{decimo13BrutoCents:[...seen.values()].reduce((a,b)=>a+b,0)},reason:"13º bruto dos recibos únicos da segunda parcela; cobertura restrita ao arquivo, confira se contém todos os empregados."};
}

// Identificação factual pelos cabeçalhos internos, nunca pelo nome do arquivo.
// Retorna somente o tipo; não persiste texto, salários nem dados pessoais.
export const FS12_IDENTITY_VERSION=2;
export function identifyFs12Pdf(pages,expected={}){
 const text=(pages||[]).map(p=>normalize((p.lines||[]).join(" ")));
 if(!text.length)return "none";
 const head=text[0].slice(0,2400),all=text.join(" ");
 const plain=s=>normalize(s).replace(/[^A-Z0-9]+/g," ").trim();
 const canon=plain(head),body=plain(all),year=Number(expected.year),month=Number(expected.month);
 if(!Number.isInteger(year)||month<1||month>13)return "none";
 const cnpj=String(expected.cnpj||"").replace(/\D/g,""),legal=plain(expected.legalName||"");
 // Alguns relatórios de folha só contêm a razão social; algumas GFDs só
 // contêm a raiz do CNPJ. Exige uma identificação interna correspondente.
 const cpfCnpj=cnpj.length===14&&new RegExp(cnpj.split("").join("[ .\\/-]*")).test(head);
 const rootCnpj=cnpj.length===14&&new RegExp("\\b"+cnpj.slice(0,8).split("").join("[ .\\/-]*")+"\\b").test(head);
 const company=cpfCnpj||(legal.length>=6&&(" "+canon+" ").includes(" "+legal+" "));
 if(!company&&!rootCnpj)return "none";
 const names=["","JANEIRO","FEVEREIRO","MARCO","ABRIL","MAIO","JUNHO","JULHO","AGOSTO","SETEMBRO","OUTUBRO","NOVEMBRO","DEZEMBRO"];
 const period=month<13&&new RegExp("\\b(?:0?"+month+"|"+names[month]+"|"+names[month].slice(0,3)+")\\s*[/ -]\\s*"+year+"\\b").test(head);
 const annual=/\b(?:13\s*(?:[º°O.]\s*)?(?:SAL|SALARIO)|DECIMO TERCEIRO)\b/.test(head)&&new RegExp("\\b"+year+"\\b").test(head);
 const second=/\b(?:2\s*[ªAO.]?\s*(?:PARC(?:ELA)?|P)|SEGUNDA PARCELA)\b/.test(head);
 const annualSlot=month>=11;
 const annualAllowed=annualSlot&&annual;
 const payroll=gavReportHeader(pages)||/\bIMAGEM DA FOLHA DE PAGAMENTO\b|\bRELATORIO (?:ANALITICO |SINTETICO )?(?:DA |DE )?FOLHA DE PAGAMENTO\b/.test(canon);
 if(payroll&&company){
  const found=annualAllowed&&second?parseFolha13(pages,year):parseFolha(pages,{year,month});
  if(found.status!=="OK")return "none";
  if(annualAllowed&&second)return "annual13Report";
  // Outros cálculos (férias, adiantamento, rescisão e 13º) não são folha mensal.
  if(month<=12&&period&&!annual&&!/\b(?:FOLHA DE FERIAS|FOLHA DE RESCISAO|ADIANTAMENTO SALARIAL|PRIMEIRA PARCELA)\b/.test(canon))return "report";
  return "none";
 }
 if(/\bRECIBO DE PAGAMENTO DE SALARIO\b/.test(canon)&&company){
  if(annualAllowed&&second&&/\bTOTAIS\b/.test(body))return "annual13Receipt";
  if(month<=12&&period&&!annual&&/\bTOTAIS\b/.test(body))return "receipt";
 }
 if(/\b(?:GFD GUIA DO FGTS DIGITAL|GUIA DO FGTS DIGITAL)\b/.test(canon)&&month<=12&&period&&parseFgts(pages).status==="OK")return "fgts";
 if(/\bFGTS DIGITAL\b/.test(canon)&&month<=12&&period&&/\bTIPO DE VALOR\b/.test(body))return "fgtsDetail";
 if(/\bDOCUMENTO DE ARRECADACAO DE RECEITAS FEDERAIS\b/.test(canon)&&/\b(?:1082|1099|1138|1646)\b/.test(body)){
  if(annualSlot&&parseCppDarf(pages,{year,month:13}).status==="OK")return "annual13Darf";
  if(month<=12&&parseCppDarf(pages,{year,month}).status==="OK")return "darf";
 }
 if(/\bDCTF\s*WEB\b|\bDCTFWEB\b/.test(canon)&&company){
  const annualPA=annualSlot&&new RegExp("\\bPERIODO (?:DE )?APURACAO "+year+"\\b").test(canon);
  if(!period&&!annualPA)return "none";
  const prefix=annualPA?"annual13":"";
  if(/\bDECLARACAO COMPLETA\b/.test(canon))return prefix?prefix+"DctfComplete":"dctfComplete";
  if(/\bRESUMO DE DEBITOS\b/.test(canon))return prefix?prefix+"DctfSummary":"dctfSummary";
  if(/\bRECIBO DE ENTREGA\b/.test(canon))return prefix?prefix+"FiscalReceipt":"dctfReceipt";
 }
 return "none";
}

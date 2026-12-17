import {parseFolha,parseFgts,parseRecibos,parseFgtsDetalhe,parseFolha13,parseCppDarf,parseCppDctf,parseCppDctfComplete,dctfIdentity,confirmCppAbsence,parseRecibos13,groupPdfTextItems} from "./fs12-extract.js?v=0.13.75";
import {DEFAULT_FORMULA,FORMULA_FIELDS,formulaTerms,formulaWarnings,compileFormula,calculateFormula} from "./fs12-formula.js?v=0.13.48";

/* FS12 - painel administrativo de EXTRAÇÃO AUTOMÁTICA de 12 competências.
   Os totais são fatos dos PDFs, não uma apuração tributária concluída. */
// Explica os campos indisponíveis sem modificar a fórmula nem presumir zeros.
// A folha com base e depósito iguais a zero comprova a ausência de FGTS mensal.
// Sem documento, sem leitura válida ou com guia existente, não se presume zero.
export function fs12FgtsNotDue(m){
 const ex=m.extraction||{},d=m.documents||{},r=ex.report_totals||{};
 return ex.report_status==="OK"&&Number.isSafeInteger(r.vencimentosCents)&&
  r.baseFgtsCents===0&&r.fgtsCalculadoCents===0&&
  ex.fgts_status==="NO_FILE"&&!(d.fgts||[]).length&&!(d.fgtsDetail||[]).length;
}


// Manual update: select only missing groups in the current cached FS12.
// Zero is a known value, and explicit inactivity is already complete.
export function fs12PendingGroups(m){
 if(m.noMovement===true)return [];
 const ex=m.extraction||{},r=ex.report_totals||{},d=ex.fgts_detail_totals||{},valid=Number.isSafeInteger;
 const groups=[];
 if(ex.report_status!=="OK"||!valid(r.vencimentosCents)||!valid(r.baseFgtsCents)||!valid(r.baseInssEmpCents))groups.push("report");
 if(!fs12FgtsNotDue(m)&&(ex.fgts_status!=="OK"||!valid(ex.fgts_totals?.fgtsGuiaCents)||ex.fgts_detail_status!=="VERIFIED"||!valid(d.fgtsMensalGuiaCents)||!valid(d.fgts13GuiaCents)))groups.push("fgts");
 const cppComplete=(status,totals)=>status==="OK"&&["cppEmpresaCents","cppRatCents","cppTotalCents"].every(k=>valid(totals?.[k]));
 if(!cppComplete(ex.cpp_darf_status,ex.cpp_darf_totals))groups.push("cpp");
 if(m.month===12&&m.annualNoMovement!==true){
  if(ex.decimo13_status!=="OK"||!valid(ex.decimo13_totals?.decimo13BrutoCents))groups.push("annual");
  if(!cppComplete(ex.cpp_13_status,ex.cpp_13_totals))groups.push("cpp13");
 }
 return groups;
}
export function fs12GroupHasDocs(m,group){
 const d=m.documents||{};
 const keys={report:["report","receipt"],fgts:["fgts","fgtsDetail"],cpp:["darf","dctf"],annual:["annual13Report","annual13Receipt"],cpp13:["annual13Darf","annual13Dctf","annual13FiscalReceipt"]};
 return (keys[group]||[]).some(k=>Array.isArray(d[k])&&d[k].length>0);
}

export function fs12PendingReasons(m,fields){
 if(m.noMovement===true)return [];
 const ex=m.extraction||{},d=m.documents||{},dec=m.month===12,issues=new Map();
 const valid=Number.isSafeInteger;
 const add=(key,label,status,reason,docs,action)=>{
  if(issues.has(key))return;
  const files=[...new Set((docs||[]).map(x=>x.name).filter(Boolean))].slice(0,4);
  const waitingForIdentity=!files.length&&(d.unidentified||[]).length>0;
  const state=waitingForIdentity?"PDFs aguardando identificação pelo conteúdo":status==="NO_FILE"?(files.length?"Arquivo localizado, ainda não extraído":"Documento não localizado"):status==="ERROR"?"Falha na leitura":status==="NO_TOTAL"?"Valor não identificado":status==="PARTIAL"?"Leitura incompleta":status==="UNVERIFIED"?"Composição não confirmada":status==="OK"||status==="VERIFIED"?"Campo não identificado":"Aguardando leitura";
  issues.set(key,{key,label,state,reason:waitingForIdentity?"O servidor está identificando os PDFs ainda não classificados.":String(reason||""),files,action:waitingForIdentity?"A identificação automática não depende do nome do arquivo.":action});
 };
 const salary=(field,label)=>{if(!valid(ex.report_totals?.[field]))add(field,label,ex.report_status,ex.report_reason,[...(d.report||[]),...(d.receipt||[])],"Conferir o relatório mensal da folha ou os recibos salariais.");};
 const annualSalary=()=>{if(dec&&m.annualNoMovement!==true&&!(ex.decimo13_status==="OK"&&valid(ex.decimo13_totals?.decimo13BrutoCents)))add("annualSalary","13º integral",ex.decimo13_status,ex.decimo13_reason,[...(d.annual13Report||[]),...(d.annual13Receipt||[])],"Conferir o relatório ou recibos da segunda parcela do 13º. Se estiver faltando, incluir no Drive.");};
 const guide=()=>{if(!fs12FgtsNotDue(m)&&!valid(ex.fgts_totals?.fgtsGuiaCents))add("guide","FGTS total",ex.fgts_status,ex.fgts_reason,d.fgts||[],"Conferir a guia FGTS Digital da competência.");};
 const detail=(field,label)=>{if(!fs12FgtsNotDue(m)&&(ex.fgts_detail_status!=="VERIFIED"||!valid(ex.fgts_detail_totals?.[field]))){guide();add(field,label,ex.fgts_detail_status,ex.fgts_detail_reason,[...(d.fgts||[]),...(d.fgtsDetail||[])],"Conferir o detalhamento da mesma guia FGTS (mensal e 13º).");}};
 const cpp=(annual,field,label)=>{
  if(annual&&(!dec||m.annualNoMovement===true))return;
  const totals=annual?ex.cpp_13_totals:ex.cpp_darf_totals,status=annual?ex.cpp_13_status:ex.cpp_darf_status;
  if(["OK","PARTIAL"].includes(status)&&valid(totals?.[field]))return;
  const docs=annual?[...(d.annual13Dctf||[]),...(d.annual13FiscalReceipt||[]),...(d.annual13Darf||[])]:[...(d.dctf||[]),...(d.darf||[])];
  add((annual?"annual:":"monthly:")+field,label+(annual?" do 13º":" mensal"),status,annual?ex.cpp_13_reason:ex.cpp_darf_reason,docs,"Conferir a composição do DARF "+(annual?"do 13º.":"do mês.")+" Se não for suficiente, usar declaração completa, resumo ou recibo DCTFWeb, quando disponíveis.");
 };
 for(const field of fields||[]){
  if(field==="VENCIMENTOS"||field==="TOTAL_VENCIMENTOS")salary("vencimentosCents","Vencimentos mensais");
  if(field==="DECIMO_TERCEIRO"||field==="TOTAL_VENCIMENTOS")annualSalary();
  if(field==="BASE_FGTS")salary("baseFgtsCents","Base FGTS");
  if(field==="BASE_INSS")salary("baseInssEmpCents","Base INSS empresa");
  if(field==="FGTS_TOTAL")guide();
  if(field==="FGTS_MENSAL")detail("fgtsMensalGuiaCents","FGTS mensal");
  if(field==="FGTS_13")detail("fgts13GuiaCents","FGTS 13º");
  if(["CPP_EMPRESA","CPP_TOTAL","CPP_13"].includes(field)){
   if(field!=="CPP_13")cpp(false,"cppEmpresaCents","CPP empresa (1138)");
   cpp(true,"cppEmpresaCents","CPP empresa (1138)");
  }
  if(["RAT","CPP_TOTAL","CPP_13"].includes(field)){
   if(field!=="CPP_13")cpp(false,"cppRatCents","RAT (1646)");
   cpp(true,"cppRatCents","RAT (1646)");
  }
  if(field==="CPP_TOTAL"||field==="CPP_13"){
   if(field!=="CPP_13"&&valid(ex.cpp_darf_totals?.cppEmpresaCents)&&valid(ex.cpp_darf_totals?.cppRatCents))cpp(false,"cppTotalCents","CPP total");
   if(dec&&valid(ex.cpp_13_totals?.cppEmpresaCents)&&valid(ex.cpp_13_totals?.cppRatCents))cpp(true,"cppTotalCents","CPP total");
  }
 }
 return [...issues.values()];
}

// Relatório independente da tela: imprime somente a empresa/período consultados.
export function buildFs12PrintDocument({company={},office="",pa="",period="",formula="",rows=[],totals={},generatedAt=new Date(),mode="detail"}){
 const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=cents=>Number.isSafeInteger(cents)?(cents/100).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";
 const fields=[["v","Vencimentos mensais"],["v13","13º integral (dez.)"],["vDoc","Total vencimentos + 13º"],["bfg","Base FGTS"],["binss","Base INSS empresa"],["fgtsMensal","FGTS mensal"],["fgts13","FGTS 13º"],["fgtsGuide","FGTS total"],["cppEmployer","CPP empresa"],["cppRat","RAT"],["cpp13","CPP 13º"],["cppTotal","CPP total"],["pgdas","Total PGDAS-D"]];
 const date=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(generatedAt);
 const digits=String(company.cnpj||"").replace(/\D/g,"");
 const cnpj=digits.length===14?digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,"$1.$2.$3/$4-$5"):String(company.cnpj||"—");
 const title="FS12 - "+(company.code?company.code+" - ":"")+(company.legalName||"Empresa")+" - "+pa.replace("-"," ");
 const valid=rows.filter(row=>row.inFactorR!==false&&Number.isSafeInteger(row.values?.pgdas)).length;
 const valueCell=(row,key)=>{
  const value=row.values?.[key];
  if(key==="pgdas"&&!Number.isSafeInteger(value))return '<td class="pending">'+(row.error?"Revisar":"Pendente")+'</td>';
  if(row.month!==12&&["v13","cpp13"].includes(key))return "<td>—</td>";
  if(!Number.isSafeInteger(value)&&Number.isSafeInteger(row.partial?.[key]))return '<td class="pending">'+money(row.partial[key])+'<small>Parcial</small></td>';
  return "<td>"+money(value)+"</td>";
 };
 const body=rows.map(row=>'<tr><th scope="row">'+escape(row.label)+(row.inFactorR===false?' *':'')+'</th>'+fields.map(([key])=>valueCell(row,key)).join("")+"</tr>").join("");
 const totalRow=fields.map(([key])=>{
  const a=totals[key]||{sum:0,count:0},complete=a.count===12;
  return '<td'+(complete?'':' class="pending"')+'>'+(a.count?money(a.sum):"—")+(complete?"":'<small>'+escape(a.count)+'/12'+(key==="pgdas"?" válidos":"")+'</small>')+'</td>';
 }).join("");
 const summary=mode==="totals";
 const total=totals.pgdas||{sum:0,count:0};
 const monthlyValues=rows.map(row=>'<tr><th scope="row">'+escape(row.label)+(row.inFactorR===false?' *':'')+'</th><td'+(Number.isSafeInteger(row.values?.pgdas)?'':' class="pending"')+'>'+(Number.isSafeInteger(row.values?.pgdas)?money(row.values.pgdas):"Pendente")+'</td></tr>').join("");
 const summaryHtml='<section class="summary"><div class="monthly-layout"><div><h2>Valores mensais para o PGDAS-D</h2><table class="summary-table"><thead><tr><th>Competência</th><th>Total PGDAS-D (R$)</th></tr></thead><tbody>'+
  monthlyValues+'<tr class="total"><th>TOTAL 12 MESES</th><td>'+(total.count===12?money(total.sum):"Não concluído")+'</td></tr></tbody></table>'+
  (total.count===12?"":'<p class="legend">'+escape(total.count)+'/12 competências calculadas. Não utilizar subtotal como definitivo.</p>')+'</div>'+
  '<aside><h2>Resumo dos 12 meses</h2><table class="summary-table compact-summary"><thead><tr><th>Descrição</th><th>Valor (R$)</th></tr></thead><tbody>'+
  [["v","Vencimentos mensais"],["v13","13º integral"],["vDoc","Vencimentos + 13º"],["fgtsGuide","FGTS total"],["cppEmployer","CPP empresa"],["cppRat","RAT"],["cppTotal","CPP total"]].map(([key,label])=>{
    const t=totals[key]||{sum:0,count:0};
    return '<tr><th scope="row">'+escape(label)+'</th><td>'+(t.count===12?money(t.sum):t.count?money(t.sum)+" (parcial)":"—")+'</td></tr>';
  }).join("")+'</tbody></table></aside></div></section>';
 return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(title)+'</title><style>'+
  '@page{size:A4 '+(summary?'portrait':'landscape')+';margin:10mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#17252d;margin:0;background:#e9edf0;font-size:10pt}.toolbar{display:flex;gap:8px;justify-content:center;padding:14px;background:#233b4d}.toolbar button{font:600 14px Arial;padding:9px 18px;border:0;border-radius:5px;cursor:pointer}.toolbar .print{background:#fff;color:#233b4d}.toolbar .close{background:#e3e9ec;color:#233b4d}.sheet{width:277mm;max-width:none;margin:16px auto;background:#fff;padding:7mm;box-shadow:0 2px 12px #a7b4bd}.heading{display:flex;justify-content:space-between;align-items:start;border-bottom:2px solid #263e50;padding-bottom:3mm;margin-bottom:3mm}.brand{font-size:9pt;text-transform:uppercase;letter-spacing:.7px;color:#38536a;font-weight:700}.heading h1{font-size:18pt;line-height:1.1;margin:3px 0}.date{font-size:8pt;text-align:right;color:#53626e}.meta{display:grid;grid-template-columns:1.7fr 1fr;gap:1.5mm 5mm;margin-bottom:3mm;font-size:9pt;line-height:1.4}.meta strong{font-weight:700}.formula{padding:2mm 0;font-size:8pt;overflow-wrap:anywhere}.formula strong{font-weight:700}table{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums;font-size:7.5pt}thead{display:table-header-group}thead th{background:#263e50;color:white;font-weight:700;text-align:right;padding:2mm 1mm;white-space:normal;line-height:1.15;overflow-wrap:break-word}thead th:first-child{width:8%;text-align:left}thead th:last-child{width:10%}tbody th,tbody td{text-align:right;padding:1.8mm .9mm;border-bottom:1px solid #dfe4e7;line-height:1.25;overflow-wrap:normal;white-space:nowrap}tbody th{text-align:left;font-weight:700}tbody tr:nth-child(even){background:#f6f8f9}tbody tr.total{background:#e0e8ed;font-weight:700;border-top:1.5px solid #526b7b;border-bottom:1.5px solid #526b7b}tbody tr.total td{border-left:1px solid #aebdc6;white-space:normal;overflow-wrap:anywhere}td small{display:block;font-size:6.5pt;font-weight:400;white-space:normal}.pending{color:#60471e}.legend{font-size:8pt;margin:2.5mm 0 0;line-height:1.4}.issues{margin-top:4mm}.issues h2{font-size:10pt;border-bottom:1px solid #c1ccd3;padding-bottom:1.5mm;margin-bottom:2mm}.issue{font-size:8pt;line-height:1.35;margin-bottom:2mm;break-inside:avoid}.issue p{margin:.7mm 0 0}.footer{font-size:7.5pt;color:#43515b;margin-top:3mm;border-top:1px solid #bdc9d0;padding-top:2mm}'+
  '@media screen{body{overflow-x:auto}.sheet{min-width:277mm}}@media print{html,body{width:auto;height:auto;background:white;-webkit-print-color-adjust:exact;print-color-adjust:exact}.toolbar{display:none!important}.sheet{width:auto;min-width:0;margin:0;padding:0;box-shadow:none}.heading,.meta,.formula,tr{break-inside:avoid}table{font-size:7.5pt}.issues{break-inside:auto}}'+
  (summary?'.sheet{width:190mm;min-width:190mm}.summary h2{font-size:10.5pt;margin:3mm 0 2mm}.monthly-layout{display:grid;grid-template-columns:1fr 1fr;gap:5mm;align-items:start;break-inside:avoid}.monthly-layout>div,.monthly-layout>aside{min-width:0}.summary-table{font-size:9pt}.summary-table thead th:first-child{width:52%}.summary-table thead th:last-child{width:48%}.summary-table th,.summary-table td{padding:2mm 1.4mm;white-space:normal;overflow-wrap:anywhere}.compact-summary{font-size:8pt}.compact-summary thead th:first-child{width:62%}.compact-summary thead th:last-child{width:38%}.final-value{margin-top:5mm;padding:5mm;border:1.5px solid #263e50;text-align:right;break-inside:avoid}.final-value div{font-size:23pt;font-weight:700;margin-top:2mm}@media print{.sheet{width:auto;min-width:0}}':'')+
  '</style></head><body><nav class="toolbar"><button type="button" class="print" id="fs12-print-confirm">Imprimir / Salvar PDF</button><button type="button" class="close" id="fs12-print-close">Fechar</button></nav>'+
  '<main class="sheet"><header class="heading"><div><div class="brand">GAV COMPARTILHAMENTO</div><h1>'+ (summary?'FS12 — totais para o PGDAS-D':'FS12 — consulta de competências') +'</h1><div>Levantamento da folha de salários para o PGDAS-D</div></div><div class="date">Emitido em '+escape(date)+'<br>Valores em R$</div></header>'+
  '<section class="meta"><div><strong>Empresa:</strong> '+escape((company.code?company.code+" · ":"")+(company.legalName||""))+'</div><div><strong>CNPJ:</strong> '+escape(cnpj)+'</div>'+
  '<div><strong>Período de referência:</strong> '+escape(period)+'</div><div><strong>Apuração PGDAS-D:</strong> '+escape(pa.slice(5)+"/"+pa.slice(0,4))+'</div>'+
  (office?'<div><strong>Escritório:</strong> '+escape(office)+'</div>':"")+'<div><strong>Competências calculadas:</strong> '+valid+'/12</div></section>'+
  '<div class="formula"><strong>Fórmula PGDAS-D:</strong> '+escape(formula)+'</div>'+
  (summary?summaryHtml:'<table><thead><tr><th>Competência</th>'+fields.map(([,label])=>'<th>'+escape(label)+'</th>').join("")+'</tr></thead><tbody>'+body+'<tr class="total"><th>TOTAL<br>12 MESES</th>'+totalRow+'</tr></tbody></table>'+
  '<p class="legend">— = sem valor identificado ou não se aplica. Parcial = somente valores já identificados. O total PGDAS-D considera apenas competências com todos os campos da fórmula.</p>')+
  (rows.some(row=>row.inFactorR===false)?'<p class="legend">* Competência adicional para consulta; não integra o total dos 12 meses do Fator R.</p>':'')+
  '<footer class="footer">GAV Compartilhamento · Relatório documental. Valores extraídos de documentos disponíveis; emissão de guia não comprova pagamento.</footer></main></body></html>';
}

export function fs12GroupStale(m,type,admin=false){
 const className=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
 const isComplete=d=>/DctfComplete|^dctfComplete$/.test(d.contentKind||"")||/DECLARACAO\s*COMPLETA/.test(className(d.name));
 const isSummary=d=>/DctfSummary|^dctfSummary$/.test(d.contentKind||"")||/RESUMO\s*(?:DE\s*)?DEBITOS/.test(className(d.name));
  if(m.noMovement===true||(m.annualNoMovement===true&&["annual","cpp13"].includes(type)))return false;
  const ex=m.extraction,d=m.documents||{};
  if(!ex)return true;
  const changed=(id,modified,doc)=>{
   if(!admin&&id&&!doc)return false;
   return String(id||"")!==String(doc?.id||"")||String(modified||"")!==String(doc?.modifiedAt||"");
  };
  if(type==="report"){
   const reports=d.report||[],receipts=d.receipt||[],saved=ex.report_sources||[];
   if(!admin&&ex.report_status==="OK"&&saved.some(s=>![...reports,...receipts].some(x=>x.id===s.id)))return false;
   const sources=ex.report_source_kind==="REPORT"&&ex.report_status==="OK"?reports.slice(0,1):[...reports.slice(0,1),...receipts];
   const signature=files=>files.map(x=>String(x.id)+":"+String(x.modifiedAt||"")).sort().join("|");
   return signature(sources)!==signature(saved)||(sources.length>0&&(ex.report_status!=="OK"||!Number.isSafeInteger(ex.report_totals?.vencimentosCents)));
  }
  if(type==="fgts"){
   const guide=d.fgts?.[0],detail=d.fgtsDetail?.[0];
   if(!admin&&((ex.fgts_document_id&&!guide)||(ex.fgts_detail_document_id&&!detail)))return false;
   return changed(ex.fgts_document_id,ex.fgts_modified_at,guide)||changed(ex.fgts_detail_document_id,ex.fgts_detail_modified_at,detail)||
    (!!guide&&(ex.fgts_status!=="OK"||!Number.isSafeInteger(ex.fgts_totals?.fgtsGuiaCents)))||
    (!!guide&&!!detail&&ex.fgts_detail_status!=="VERIFIED");
  }
  const dctfDocs=annual=>((annual?d.annual13Dctf:d.dctf)||[]).filter(x=>isComplete(x)||isSummary(x));
  if(type==="cpp"||type==="cpp13"){
   if(type==="cpp13"&&m.month!==12)return false;
   const annual=type==="cpp13",prefix=annual?"cpp_13_darf":"cpp_darf",status=annual?ex.cpp_13_status:ex.cpp_darf_status;
   const docs=[...(annual?d.annual13Darf||[]:d.darf||[]),...dctfDocs(annual)];
   const saved=docs.find(x=>x.id===ex[prefix+"_document_id"]);
   if(!admin&&ex[prefix+"_document_id"]&&!saved&&status==="OK")return false;
   const reason=annual?ex.cpp_13_reason:ex.cpp_darf_reason;
   const newerDeclaration=dctfDocs(annual).some(x=>Date.parse(x.modifiedAt||"")>Date.parse(ex.updated_at||""));
   const preferDeclaration=dctfDocs(annual).length>0&&(!/Declaração completa DCTFWeb|DCTFWeb: débito original|DARF: composição integral reconciliada/.test(reason||"")||(annual&&!String(reason||"").includes("[anual v7]")&&!String(reason||"").includes("DARF: composição integral reconciliada")));
   return !!docs.length&&(status!=="OK"||!saved||changed(ex[prefix+"_document_id"],ex[prefix+"_modified_at"],saved)||preferDeclaration||newerDeclaration)||
    (!docs.length&&!!ex[prefix+"_document_id"]&&admin);
  }
  if(type==="annual"){
   if(m.month!==12)return false;
   const docs=[...(d.annual13Report||[]),...(d.annual13Receipt||[])],saved=docs.find(x=>x.id===ex.decimo13_document_id);
   if(!admin&&ex.decimo13_document_id&&!saved)return false;
   const needRevision=!String(ex.decimo13_reason||"").includes("[anual v7]");
   const newer=docs.some(x=>Date.parse(x.modifiedAt||"")>Date.parse(ex.updated_at||""));
   return !!docs.length&&(ex.decimo13_status!=="OK"||!saved||changed(ex.decimo13_document_id,ex.decimo13_modified_at,saved)||needRevision||newer)||
    (!docs.length&&!!ex.decimo13_document_id&&admin);
  }
  return false;
 }

// Shared extractor: browser and server use identical document rules.
export async function readFs12Row({m,groups,readPages,targetCompany,isDriveFailure,expectedCompany=null}){
 const className=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
 const isComplete=d=>/DctfComplete|^dctfComplete$/.test(d.contentKind||"")||/DECLARACAO\s*COMPLETA/.test(className(d.name));
 const isSummary=d=>/DctfSummary|^dctfSummary$/.test(d.contentKind||"")||/RESUMO\s*(?:DE\s*)?DEBITOS/.test(className(d.name));
 const shouldRead=type=>groups.includes(type);
    const current=m.extraction||{};
    const row={year:m.year,month:m.month,expectedUpdatedAt:current.updated_at??null,processedGroups:groups,
     reportDocumentId:current.report_document_id||null,reportStatus:current.report_status||"NO_FILE",
     reportTotals:current.report_totals||{},reportReason:current.report_reason||"",
     fgtsDocumentId:current.fgts_document_id||null,fgtsStatus:current.fgts_status||"NO_FILE",
     fgtsTotals:current.fgts_totals||{},fgtsReason:current.fgts_reason||"",
     fgtsDetailDocumentId:current.fgts_detail_document_id||null,
     fgtsDetailStatus:current.fgts_detail_status||"NO_FILE",
     fgtsDetailTotals:current.fgts_detail_totals||{},
     decimo13DocumentId:current.decimo13_document_id||null,
     decimo13Status:current.decimo13_status||"NO_FILE",
     decimo13Totals:current.decimo13_totals||{},
     decimo13Reason:current.decimo13_reason||"",
     cppDarfDocumentId:current.cpp_darf_document_id||null,
     cppDarfStatus:current.cpp_darf_status||"NO_FILE",
     cppDarfTotals:current.cpp_darf_totals||{},
     cppDarfReason:current.cpp_darf_reason||"",
     cpp13DarfDocumentId:current.cpp_13_darf_document_id||null,
     cpp13Status:current.cpp_13_status||"NO_FILE",
     cpp13Totals:current.cpp_13_totals||{},
     cpp13Reason:current.cpp_13_reason||""};
    // Folha: primeiro o relatório geral; se ausente/ilegível, usar recibos.
    if(shouldRead("report")){
     const reports=m.documents?.report||[],receipts=m.documents?.receipt||[];
     const report=reports[0]||null;
     const sources=report?[report,...receipts]:receipts;
     row.reportSourceIds=sources.map(d=>d.id);
     row.reportSourceKind=report?"REPORT":receipts.length?"RECEIPTS":"NONE";
     row.reportDocumentId=report?.id||receipts[0]?.id||null;
     row.reportTotals={};
     if(!sources.length){
      row.reportStatus="NO_FILE";row.reportReason="Não há relatório geral ou recibo salarial indexado.";
     }else{
      let reportRead=null;
      try{
       if(report){
        reportRead=parseFolha(await readPages(report.id,"report",targetCompany),{year:m.year,month:m.month,cnpj:expectedCompany?.cnpj});
       }
       if(reportRead?.status==="OK"){
        row.reportStatus="OK";row.reportTotals=reportRead.totals;
        row.reportReason=reportRead.reason;row.reportSourceKind="REPORT";
        row.reportSourceIds=[report.id];
       }else if(receipts.length){
        const files=[];
        for(const doc of receipts){
         files.push({id:doc.id,name:doc.name,pages:await readPages(doc.id,"receipt",targetCompany)});
        }
        const found=parseRecibos(files,{year:m.year,month:m.month});
        row.reportStatus=found.status;row.reportTotals=found.totals;
        row.reportReason=(reportRead?.reason?reportRead.reason+" ":"")+found.reason+(found.status==="OK"?" Valores obtidos dos recibos.":"");
        if(found.status==="OK"){
         row.reportSourceKind="RECEIPTS";
         row.reportDocumentId=found.sources[0];
        }
       }else{
        row.reportStatus=reportRead?.status||"NO_TOTAL";
        row.reportReason=reportRead?.reason||"Relatório da folha ilegível e sem recibos salariais.";
       }
      }catch(e){
       if(isDriveFailure(e))throw e;
       row.reportStatus="ERROR";row.reportTotals={};
       row.reportReason=String(e?.message||"Falha ao ler os documentos salariais.").slice(0,400);
      }
     }
    }else{
     row.reportSourceKind=current.report_source_kind||"NONE";
     row.reportSourceIds=(current.report_sources||[]).map(x=>x.id).filter(Boolean);
    }
    // FGTS é independente das remunerações e dos recibos.
    if(shouldRead("fgts")){
     const doc=m.documents?.fgts?.[0]||null;
     const detailDoc=m.documents?.fgtsDetail?.[0]||null;
     row.fgtsDocumentId=doc?.id||null;row.fgtsTotals={};
     row.fgtsDetailDocumentId=detailDoc?.id||null;
     row.fgtsDetailStatus=detailDoc?"UNVERIFIED":"NO_FILE";
     row.fgtsDetailTotals={};
     if(!doc){
      row.fgtsStatus="NO_FILE";row.fgtsReason="Guia do FGTS não localizada.";
     }else{
      try{
       const found=parseFgts(await readPages(doc.id,"fgts",targetCompany));
       row.fgtsStatus=found.status;row.fgtsTotals=found.totals;
       row.fgtsReason=found.reason;
       if(found.status==="OK"&&detailDoc){
        try{
         const detail=parseFgtsDetalhe(
          await readPages(detailDoc.id,"fgtsDetail",targetCompany),
          found.totals.fgtsPrincipalCents??found.totals.fgtsGuiaCents);
         row.fgtsDetailStatus=detail.status;
         row.fgtsDetailTotals=detail.totals;
        }catch(detailError){
         if(isDriveFailure(detailError))throw detailError;
         row.fgtsDetailStatus="ERROR";
        }
       }
      }catch(e){
       if(isDriveFailure(e))throw e;
       row.fgtsStatus="ERROR";row.fgtsReason=String(e?.message||"Falha ao ler a guia do FGTS.").slice(0,400);
      }
     }
    }
    const readCpp=async(annual)=>{
     const docs=annual?m.documents?.annual13Darf||[]:m.documents?.darf||[];
     const fiscal=annual?m.documents?.annual13Dctf||[]:m.documents?.dctf||[];
     const order=list=>[...list].sort((a,b)=>String(b.modifiedAt||"").localeCompare(String(a.modifiedAt||"")));
     const complete=order(fiscal.filter(isComplete)),summaries=order(fiscal.filter(isSummary));
     const expected={year:m.year,month:annual?13:m.month};
     const parsed=[];
     let best={id:null,status:"NO_FILE",totals:{},reason:"Documento previdenciário não localizado."};
     for(const [list,parser] of [[complete,parseCppDctfComplete],[summaries,parseCppDctf]]){
      for(const doc of list){
       try{
        const pages=await readPages(doc.id,"dctf",targetCompany);
        let used=pages,result=parser(pages,expected);
        if(parser===parseCppDctfComplete&&result.status!=="OK"){
         const altPages=pages.map(p=>({...p,lines:p.stream||p.lines}));
         const alt=parser(altPages,expected);
         if(alt.status==="OK"||(result.status==="NO_TOTAL"&&alt.status==="PARTIAL")){used=altPages;result=alt;}
        }
        if(result.status==="OK"||result.status==="PARTIAL"){
         const identity=dctfIdentity(used);
         parsed.push({id:doc.id,...result,...identity,modifiedAt:doc.modifiedAt,complete:parser===parseCppDctfComplete,pages:used});
        }else if(best.status==="NO_FILE")best={id:doc.id,...result};
       }catch(e){if(isDriveFailure(e))throw e;if(best.status==="NO_FILE")best={id:doc.id,status:"ERROR",totals:{},reason:String(e?.message||"Falha de leitura.")};}
      }
     }
     if(parsed.length){
      parsed.sort((a,b)=>String(b.transmission||b.modifiedAt||"").localeCompare(String(a.transmission||a.modifiedAt||""))||Number(b.complete)-Number(a.complete));
      const latest=parsed[0];
      const same=parsed.filter(p=>latest.receipt&&p.receipt===latest.receipt);
      let chosen=same.find(p=>p.complete&&p.status==="OK")||same.find(p=>p.status==="OK")||same.find(p=>p.complete)||latest;
      if(annual&&chosen.status==="PARTIAL"&&chosen.complete){
       for(const receipt of m.documents?.annual13FiscalReceipt||[]){
        try{
         const rp=await readPages(receipt.id,"dctf",targetCompany);
         let confirmed=confirmCppAbsence(chosen.pages,rp,expected,chosen);
         if(confirmed.status!=="OK")confirmed=confirmCppAbsence(chosen.pages,rp.map(p=>({...p,lines:p.stream||p.lines})),expected,chosen);
         if(confirmed.status==="OK"){chosen=confirmed;break;}
        }catch(e){if(isDriveFailure(e))throw e;}
       }
      }
      const selected={id:chosen.id,status:chosen.status,totals:chosen.totals,reason:chosen.reason+(annual?" [anual v7]":"")+(chosen.transmission?" Transmissão "+chosen.transmission: "")};
      if(chosen.status==="OK")return selected;
      best=selected;
     }
     for(const doc of order(docs)){
      try{
       const pages=await readPages(doc.id,"darf",targetCompany);
       const result=parseCppDarf(pages,expected);
       if(result.status==="OK"){
        // Do not discard known, different assessed amounts from a partially read declaration.
        const conflict=parsed.length&&["cppEmpresaCents","cppRatCents"].some(k=>Number.isSafeInteger(best.totals?.[k])&&best.totals[k]!==result.totals[k]);
        if(!conflict)return {id:doc.id,...result};
        best.reason+=" DARF localizado, mas principal da guia difere dos débitos apurados identificados.";
       }else if((result.status==="PARTIAL"&&!parsed.length)||best.status==="NO_FILE")best={id:doc.id,...result};
      }catch(e){if(isDriveFailure(e))throw e;if(best.status==="NO_FILE")best={id:doc.id,status:"ERROR",totals:{},reason:String(e?.message||"Falha de leitura.")};}
     }
     return best;
    };
    if(shouldRead("cpp")){
     const result=await readCpp(false);
     row.cppDarfDocumentId=result.id;row.cppDarfStatus=result.status;row.cppDarfTotals=result.totals;row.cppDarfReason=result.reason;
    }
    if(shouldRead("annual")){
     const docs=[...(m.documents?.annual13Report||[]).map(d=>({...d,receipt:false})),...(m.documents?.annual13Receipt||[]).map(d=>({...d,receipt:true}))];
     let result={id:null,status:"NO_FILE",totals:{},reason:"Folha anual do 13º não localizada."};
     for(const doc of docs){
      try{
       const pages=await readPages(doc.id,doc.receipt?"receipt":"report",targetCompany);
       const read=doc.receipt?parseRecibos13(pages,m.year):parseFolha13(pages,m.year);
       result={id:doc.id,...read,reason:read.reason+" [anual v7]"};if(read.status==="OK")break;
      }catch(e){if(isDriveFailure(e))throw e;result={id:doc.id,status:"ERROR",totals:{},reason:String(e?.message||"Falha de leitura.")};}
     }
     row.decimo13DocumentId=result.id;row.decimo13Status=result.status;row.decimo13Totals=result.totals;row.decimo13Reason=result.reason;
    }
    if(shouldRead("cpp13")){
     const result=await readCpp(true);
     row.cpp13DarfDocumentId=result.id;row.cpp13Status=result.status;row.cpp13Totals=result.totals;row.cpp13Reason=result.reason;
    }

 return row;
}

export function createFs12({invoke,esc,context,refresh,toast,now=()=>new Date()}){
 const LABELS=["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
 const money=v=>v===null||v===undefined?"—":(Number(v)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 const csvNumber=v=>v===null||v===undefined?"":(Number(v)/100).toFixed(2).replace(".",",");
 const comp=m=>LABELS[m.month-1]+"/"+m.year;
 const className=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
 const isComplete=d=>/DctfComplete|^dctfComplete$/.test(d.contentKind||"")||/DECLARACAO\s*COMPLETA/.test(className(d.name));
 const isSummary=d=>/DctfSummary|^dctfSummary$/.test(d.contentKind||"")||/RESUMO\s*(?:DE\s*)?DEBITOS/.test(className(d.name));
 const currentPa=()=>{const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).formatToParts(now());return parts.find(p=>p.type==="year").value+"-"+parts.find(p=>p.type==="month").value;};
 const shiftPa=(value,offset)=>{const [y,m]=value.split("-").map(Number);const date=new Date(Date.UTC(y,m-1+offset,1));return date.toISOString().slice(0,7);};
 const periodLabel=value=>{const [y,m]=value.split("-").map(Number),start=shiftPa(value,-12),end=shiftPa(value,-1),fmt=v=>v.slice(5)+"/"+v.slice(0,4);return LABELS[m-1]+"/"+y+" ("+fmt(start)+"–"+fmt(end)+")";};
 let automaticPa=currentPa(),pa=automaticPa,officeId="",companyId="",overview=null,detail=null,loading=false,error="";
 let progress=null,jobToken=0,pdfLibraryPromise=null,ocrLibraryPromise=null;
 let formulaText=DEFAULT_FORMULA,formulaDraft=DEFAULT_FORMULA,
  formulaOpen=false,formulaError="",formulaSaving=false;
 const offices=()=>context().offices||[];
 const preview=()=>context().preview===true;
 const company=()=>overview?.companies?.find(c=>c.id===companyId)||null;
 const monthly=()=>detail?.months||[];
 const factorMonths=()=>monthly().filter(m=>m.inFactorR!==false);
 const status=m=>{
  const ext=m.extraction,report=m.documents?.report?.length||0,fgts=m.documents?.fgts?.length||0;
  if(!ext)return report||fgts?"Aguardando leitura":"Sem arquivos";
  if(ext.report_status==="ERROR"||ext.fgts_status==="ERROR")return "Falha na leitura";
  if(ext.report_status==="NO_TOTAL"||ext.fgts_status==="NO_TOTAL")return "Revisar leiaute";
  if(ext.report_status==="OK"&&ext.fgts_status==="OK"){
   // Somente valores de mesma natureza: FGTS mensal da folha x mensal da guia.
   if(ext.fgts_detail_status==="VERIFIED"){
    const calc=ext.report_totals?.fgtsCalculadoCents,
     mensal=ext.fgts_detail_totals?.fgtsMensalGuiaCents;
    if(calc!==null&&calc!==undefined&&mensal!==null&&mensal!==undefined&&
       Math.abs(calc-mensal)>1)return "Conferir FGTS mensal";
    if(ext.report_source_kind==="RECEIPTS")return "Recibos (conferir)";
    return (ext.fgts_detail_totals?.fgts13GuiaCents||0)>0?
     "Mensal + 13º conferidos":"FGTS mensal conferido";
   }
   if(ext.report_source_kind==="RECEIPTS")return "Recibos (conferir)";
   const calc=ext.report_totals?.fgtsCalculadoCents,guia=ext.fgts_totals?.fgtsGuiaCents;
   if(calc!==null&&calc!==undefined&&guia!==null&&guia!==undefined&&
      Math.abs(calc-guia)>1)return "Composição a conferir";
   return "Valores extraídos";
  }
  if(ext.report_status==="NO_FILE"&&ext.fgts_status==="NO_FILE")return "Sem arquivos";
  return "Parcial";
 };
 function addStyles(){
  if(document.getElementById("gav-fs12-auto-style"))return;
  const el=document.createElement("style");el.id="gav-fs12-auto-style";
  el.textContent=".gav-fs12{max-width:1510px}.gav-fs12 .fs12-warning{border:1px solid #e1c491;background:#fff9ee;color:#765923;border-radius:9px;padding:13px;margin:12px 0;font-size:12px;line-height:1.5}.gav-fs12 .fs12-note{font-size:12px;color:#546775;line-height:1.6;margin:8px 0}.gav-fs12 .fs12-filters{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.gav-fs12 .fs12-filters label{display:flex;flex-direction:column;gap:5px;min-width:185px;font-size:12px;font-weight:700;color:#546775}.gav-fs12 .fs12-filters select{border:1px solid #d4dee1;border-radius:8px;padding:9px;background:#fff;color:#253542;max-width:450px}.gav-fs12 .fs12-workspace{border:1px solid #d4dee1;background:white;border-radius:12px;margin-top:16px;padding:16px}.gav-fs12 .fs12-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.gav-fs12 .fs12-card{border:1px solid #e4ebed;border-radius:9px;padding:12px}.gav-fs12 .fs12-card span{display:block;font-size:11px;color:#546775}.gav-fs12 .fs12-card strong{display:block;font-size:19px;margin-top:5px;color:#203b56}.gav-fs12 .fs12-table{overflow-x:auto;max-width:100%}.gav-fs12 table{border-collapse:collapse;width:100%;min-width:1260px;table-layout:fixed;font-size:11px}.gav-fs12 th{background:#203b56;color:white;padding:8px 4px;text-align:right;white-space:normal;line-height:1.3;overflow-wrap:break-word}.gav-fs12 td{text-align:right;padding:8px 4px;border-bottom:1px solid #e6ebed;white-space:nowrap;font-variant-numeric:tabular-nums}.gav-fs12 th:first-child,.gav-fs12 td:first-child{text-align:left;width:74px;min-width:74px}.gav-fs12 .fs12-total td:first-child{white-space:normal;line-height:1.35}.gav-fs12 .fs12-total td:first-child span{display:block;white-space:nowrap}.gav-fs12 tr.fs12-total td{background:#dde8ee;border-top:2px solid #8ca5b6;border-bottom:2px solid #8ca5b6;border-left:1px solid #b0c3cf;padding-top:11px;padding-bottom:11px}.gav-fs12 tr.fs12-total td:not(:first-child){white-space:normal;overflow-wrap:anywhere;line-height:1.35}.gav-fs12 tr.fs12-total td small{display:block;white-space:nowrap;font-size:10px}.gav-fs12 tr.fs12-total td:nth-child(2),.gav-fs12 tr.fs12-total td:nth-child(5),.gav-fs12 tr.fs12-total td:nth-child(7),.gav-fs12 tr.fs12-total td:nth-child(10),.gav-fs12 tr.fs12-total td:nth-child(14){border-left:2px solid #55758b}.gav-fs12 tbody tr:nth-child(even){background:#f7f9f9}.gav-fs12 tr.fs12-total{background:#eaf0f2;font-weight:800}.gav-fs12 th:last-child{min-width:108px}.gav-fs12 .fs12-pgdas{font-weight:750;color:#203b56}.gav-fs12 .fs12-pgdas small{color:#7b6670;font-weight:400}.gav-fs12 .fs12-table tbody tr:not(.fs12-total){height:auto;min-height:0}.gav-fs12 .fs12-table tbody td{height:auto;min-height:0;vertical-align:middle}.gav-fs12 .fs12-pending-inline{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2;color:#79551f;font-size:10px;margin-top:3px;max-width:100%}.gav-fs12 .fs12-no-movement{display:block;font-size:9px;color:#376451;line-height:1.2;white-space:nowrap}.gav-fs12 .fs12-pending-list{margin-top:18px;padding:12px;border:1px solid #d7e0e5;border-radius:9px}.gav-fs12 .fs12-pending-month{padding:8px 0;border-top:1px solid #e6ebed;font-size:12px}.gav-fs12 .fs12-pending-month summary{cursor:pointer;color:#203b56}.gav-fs12 .fs12-pending-month ul{margin:8px 0 8px 18px;padding:0}.gav-fs12 .fs12-pending-month li{margin:8px 0;line-height:1.45}.gav-fs12 .fs12-config{padding:12px;margin:12px 0;border:1px solid #d7e0e5;border-radius:9px;background:#f8fafb}.gav-fs12 .fs12-config .fs12-choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:5px 12px;margin:10px 0}.gav-fs12 .fs12-config label{font-size:12px;display:flex;align-items:center;gap:7px}.gav-fs12 .fs12-config label input[type=checkbox]{margin:0}.gav-fs12 .fs12-config input[type=text]{box-sizing:border-box;width:100%;border:1px solid #bacdd7;border-radius:7px;padding:9px;font:12px ui-monospace,Consolas,monospace}.gav-fs12 .fs12-formula-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}.gav-fs12 .fs12-formula-error{color:#a12323;font-size:12px}.gav-fs12 .fs12-formula-warning{color:#79551f;font-size:11px;margin:6px 0}.gav-fs12 .fs12-state{font-size:11px;font-weight:700}.gav-fs12 .fs12-state.ok{color:#1d714b}.gav-fs12 .fs12-state.pending{color:#8b692e}.gav-fs12 .fs12-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0}.gav-fs12 .fs12-subtitle{font-weight:750;color:#253542;margin:6px 0 12px}.gav-fs12 .fs12-diff{color:#8f4e2d;font-weight:800}.gav-fs12 .fs12-aux{font-size:11px;color:#546775;margin-top:15px}.gav-fs12 progress{width:100%;height:11px;accent-color:#244b66}.gav-fs12 button:disabled{opacity:.55;cursor:wait}@media(max-width:750px){.gav-fs12 .fs12-cards{grid-template-columns:1fr}.gav-fs12 .fs12-filters label{width:100%}.gav-fs12 .fs12-filters select{max-width:100%}}";
  document.head.appendChild(el);
 }
 async function overviewLoad(){
  const token=++jobToken;
  loading=true;error="";progress=null;refresh();
  try{
   const ov=await invoke("gav-fs12","overview",{pa,officeId});
   if(token!==jobToken)return;
   overview=ov;
   if(!ov.companies.some(c=>c.id===companyId))companyId=ov.companies[0]?.id||"";
   await companyLoad(token);
  }catch(e){if(token===jobToken){error=e?.message||"Falha ao consultar FS12.";detail=null;}}
  finally{if(token===jobToken){loading=false;refresh();if(detail&&!preview())void extractMissing(token,false);}}
 }
 async function companyLoad(token){
  detail=null;
  if(!companyId)return;
  const result=await invoke("gav-fs12","company",{pa,companyId});
  if(token===jobToken){
   detail=result;
   formulaText=String(result?.formula||DEFAULT_FORMULA);
   formulaDraft=formulaText;
   formulaError="";
  }
 }
 async function load(){
  const actual=currentPa();
  if(actual!==automaticPa){pa=actual;automaticPa=actual;formulaOpen=false;}
  if(!officeId)officeId=context().officeId||"";
  await overviewLoad();
 }
 const selectOptions=(arr,key,label,selected)=>arr.map(x=>'<option value="'+esc(x[key])+'" '+(String(x[key])===String(selected)?'selected':'')+'>'+esc(label(x))+'</option>').join("");
 const candidates=(m)=>{
  if(m.noMovement===true)return {v:0,v13:0,vDoc:0,bfg:0,binss:0,binssFunc:0,fgtsCalc:0,fgtsGuide:0,fgtsMensal:0,fgts13:0,cppEmployer:0,cppRat:0,cppTotal:0,cpp13:0};
  const ex=m.extraction||{},december=m.month===12,fgtsNotDue=fs12FgtsNotDue(m);
  const monthlySalary=ex.report_totals?.vencimentosCents??null;
  const annualSalary=december&&m.annualNoMovement!==true?(ex.decimo13_status==="OK"?
   ex.decimo13_totals?.decimo13BrutoCents??null:null):0;
  const monthlyCpp=["OK","PARTIAL"].includes(ex.cpp_darf_status)?ex.cpp_darf_totals:null;
  const annualCpp=december&&m.annualNoMovement!==true?(["OK","PARTIAL"].includes(ex.cpp_13_status)?ex.cpp_13_totals:null):{
   cppEmpresaCents:0,cppRatCents:0,cppTotalCents:0};
  const sum=(field)=>monthlyCpp?.[field]!==null&&monthlyCpp?.[field]!==undefined&&
    annualCpp?.[field]!==null&&annualCpp?.[field]!==undefined?
    monthlyCpp[field]+annualCpp[field]:null;
  const manual=m.manualValues||{};
  const base={v:monthlySalary,v13:annualSalary,
   vDoc:monthlySalary!==null&&annualSalary!==null?monthlySalary+annualSalary:null,
   bfg:ex.report_totals?.baseFgtsCents??null,
   binss:ex.report_totals?.baseInssEmpCents??null,
   binssFunc:ex.report_totals?.baseInssFuncCents??null,
   fgtsCalc:ex.report_totals?.fgtsCalculadoCents??null,
   fgtsGuide:fgtsNotDue?0:ex.fgts_totals?.fgtsGuiaCents??null,
   fgtsMensal:fgtsNotDue?0:ex.fgts_detail_status==="VERIFIED"?ex.fgts_detail_totals?.fgtsMensalGuiaCents??null:null,
   fgts13:fgtsNotDue?0:ex.fgts_detail_status==="VERIFIED"?ex.fgts_detail_totals?.fgts13GuiaCents??null:null,
   cppEmployer:sum("cppEmpresaCents"),cppRat:sum("cppRatCents"),cppTotal:sum("cppTotalCents"),
   cpp13:december?annualCpp?.cppTotalCents??null:0};
  for(const [field,value] of Object.entries(manual))if(Object.hasOwn(base,field)&&Number.isSafeInteger(value))base[field]=value;
  if(Number.isSafeInteger(manual.v)||Number.isSafeInteger(manual.v13))base.vDoc=base.v!==null&&base.v13!==null?base.v+base.v13:null;
  if(Number.isSafeInteger(manual.cppEmployer)||Number.isSafeInteger(manual.cppRat)||Number.isSafeInteger(manual.cpp13))base.cppTotal=[base.cppEmployer,base.cppRat].every(Number.isSafeInteger)?base.cppEmployer+base.cppRat:null;
  return base;
 };
 function aggregate(key){
  const present=factorMonths().map(m=>candidates(m)[key]).filter(Number.isSafeInteger);
  const sum=present.reduce((a,v)=>a+v,0);
  return {sum,count:present.length};
 }
 const formulaForMonth=m=>{
  try{
   return calculateFormula(compileFormula(formulaText),candidates(m));
  }catch(e){return {status:"error",error:String(e?.message||e)};}
 };
 function page(){
  addStyles();
  const c=company(),months=monthly(),pop=progress;
  let html='<div class="gav-fs12"><div class="page-head"><div><div class="eyebrow">GAV · LEVANTAMENTO ADMINISTRATIVO</div>'+
   '<h1>FS12 — consulta de competências</h1><p>13 competências disponíveis; o mês adicional não integra o total dos 12 meses do Fator R.</p></div></div>'+
   '<div class="fs12-filters"><label>Apuração PGDAS-D<select id="fs12-pa">'+
   [...new Set([pa,...Array.from({length:24},(_,n)=>shiftPa(currentPa(),-n))])].filter(v=>v>="2021-01").sort().reverse().map(v=>'<option value="'+esc(v)+'" '+(pa===v?'selected':'')+'>'+esc(periodLabel(v))+'</option>').join("")+'</select></label>'+
   (context().client?"":'<label>Escritório<select id="fs12-office"><option value="">Todos os escritórios</option>'+
   selectOptions(offices(),"id",o=>o.display_name||o.code,officeId)+'</select></label>')+
   '<label>Empresa<select id="fs12-company">'+selectOptions(overview?.companies||[],"id",c=>(c.code?c.code+" · ":"")+c.legalName,companyId)+'</select></label></div>'+
   (preview()?'<p class="fs12-note">Prévia do cliente: somente consulta. Nenhuma fórmula ou extração será alterada.</p>':"")+
   '<div class="fs12-actions"><button class="btn btn-line btn-small" data-fs="reload" type="button" '+(loading||preview()?'disabled':'')+'>Atualizar documentos</button>'+
   '<button class="btn btn-dark btn-small" data-fs="rescan" type="button" '+(loading||!!pop||!detail||preview()?'disabled':'')+'>Reprocessar valores do período</button>'+
   '<button class="btn btn-dark btn-small" data-fs="print" type="button" '+(!detail||loading||!!pop?'disabled':'')+'>Imprimir FS12</button>'+
   '<button class="btn btn-line btn-small" data-fs="print-totals" type="button" '+(!detail||loading||!!pop?'disabled':'')+'>Imprimir totais PGDAS-D</button>'+ 
   '<button class="btn btn-line btn-small" data-fs="csv" type="button" '+(!detail?'disabled':'')+'>Exportar competências (CSV)</button>'+
   '<button class="btn btn-line btn-small" data-fs="formula" type="button" '+(!detail?'disabled':'')+'>Configurar Total PGDAS-D</button></div>';
  if(formulaOpen&&c&&detail){
   const selected=formulaTerms(formulaDraft),warnings=formulaWarnings(formulaDraft);
   html+='<div class="fs12-config"><strong>Quais valores entram no Total PGDAS-D?</strong>'+
    '<p class="fs12-note">Marque os campos para somar ou escreva uma fórmula com +, −, ×, ÷ e parênteses.</p>'+
    '<div class="fs12-choices">'+FORMULA_FIELDS.map(f=>
     '<label><input type="checkbox" data-fs-part="'+f.key+'" '+(selected.has(f.key)?'checked':'')+'>'+
      esc(f.label)+'</label>').join("")+'</div>'+
    '<label for="fs12-formula-input"><strong>Fórmula personalizada</strong></label>'+
    '<input id="fs12-formula-input" type="text" maxlength="240" spellcheck="false" value="'+esc(formulaDraft)+'">'+
    '<p id="fs12-formula-warning" class="fs12-formula-warning" aria-live="polite">'+esc(warnings.join(" "))+'</p>'+
    (formulaError?'<p class="fs12-formula-error" role="alert">'+esc(formulaError)+'</p>':"")+
    '<div class="fs12-formula-actions"><button type="button" class="btn btn-dark btn-small" data-fs="save-formula" '+(formulaSaving||preview()?'disabled':'')+'>Salvar fórmula</button>'+
    '<button type="button" class="btn btn-line btn-small" data-fs="reset-formula">Padrão</button>'+
    '<button type="button" class="btn btn-line btn-small" data-fs="cancel-formula">Fechar</button></div>'+
    '<p class="fs12-note">Fórmula de apoio: DARF completo: CPP/RAT ausentes valem zero; somente os valores existentes compõem a fórmula. Quando disponível, a DCTFWeb complementa com o débito apurado antes das compensações. A origem está na dica da célula. Os valores não comprovam pagamento.</p></div>';
  }
  if(error)html+='<div class="fs12-warning" role="alert">'+esc(error)+'</div>';
  if(pop)html+='<div class="fs12-workspace" role="status"><strong>Leitura automática:</strong> '+esc(pop.message)+
   '<p class="fs12-note">'+pop.done+' de '+pop.total+' competência(s) processadas.</p>'+
   '<progress value="'+pop.done+'" max="'+Math.max(1,pop.total)+'"></progress></div>';
  if(loading&&!detail)html+='<div class="fs12-workspace">Consultando documentos e resultados anteriores…</div>';
  if(c&&detail){
   const totalMonths=months.length,reportOk=months.filter(m=>m.noMovement===true||m.extraction?.report_status==="OK").length,
    fgtsOk=months.filter(m=>m.noMovement===true||m.extraction?.fgts_status==="OK"||fs12FgtsNotDue(m)).length;
   html+='<section class="fs12-workspace"><h2 class="fs12-subtitle">'+esc(c.legalName)+' · '+esc(c.cnpj||"")+'</h2>'+
    '<div class="fs12-cards"><div class="fs12-card"><span>Competências disponíveis</span><strong>'+totalMonths+'</strong></div>'+
    '<div class="fs12-card"><span>Competências de folha identificadas</span><strong>'+reportOk+'/'+totalMonths+'</strong></div>'+
    '<div class="fs12-card"><span>Competências FGTS identificadas</span><strong>'+fgtsOk+'/'+totalMonths+'</strong></div></div>'+
    ''+
    '<div class="fs12-table"><table><thead><tr><th>Competência</th><th>Vencimentos mensais</th><th>13º integral (dez.)</th><th>Total vencimentos + 13º</th><th>Base FGTS</th>'+
    '<th>Base INSS empresa</th><th>FGTS mensal</th><th>FGTS 13º</th><th>FGTS total</th>'+
    '<th>CPP empresa</th><th>RAT</th><th>CPP 13º</th><th>CPP total</th><th>Total PGDAS-D</th></tr></thead><tbody>';
   const pendingRows=[];
   for(const m of months){
    const v=candidates(m),calculated=formulaForMonth(m);
    const fields=FORMULA_FIELDS.filter(field=>!Number.isSafeInteger(v[field.source])).map(field=>field.key);
    const issues=fs12PendingReasons(m,fields);
    const blocked=calculated.status==="missing"?fs12PendingReasons(m,calculated.missing):[];
    if(issues.length||calculated.status!=="ok")pendingRows.push({m,issues,blocked,calculated});
    const shortReason=xs=>xs.map(x=>x.label+": "+x.state).join("; ");
    const partialLabel=field=>shortReason(fs12PendingReasons(m,[field]));
    const pgdasTitle=calculated.status==="missing"?
     "Sem dados: "+calculated.missing.join(", "):
     calculated.status==="error"?calculated.error:"Total da fórmula configurada";
    const partial=(field,total,...known)=>total!==null?money(total):known.some(Number.isSafeInteger)?money(known.filter(Number.isSafeInteger).reduce((a,b)=>a+b,0))+'<small class="fs12-pending-inline" title="'+esc(partialLabel(field)||"composição incompleta")+'">Parcial</small>':"—";
    const ex=m.extraction||{};
    html+='<tr><td><strong>'+comp(m)+'</strong>'+(context().admin===true&&!preview()?'<button type="button" class="btn btn-line btn-small" data-fs-edit="'+m.year+'-'+m.month+'" style="display:block;margin-top:4px;padding:3px 5px">Editar</button>':'')+(m.inFactorR===false?'<small class="fs12-no-movement" title="Mês adicional de consulta, excluído da soma do Fator R">Consulta</small>':'')+(m.noMovement===true?'<small class="fs12-no-movement" title="Sem movimento informado no controle de processamento">Sem mov.</small>':m.annualNoMovement===true?'<small class="fs12-no-movement" title="Sem movimento apenas no 13º; folha mensal preservada">13º sem mov.</small>':'')+'</td>'+
     '<td title="'+esc(m.extraction?.report_reason||"")+'">'+money(v.v)+'</td>'+
     '<td title="'+esc(m.extraction?.decimo13_reason||"13º anual")+
      '">'+(m.month===12?money(v.v13):"—")+'</td>'+
     '<td title="'+esc(ex.decimo13_reason||"")+'">'+partial("TOTAL_VENCIMENTOS",v.vDoc,v.v,m.month===12?v.v13:null)+'</td>'+
     '<td>'+money(v.bfg)+'</td><td>'+money(v.binss)+'</td>'+
     '<td>'+money(v.fgtsMensal)+'</td><td>'+money(v.fgts13)+'</td><td title="'+esc(fs12FgtsNotDue(m)?"Sem FGTS a recolher na folha: base e valor calculado iguais a zero; nenhuma guia localizada.":Number.isSafeInteger(m.extraction?.fgts_totals?.fgtsEncargosCents)?"Encargos da guia: "+money(m.extraction.fgts_totals.fgtsEncargosCents)+" · Valor total do FGTS na guia emitida":"Valor total do FGTS na guia emitida")+'">'+money(v.fgtsGuide)+'</td>'+
     '<td title="'+esc([m.extraction?.cpp_darf_reason,m.extraction?.cpp_13_reason].filter(Boolean).join(" | "))+
      '">'+partial("CPP_EMPRESA",v.cppEmployer,ex.cpp_darf_totals?.cppEmpresaCents,ex.cpp_13_totals?.cppEmpresaCents)+'</td>'+
     '<td title="RAT ajustado — código 1646">'+partial("RAT",v.cppRat,ex.cpp_darf_totals?.cppRatCents,ex.cpp_13_totals?.cppRatCents)+'</td>'+
     '<td title="CPP de 13º já incluída no total">'+(m.month===12?money(v.cpp13):"—")+'</td>'+
     '<td>'+partial("CPP_TOTAL",v.cppTotal,ex.cpp_darf_totals?.cppTotalCents,ex.cpp_13_totals?.cppTotalCents)+'</td>'+
     '<td class="fs12-pgdas" title="'+esc(pgdasTitle)+'">'+
      (calculated.status==="ok"?money(calculated.cents):calculated.status==="missing"?'Pendente<small class="fs12-pending-inline" title="'+esc(shortReason(blocked)||"Confira os campos da fórmula")+'">'+esc(blocked.length?blocked[0].label+(blocked.length>1?" +"+(blocked.length-1):""):"Ver motivos")+'</small>':'Revisar<small class="fs12-pending-inline">'+esc(calculated.error||"Fórmula inválida")+'</small>')+'</td></tr>';
   }
   html+='<tr class="fs12-total"><td title="Total dos 12 meses"><span>TOTAL</span><span>12 MESES</span></td>';
   for(const key of ["v","v13","vDoc","bfg","binss","fgtsMensal","fgts13","fgtsGuide",
    "cppEmployer","cppRat","cpp13","cppTotal"]){
    const a=aggregate(key);html+='<td title="'+a.count+'/12 competências com valor extraído">'+
     (a.count?money(a.sum):"—")+(a.count<12?' <small>('+a.count+'/12)</small>':'')+'</td>';
   }
   const pgdas=factorMonths().map(formulaForMonth);
   const valid=pgdas.filter(x=>x.status==="ok");
   const amount=valid.reduce((sum,x)=>sum+x.cents,0);
   html+='<td class="fs12-pgdas" title="'+valid.length+' das 12 competências com todos os campos da fórmula">'+
    (valid.length===12?money(amount):valid.length?"Parcial "+money(amount):"—")+(valid.length<12?' <small>('+valid.length+'/12)</small>':"")+
    '</td></tr></tbody></table></div>';
   if(pendingRows.length){
    html+='<section class="fs12-pending-list"><h3>Motivos das pendências por competência</h3><p class="fs12-note">Confira os documentos indicados. Após incluir ou corrigir os arquivos, clique em Atualizar documentos. Apenas campos usados na fórmula impedem o total PGDAS-D.</p>';
    for(const row of pendingRows){
     html+='<details class="fs12-pending-month" open><summary><strong>'+esc(comp(row.m))+'</strong> · '+(row.m.inFactorR===false?"Competência adicional de consulta":row.calculated.status==="ok"?"PGDAS-D calculado; outros campos pendentes":"PGDAS-D pendente")+'</summary>';
     if(row.calculated.status==="error")html+='<p>'+esc(row.calculated.error||"Fórmula inválida")+'</p>';
     const blockedKeys=new Set(row.blocked.map(x=>x.key));
     html+='<ul>'+row.issues.map(issue=>'<li><strong>'+esc(issue.label)+'</strong> — '+esc(issue.state)+(blockedKeys.has(issue.key)&&row.m.inFactorR!==false?' <strong>(impede PGDAS-D)</strong>':'')+
       (issue.reason?'<div>'+esc(issue.reason)+'</div>':'')+
       (issue.files.length?'<div>Arquivos localizados: '+esc(issue.files.join("; "))+'</div>':'')+
       '<div>'+esc(issue.action)+'</div></li>').join("")+'</ul></details>';
    }
    html+='</section>';
   }
   html+='</section>';
  }
  html+='</div>';
  return html;
 }
 function attach(root){
  root.querySelector("#fs12-pa")?.addEventListener("change",e=>{pa=e.target.value;formulaOpen=false;void overviewLoad();});
  root.querySelector("#fs12-office")?.addEventListener("change",e=>{officeId=e.target.value;companyId="";formulaOpen=false;void overviewLoad();});
  root.querySelector("#fs12-company")?.addEventListener("change",e=>{
   const token=++jobToken;companyId=e.target.value;error="";progress=null;loading=true;formulaOpen=false;refresh();
   void companyLoad(token).then(()=>{if(jobToken===token){loading=false;refresh();if(!preview())void extractMissing(token,false);}})
    .catch(err=>{if(jobToken===token){loading=false;error=err?.message||"Não foi possível carregar empresa.";refresh();}});
  });
  // Não redesenhar a tela ao sair do campo: isso destruiria o botão
  // Salvar antes de o clique ser disparado no navegador.
  root.querySelector("#fs12-formula-input")?.addEventListener("input",e=>{
   formulaDraft=String(e.target.value||"").trim().toUpperCase();
   formulaError="";
   const alert=root.querySelector("#fs12-formula-warning");
   if(alert)alert.textContent=formulaWarnings(formulaDraft).join(" ");
  });
  root.querySelectorAll("[data-fs-part]").forEach(chk=>chk.addEventListener("change",()=>{
   const selected=formulaTerms(formulaDraft);
   if(chk.checked)selected.add(chk.dataset.fsPart);
   else selected.delete(chk.dataset.fsPart);
   formulaDraft=FORMULA_FIELDS.filter(f=>selected.has(f.key)).map(f=>f.key).join(" + ");
   formulaError="";refresh();
  }));
  root.querySelectorAll("[data-fs-edit]").forEach(btn=>btn.addEventListener("click",async()=>{
   if(context().admin!==true||preview()||loading||!detail)return;
   const [year,month]=btn.dataset.fsEdit.split("-").map(Number);
   const m=detail.months.find(x=>x.year===year&&x.month===month);if(!m)return;
   const fields={v:"Vencimentos — total de proventos da folha",v13:"13º — total bruto da folha anual",bfg:"Base FGTS — relatório da folha",binss:"Base INSS — relatório da folha",fgtsGuide:"FGTS guia — total da guia FGTS Digital",fgtsMensal:"FGTS mensal — parcela mensal da guia",fgts13:"FGTS 13º — parcela do décimo terceiro",cppEmployer:"CPP Empresa — DCTFWeb: códigos 1138-01 + 1138-04 (e demais subcódigos 1138 pertinentes)",cppRat:"RAT/GILRAT — DCTFWeb: código 1646-01",cpp13:"CPP 13º — DCTFWeb anual: 1138 (CPP) + 1646 (RAT), conforme demonstrativo"};
   const values={...(m.manualValues||{})};
   const current=candidates(m);
   const allKeys=["v","bfg","binss","fgtsGuide","fgtsMensal","fgts13","cppEmployer","cppRat","v13","cpp13"];
   let keysToEdit=allKeys.filter(k=>current[k]===null||current[k]===undefined);
   if(month===11||month===12){
    const annual=window.confirm("Competência "+month+"/"+year+": deseja preencher também os campos do 13º salário?");
    keysToEdit=keysToEdit.filter(k=>!["v13","fgts13","cpp13"].includes(k));
    if(annual)keysToEdit.push(...["v13","fgts13","cpp13"].filter(k=>current[k]===null||current[k]===undefined));
   }else keysToEdit=keysToEdit.filter(k=>!["v13","fgts13","cpp13"].includes(k));
   if(!keysToEdit.length){toast("Nenhum campo sem valor nesta competência.");return;}
   const parseFormula=(raw)=>{
    const expr=raw.replace(/\s/g,"").replace(/(\d{1,3}(?:\.\d{3})+)(?=[,+*/()\-]|$)/g,x=>x.replace(/\./g,"")).replace(/,/g,".");
    const tokens=expr.match(/\d+(?:\.\d+)?|[()+*/-]/g)||[];
    if(!tokens.length||tokens.join("")!==expr||tokens.length>80)throw Error("Fórmula inválida");
    let pos=0;
    const atom=()=>{const t=tokens[pos++];if(t==="("){const v=add();if(tokens[pos++]!==")")throw Error("Parênteses inválidos");return v;}if(t==="-")return -atom();if(t==="+")return atom();if(!/^\d+(?:\.\d+)?$/.test(t||""))throw Error("Número inválido");return Number(t);};
    const mul=()=>{let v=atom();while(tokens[pos]==="*"||tokens[pos]==="/"){const op=tokens[pos++],b=atom();v=op==="*"?v*b:v/b;}return v;};
    const add=()=>{let v=mul();while(tokens[pos]==="+"||tokens[pos]==="-"){const op=tokens[pos++],b=mul();v=op==="+"?v+b:v-b;}return v;};
    const result=add();if(pos!==tokens.length||!Number.isFinite(result)||result<0||result>9999999999.99)throw Error("Resultado inválido");
    return Math.round(result*100);
   };
   let changed=false;
   for(const key of keysToEdit){
    let raw=window.prompt(fields[key]+"\n"+month+"/"+year+" — informe valor ou fórmula (ex.: 1105,40+324,20).\nDeixe vazio para pular; Cancelar encerra o preenchimento.", "");
    if(raw===null)break;
    if(!raw.trim())continue;
    try{values[key]=parseFormula(raw);changed=true;}catch(e){toast(String(e.message||e));}
   }
   if(!changed)return;
   loading=true;refresh();
   try{
    await invoke("gav-fs12","saveManualValues",{pa,companyId,year,month,values});
    detail=await invoke("gav-fs12","company",{pa,companyId});
    toast("Valor manual salvo.");
   }catch(e){toast(String(e?.message||e));}finally{loading=false;refresh();}
  }));
  root.querySelectorAll("[data-fs]").forEach(btn=>btn.addEventListener("click",()=>{
   const action=btn.dataset.fs;
   if(action==="reload")return void reloadDriveAndOverview(false);
   if(action==="rescan")return void reloadDriveAndOverview(true);
   if(action==="csv")return exportCsv();
   if(action==="print")return printFs12("detail");
   if(action==="print-totals")return printFs12("totals");
   if(action==="formula"){
    formulaDraft=formulaText;formulaError="";formulaOpen=!formulaOpen;refresh();return;
   }
   if(action==="cancel-formula"){
    formulaOpen=false;formulaError="";formulaDraft=formulaText;refresh();return;
   }
   if(action==="reset-formula"){
    formulaDraft=DEFAULT_FORMULA;formulaError="";refresh();return;
   }
   if(action==="save-formula")return void saveFormula();
  }));
 }
 async function saveFormula(){
  if(preview()||formulaSaving||!companyId||!detail)return;
  let compiled;
  try{compiled=compileFormula(formulaDraft);}
  catch(e){formulaError=String(e?.message||"Fórmula inválida.");refresh();return;}
  const selectedCompany=companyId,selectedPa=pa,token=jobToken;
  formulaSaving=true;formulaError="";refresh();
  try{
   const response=await invoke("gav-fs12","saveFormula",{companyId:selectedCompany,pa:selectedPa,
    expression:compiled.expression});
   if(token!==jobToken||companyId!==selectedCompany||pa!==selectedPa)return;
   formulaText=response.expression||compiled.expression;
   formulaDraft=formulaText;formulaError="";formulaOpen=false;
   if(detail)detail.formula=formulaText;
   toast("Fórmula do PGDAS-D salva para esta empresa e período.");
  }catch(e){
   if(token===jobToken)formulaError=String(e?.message||"Não foi possível salvar a fórmula.");
  }finally{formulaSaving=false;if(token===jobToken)refresh();}
 }
 const isDriveFailure=e=>/Drive|Google|refresh|autoriza|token|401|403|409|conex[aã]o/i.test(e?.message||"");
 async function reloadDriveAndOverview(force=false){
  if(preview()||loading||progress||!detail||!companyId)return;
  const key=m=>m.year+"-"+String(m.month).padStart(2,"0");
  const plan=new Map(monthly().map(m=>[key(m),fs12PendingGroups(m)]).filter(([,groups])=>groups.length));
  if(!force&&!plan.size){toast("Nenhuma competência pendente. Use Reprocessar valores do período para revisão geral.");return;}
  const token=++jobToken,targetCompany=companyId,targetPa=pa;
  loading=true;error="";refresh();
  try{
   if(context().admin===true){
    const periods=[...plan.keys()];
    const annualYears=[...new Set([...plan.entries()].filter(([,groups])=>groups.includes("annual")||groups.includes("cpp13")).map(([k])=>Number(k.slice(0,4))))];
    const result=await invoke("gav-drive-index","index",force?{companyId:targetCompany}:{companyId:targetCompany,periods,annualYears});
    if(token!==jobToken||companyId!==targetCompany||pa!==targetPa)return;
    toast(force?"Pasta sincronizada. Reprocessando o período completo.":"Documentos das competências pendentes sincronizados.");
   }
   const fresh=await invoke("gav-fs12","company",{pa:targetPa,companyId:targetCompany});
   if(token!==jobToken||companyId!==targetCompany||pa!==targetPa)return;
   detail=fresh;formulaText=String(fresh?.formula||DEFAULT_FORMULA);formulaDraft=formulaText;formulaError="";
  }catch(e){
   if(token===jobToken)error="Não foi possível atualizar os documentos: "+(e?.message||"falha desconhecida");
   return;
  }finally{if(token===jobToken){loading=false;refresh();}}
  if(token===jobToken){
   // Reavaliar pendências após sincronizar: o índice pode trazer documentos
   // que não existiam na visão anterior e a extração salva pode estar obsoleta.
   const refreshedPlan=new Map((detail?.months||[]).map(m=>[key(m),fs12PendingGroups(m)])
    .filter(([,groups])=>groups.length));
   await extractMissing(token,force,force?null:refreshedPlan);
  }
 }
 function stale(m,type){return fs12GroupStale(m,type,context().admin===true);}
 async function pdfLib(){
  if(window.pdfjsLib)return window.pdfjsLib;
  if(!pdfLibraryPromise)pdfLibraryPromise=new Promise((resolve,reject)=>{
   const js=document.createElement("script");
   js.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
   js.crossOrigin="anonymous";
   js.onload=()=>window.pdfjsLib?resolve(window.pdfjsLib):reject(Error("Leitor de PDF indisponível."));
   js.onerror=()=>reject(Error("Falha ao carregar biblioteca PDF."));
   document.head.appendChild(js);
  }).catch(e=>{pdfLibraryPromise=null;throw e;});
  const lib=await pdfLibraryPromise;
  lib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  return lib;
 }
 // OCR executado no próprio navegador: apenas o motor e o modelo de
 // idioma são baixados. Nenhum PDF, imagem ou texto é enviado ao CDN.
 async function ocrReport(pdf){
  if(!ocrLibraryPromise)ocrLibraryPromise=new Promise((resolve,reject)=>{
   if(window.Tesseract)return resolve(window.Tesseract);
   const js=document.createElement("script");
   js.src="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
   js.crossOrigin="anonymous";
   js.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(Error("Motor OCR indisponível."));
   js.onerror=()=>reject(Error("Motor OCR indisponível."));
   document.head.appendChild(js);
  }).catch(e=>{ocrLibraryPromise=null;throw e;});
  let worker;
  try{
   const lib=await ocrLibraryPromise;
   worker=await lib.createWorker("por",1,{
    workerPath:"https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js",
    corePath:"https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1",
    logger:()=>{}
   });
   await worker.setParameters({tessedit_pageseg_mode:"6"});
   const selected=[...new Set([1,Math.max(1,pdf.numPages-1),pdf.numPages])];
   const output=[];
   for(const n of selected){
    const page=await pdf.getPage(n),base=page.getViewport({scale:1});
    const viewport=page.getViewport({scale:Math.min(2.5,2200/Math.max(base.width,base.height))});
    const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    try{
     await page.render({canvasContext:canvas.getContext("2d",{willReadFrequently:true}),viewport}).promise;
     const result=await worker.recognize(canvas);
     output.push({page:n,lines:String(result.data.text||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),ocr:true});
    }finally{canvas.width=0;canvas.height=0;}
   }
   return output;
  }catch(e){throw Error("PDF sem texto pesquisável; reconhecimento visual não concluído neste navegador.");}
  finally{if(worker)await worker.terminate().catch(()=>{});}
 }
 async function readPages(documentId,type,scopeCompanyId){
  const blob=await invoke("gav-drive-pdf","read",{companyId:scopeCompanyId,documentId,mode:"inline"});
  const lib=await pdfLib();
  const pdf=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;
  try{
   if(type==="receipt"&&pdf.numPages>150)throw Error("Arquivo de recibos com mais de 150 páginas; exige leitura por partes.");
   if(type==="dctf"&&pdf.numPages>30)throw Error("Resumo de débitos extenso; exige conferência.");
   const nums=type==="dctf"?Array.from({length:pdf.numPages},(_,i)=>i+1):
    type==="fgtsDetail"?Array.from({length:Math.min(pdf.numPages,30)},(_,i)=>i+1):
    type==="receipt"?Array.from({length:pdf.numPages},(_,i)=>i+1):
    type==="report"?(pdf.numPages<=6?Array.from({length:pdf.numPages},(_,i)=>i+1):
    [...new Set([1,2,pdf.numPages-2,pdf.numPages-1,pdf.numPages].filter(n=>n>0&&n<=pdf.numPages))]):
    Array.from({length:Math.min(pdf.numPages,4)},(_,i)=>i+1);
   const pages=[];
   for(const n of nums){
    const page=await pdf.getPage(n);
    const txt=await page.getTextContent();
    // O FGTS Digital pode entregar PDFs com rotação 90°. Usar Y bruto do
    // PDF nesses arquivos lê COLUNAS como linhas e perde códigos 11/12.
    // O viewport transforma as coordenadas para a orientação VISUAL.
    const viewport=["fgtsDetail","dctf","darf"].includes(type)?page.getViewport({scale:1}):null;
    const lines=groupPdfTextItems(txt.items,viewport);
    const stream=["dctf","report"].includes(type)?txt.items.map(item=>String(item.str||"")).filter(Boolean):null;
    pages.push({page:n,lines,stream});
   }
   if(type==="report"&&!pages.some(p=>p.lines.some(x=>x.trim().length>5)))return await ocrReport(pdf);
   return pages;
  }finally{await pdf.destroy();}
 }
 async function extractMissing(token,force,plan=null){
  if(preview()||!detail||token!==jobToken)return;
  const targetCompany=companyId,targetPa=pa;
  const key=m=>m.year+"-"+String(m.month).padStart(2,"0");
  const groupsFor=m=>m.noMovement===true?[]:["report","fgts","cpp","annual","cpp13"].filter(type=>
   (!["annual","cpp13"].includes(type)||(m.month===12&&m.annualNoMovement!==true))&&(force||
   (plan?plan.get(key(m))?.includes(type)&&fs12GroupHasDocs(m,type):stale(m,type))));
  const todo=detail.months.map(m=>({m,groups:groupsFor(m)})).filter(item=>item.groups.length);
  if(!todo.length){if(plan)toast("Não há novos documentos legíveis nas pendências selecionadas.");return;}
  progress={done:0,total:todo.length,message:"Iniciando leitura dos PDFs…"};error="";refresh();
  const pending=[];
  try{
   for(const {m,groups} of todo){
    if(token!==jobToken)return;
    progress.message="Lendo "+comp(m)+" · "+detail.company.legalName;
    refresh();
    const row=await readFs12Row({m,groups,readPages,targetCompany,isDriveFailure,expectedCompany:detail?.company});
    if(token!==jobToken||pa!==targetPa||companyId!==targetCompany)return;
    pending.push(row);
    progress.done++;
    // Persistir em blocos curtos para retomar a execução sem refazer meses anteriores.
    if(pending.length>=2||progress.done===progress.total){
     await invoke("gav-fs12","saveExtractionBatch",{pa:targetPa,companyId:targetCompany,rows:pending.splice(0)});
     if(token!==jobToken)return;
     // Linhas já persistidas serão recarregadas do servidor.
     // Atualizar os resultados no mesmo fluxo sem obrigar nova abertura de PDFs.
     const fresh=await invoke("gav-fs12","company",{pa:targetPa,companyId:targetCompany});
     if(token===jobToken)detail=fresh;
    }
    refresh();
   }
   if(token===jobToken)toast(plan?"Atualização das pendências concluída: "+todo.length+" competência(s).":force?"Reprocessamento do período concluído.":"Levantamento automático concluído: "+todo.length+" competência(s).");
  }catch(e){
   if(token===jobToken){
    error="Leitura automática interrompida: "+(e?.message||"falha não identificada")+
     (isDriveFailure(e)?" Confira a autorização Google Drive do portal.":"");
   }
  }finally{if(token===jobToken){progress=null;refresh();}}
 }
 function printFs12(mode="detail"){
  if(!detail||loading||progress)return;
  const c=company();
  if(!c||detail.company?.id&&detail.company.id!==c.id)return;
  const rows=monthly().map(m=>{
   const values=candidates(m),calc=formulaForMonth(m),ex=m.extraction||{};
   const issues=fs12PendingReasons(m,FORMULA_FIELDS.filter(field=>!Number.isSafeInteger(values[field.source])).map(field=>field.key));
   const blocked=calc.status==="missing"?fs12PendingReasons(m,calc.missing):[];
   const sumKnown=(...nums)=>{const known=nums.filter(Number.isSafeInteger);return known.length?known.reduce((a,b)=>a+b,0):null;};
   const annual=m.month===12?ex.cpp_13_totals:null;
   return {label:comp(m),month:m.month,inFactorR:m.inFactorR!==false,values:{...values,pgdas:calc.status==="ok"?calc.cents:null},
    partial:{vDoc:sumKnown(values.v,m.month===12?values.v13:null),
     cppEmployer:sumKnown(ex.cpp_darf_totals?.cppEmpresaCents,annual?.cppEmpresaCents),
     cppRat:sumKnown(ex.cpp_darf_totals?.cppRatCents,annual?.cppRatCents),
     cppTotal:sumKnown(ex.cpp_darf_totals?.cppTotalCents,annual?.cppTotalCents)},
    issues,blockers:blocked.map(issue=>issue.key),error:calc.status==="error"?calc.error:""};
  });
  const totals=Object.fromEntries(["v","v13","vDoc","bfg","binss","fgtsMensal","fgts13","fgtsGuide","cppEmployer","cppRat","cpp13","cppTotal"].map(key=>[key,aggregate(key)]));
  const valid=rows.filter(row=>row.inFactorR!==false&&Number.isSafeInteger(row.values.pgdas));
  totals.pgdas={count:valid.length,sum:valid.reduce((sum,row)=>sum+row.values.pgdas,0)};
  const office=offices().find(o=>o.id===(detail.company?.officeId||c.officeId||officeId));
  const period=rows.length?rows[0].label+" a "+rows.at(-1).label:periodLabel(pa);
  const report=buildFs12PrintDocument({company:c,office:office?.display_name||office?.code||"",pa,period,formula:formulaText,rows,totals,generatedAt:now(),mode});
  const previewWindow=window.open("","_blank");
  if(!previewWindow){toast("Permita a abertura da janela de impressão do FS12.");return;}
  try{
   previewWindow.opener=null;
   previewWindow.document.open();
   previewWindow.document.write(report);
   previewWindow.document.close();
   previewWindow.document.getElementById("fs12-print-confirm")?.addEventListener("click",()=>{previewWindow.focus();previewWindow.print();});
   previewWindow.document.getElementById("fs12-print-close")?.addEventListener("click",()=>previewWindow.close());
   previewWindow.focus();
  }catch(e){
   try{previewWindow.close();}catch(_){}
   toast("Não foi possível abrir a impressão do FS12: "+String(e?.message||"erro de impressão."));
  }
 }
 function exportCsv(){
  if(!detail)return;
  const header=["Competência","Vencimentos mensais (R$)","13º integral dezembro (R$)",
   "Total vencimentos + 13º (R$)","Base FGTS (R$)","Base INSS empresa (R$)",
   "FGTS mensal (R$)","FGTS 13º (R$)","FGTS total (R$)","CPP empresa (R$)",
   "RAT (R$)","CPP 13º (R$)","CPP total (R$)","Total PGDAS-D (R$)"];
  const rows=[header];
  for(const m of monthly()){
   const v=candidates(m);
   rows.push([String(m.month).padStart(2,"0")+"/"+m.year+(m.inFactorR===false?" (consulta; fora do Fator R)":""),csvNumber(v.v),csvNumber(v.v13),
    csvNumber(v.vDoc),csvNumber(v.bfg),csvNumber(v.binss),
    csvNumber(v.fgtsMensal),csvNumber(v.fgts13),csvNumber(v.fgtsGuide),
    csvNumber(v.cppEmployer),csvNumber(v.cppRat),csvNumber(v.cpp13),csvNumber(v.cppTotal),
    formulaForMonth(m).status==="ok"?csvNumber(formulaForMonth(m).cents):""]);
  }
  const pgdas=factorMonths().map(formulaForMonth);
  const valid=pgdas.filter(x=>x.status==="ok");
  rows.push(["TOTAL DOS 12 MESES",...["v","v13","vDoc","bfg","binss",
   "fgtsMensal","fgts13","fgtsGuide","cppEmployer","cppRat","cpp13","cppTotal"].map(k=>{
    const x=aggregate(k);return x.count===12?csvNumber(x.sum):"INCOMPLETO "+x.count+"/12";
   }),valid.length===12?csvNumber(valid.reduce((sum,x)=>sum+x.cents,0)):
      "INCOMPLETO "+valid.length+"/12"]);
  const csv="\uFEFF"+rows.map(row=>row.map(x=>'"'+String(x??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="GAV_FS12_Extracao_"+pa+"_"+(company()?.cnpj||"empresa")+".csv";
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
 }
 return {page,attach,load};
}

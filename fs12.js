import {parseFolha,parseFgts,parseRecibos,parseFgtsDetalhe,parseFolha13,parseCppDarf,groupPdfTextItems} from "./fs12-extract.js?v=0.13.44";

/* FS12 - painel administrativo de EXTRAÇÃO AUTOMÁTICA de 12 competências.
   Os totais são fatos dos PDFs, não uma apuração tributária concluída. */
export function createFs12({invoke,esc,context,refresh,toast}){
 const LABELS=["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
 const money=v=>v===null||v===undefined?"—":(Number(v)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 const csvNumber=v=>v===null||v===undefined?"":(Number(v)/100).toFixed(2).replace(".",",");
 const comp=m=>LABELS[m.month-1]+"/"+m.year;
 const className=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
 let pa="2026-11",officeId="",companyId="",overview=null,detail=null,loading=false,error="";
 let progress=null,jobToken=0,pdfLibraryPromise=null;
 const offices=()=>context().offices||[];
 const company=()=>overview?.companies?.find(c=>c.id===companyId)||null;
 const monthly=()=>detail?.months||[];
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
  el.textContent=".gav-fs12{max-width:1510px}.gav-fs12 .fs12-warning{border:1px solid #e1c491;background:#fff9ee;color:#765923;border-radius:9px;padding:13px;margin:12px 0;font-size:12px;line-height:1.5}.gav-fs12 .fs12-note{font-size:12px;color:#546775;line-height:1.6;margin:8px 0}.gav-fs12 .fs12-filters{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.gav-fs12 .fs12-filters label{display:flex;flex-direction:column;gap:5px;min-width:185px;font-size:12px;font-weight:700;color:#546775}.gav-fs12 .fs12-filters select{border:1px solid #d4dee1;border-radius:8px;padding:9px;background:#fff;color:#253542;max-width:450px}.gav-fs12 .fs12-workspace{border:1px solid #d4dee1;background:white;border-radius:12px;margin-top:16px;padding:16px}.gav-fs12 .fs12-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.gav-fs12 .fs12-card{border:1px solid #e4ebed;border-radius:9px;padding:12px}.gav-fs12 .fs12-card span{display:block;font-size:11px;color:#546775}.gav-fs12 .fs12-card strong{display:block;font-size:19px;margin-top:5px;color:#203b56}.gav-fs12 .fs12-table{overflow-x:auto;max-width:100%}.gav-fs12 table{border-collapse:collapse;width:100%;min-width:1190px;font-size:12px}.gav-fs12 th{background:#203b56;color:white;padding:11px 8px;text-align:right;white-space:normal}.gav-fs12 td{text-align:right;padding:12px 8px;border-bottom:1px solid #e6ebed;white-space:nowrap;font-variant-numeric:tabular-nums}.gav-fs12 th:first-child,.gav-fs12 td:first-child{text-align:left}.gav-fs12 tbody tr:nth-child(even){background:#f7f9f9}.gav-fs12 tr.fs12-total{background:#eaf0f2;font-weight:800}.gav-fs12 .fs12-state{font-size:11px;font-weight:700}.gav-fs12 .fs12-state.ok{color:#1d714b}.gav-fs12 .fs12-state.pending{color:#8b692e}.gav-fs12 .fs12-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0}.gav-fs12 .fs12-subtitle{font-weight:750;color:#253542;margin:6px 0 12px}.gav-fs12 .fs12-diff{color:#8f4e2d;font-weight:800}.gav-fs12 .fs12-aux{font-size:11px;color:#546775;margin-top:15px}.gav-fs12 progress{width:100%;height:11px;accent-color:#244b66}.gav-fs12 button:disabled{opacity:.55;cursor:wait}@media(max-width:750px){.gav-fs12 .fs12-cards{grid-template-columns:1fr}.gav-fs12 .fs12-filters label{width:100%}.gav-fs12 .fs12-filters select{max-width:100%}}";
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
  finally{if(token===jobToken){loading=false;refresh();if(detail)void extractMissing(token,false);}}
 }
 async function companyLoad(token){
  detail=null;
  if(!companyId)return;
  const result=await invoke("gav-fs12","company",{pa,companyId});
  if(token===jobToken)detail=result;
 }
 async function load(){
  if(!officeId)officeId=context().officeId||"";
  await overviewLoad();
 }
 const selectOptions=(arr,key,label,selected)=>arr.map(x=>'<option value="'+esc(x[key])+'" '+(String(x[key])===String(selected)?'selected':'')+'>'+esc(label(x))+'</option>').join("");
 const candidates=(m)=>{
  const ex=m.extraction||{},december=m.month===12;
  const monthlySalary=ex.report_totals?.vencimentosCents??null;
  const annualSalary=december?(ex.decimo13_status==="OK"?
   ex.decimo13_totals?.decimo13BrutoCents??null:null):0;
  const monthlyCpp=ex.cpp_darf_status==="OK"?ex.cpp_darf_totals:null;
  const annualCpp=december?(ex.cpp_13_status==="OK"?ex.cpp_13_totals:null):{
   cppEmpresaCents:0,cppRatCents:0,cppTotalCents:0};
  const sum=(field)=>monthlyCpp?.[field]!==null&&monthlyCpp?.[field]!==undefined&&
    annualCpp?.[field]!==null&&annualCpp?.[field]!==undefined?
    monthlyCpp[field]+annualCpp[field]:null;
  return {v:monthlySalary,v13:annualSalary,
   vDoc:monthlySalary!==null&&annualSalary!==null?monthlySalary+annualSalary:null,
   bfg:ex.report_totals?.baseFgtsCents??null,
   binss:ex.report_totals?.baseInssEmpCents??null,
   binssFunc:ex.report_totals?.baseInssFuncCents??null,
   fgtsCalc:ex.report_totals?.fgtsCalculadoCents??null,
   fgtsGuide:ex.fgts_totals?.fgtsGuiaCents??null,
   fgtsMensal:ex.fgts_detail_status==="VERIFIED"?ex.fgts_detail_totals?.fgtsMensalGuiaCents??null:null,
   fgts13:ex.fgts_detail_status==="VERIFIED"?ex.fgts_detail_totals?.fgts13GuiaCents??null:null,
   cppEmployer:sum("cppEmpresaCents"),cppRat:sum("cppRatCents"),cppTotal:sum("cppTotalCents"),
   cpp13:december?annualCpp?.cppTotalCents??null:0};
 };
 function aggregate(key){
  const present=monthly().map(m=>candidates(m)[key]).filter(v=>v!==null);
  const sum=present.reduce((a,v)=>a+v,0);
  return {sum,count:present.length};
 }
 function page(){
  addStyles();
  const c=company(),months=monthly(),pop=progress;
  let html='<div class="gav-fs12"><div class="page-head"><div><div class="eyebrow">GAV · LEVANTAMENTO ADMINISTRATIVO</div>'+
   '<h1>FS12 — últimos 12 meses</h1><p>Folha mensal, 13º integral de dezembro e CPP apurada por código do DARF, sem presumir pagamento.</p></div></div>'+
   '<div class="fs12-warning"><strong>Levantamento documental, não PGDAS-D definitivo:</strong> o 13º integral da folha anual é mostrado em dezembro, sem somar novamente o adiantamento de novembro. A CPP apurada separa <strong>empresa (1138)</strong>, <strong>RAT ajustado (1646)</strong> e total; o INSS do empregado e terceiros ficam fora. As guias emitidas <strong>não comprovam recolhimento</strong>. O critério fiscal de pagamento e a CPP dentro do DAS ainda precisam de validação.</div>'+
   '<div class="fs12-filters"><label>Apuração PGDAS-D<select id="fs12-pa"><option value="2026-11" '+(pa==="2026-11"?'selected':'')+'>Novembro/2026 (11/2025–10/2026)</option>'+
   '<option value="2026-12" '+(pa==="2026-12"?'selected':'')+'>Dezembro/2026 (12/2025–11/2026)</option></select></label>'+
   '<label>Escritório<select id="fs12-office"><option value="">Todos os escritórios</option>'+
   selectOptions(offices(),"id",o=>o.display_name||o.code,officeId)+'</select></label>'+
   '<label>Empresa<select id="fs12-company">'+selectOptions(overview?.companies||[],"id",c=>(c.code?c.code+" · ":"")+c.legalName,companyId)+'</select></label></div>'+
   '<div class="fs12-actions"><button class="btn btn-line btn-small" data-fs="reload" type="button" '+(loading?'disabled':'')+'>Atualizar documentos</button>'+
   '<button class="btn btn-dark btn-small" data-fs="rescan" type="button" '+(loading||!!pop||!detail?'disabled':'')+'>Reprocessar valores dos 12 meses</button>'+
   '<button class="btn btn-line btn-small" data-fs="csv" type="button" '+(!detail?'disabled':'')+'>Exportar os 12 meses (CSV)</button></div>';
  if(error)html+='<div class="fs12-warning" role="alert">'+esc(error)+'</div>';
  if(pop)html+='<div class="fs12-workspace" role="status"><strong>Leitura automática:</strong> '+esc(pop.message)+
   '<p class="fs12-note">'+pop.done+' de '+pop.total+' competência(s) processadas.</p>'+
   '<progress value="'+pop.done+'" max="'+Math.max(1,pop.total)+'"></progress></div>';
  if(loading&&!detail)html+='<div class="fs12-workspace">Consultando documentos e resultados anteriores…</div>';
  if(c&&detail){
   const totalMonths=months.length,reportOk=months.filter(m=>m.extraction?.report_status==="OK").length,
    fgtsOk=months.filter(m=>m.extraction?.fgts_status==="OK").length;
   html+='<section class="fs12-workspace"><h2 class="fs12-subtitle">'+esc(c.legalName)+' · '+esc(c.cnpj||"")+'</h2>'+
    '<div class="fs12-cards"><div class="fs12-card"><span>Competências da apuração</span><strong>'+totalMonths+'</strong></div>'+
    '<div class="fs12-card"><span>Folhas com total extraído</span><strong>'+reportOk+'/'+totalMonths+'</strong></div>'+
    '<div class="fs12-card"><span>Guias FGTS com total extraído</span><strong>'+fgtsOk+'/'+totalMonths+'</strong></div></div>'+
    '<p class="fs12-note">Os valores abaixo são lidos em lote e mantidos para consultas futuras. Não é necessário abrir PDF por PDF.</p>'+
    '<div class="fs12-table"><table><thead><tr><th>Competência</th><th>Vencimentos mensais</th><th>13º integral (dez.)</th><th>Total documental mensal + 13º</th><th>Base FGTS</th>'+
    '<th>Base INSS empresa</th><th>INSS (base dos recibos)</th><th>FGTS calculado</th><th>FGTS mensal na guia</th><th>FGTS 13º na guia</th><th>FGTS total na guia</th>'+
    '<th>CPP empresa (1138)</th><th>RAT (1646)</th><th>CPP 13º incluída</th><th>Total CPP apurada</th><th>FS12 final</th><th>Conferência FGTS</th></tr></thead><tbody>';
   for(const m of months){
    const v=candidates(m),st=status(m),bad=st==="Conferir FGTS mensal";
    html+='<tr><td><strong>'+comp(m)+'</strong></td>'+
     '<td title="'+esc(m.extraction?.report_reason||"")+'">'+money(v.v)+'</td>'+
     '<td title="'+esc(m.extraction?.decimo13_reason||"13º anual documental")+
     '">'+(m.month===12?money(v.v13):"—")+'</td>'+
     '<td>'+money(v.vDoc)+'</td>'+
     '<td>'+money(v.bfg)+'</td><td>'+money(v.binss)+'</td><td>'+money(v.binssFunc)+'</td>'+
     '<td>'+money(v.fgtsCalc)+'</td><td class="'+(bad?'fs12-diff':'')+'">'+money(v.fgtsMensal)+'</td>'+
     '<td>'+money(v.fgts13)+'</td><td>'+money(v.fgtsGuide)+'</td>'+
     '<td title="'+esc([m.extraction?.cpp_darf_reason,m.extraction?.cpp_13_reason].filter(Boolean).join(" | "))+
      '">'+money(v.cppEmployer)+'</td>'+
     '<td title="RAT ajustado/GILRAT código 1646, sem presumir alíquota ou FAP">'+money(v.cppRat)+'</td>'+
     '<td title="Parcela do DARF anual do 13º, já incluída nas colunas CPP e RAT; não somar novamente">'+
       (m.month===12?money(v.cpp13):"—")+'</td>'+
     '<td title="Soma dos códigos 1138 e 1646 apurados (e 13º em dezembro). Não comprova pagamento.">'+money(v.cppTotal)+'</td>'+
     '<td title="Aguardando confirmação do critério fiscal da FS12">—</td>'+
     '<td title="'+esc([m.extraction?.report_reason,m.extraction?.fgts_reason,
     m.extraction?.fgts_detail_status==="VERIFIED"?"Composição da guia documentada":""].filter(Boolean).join(" | "))+
     '" class="fs12-state '+(["Valores extraídos","FGTS mensal conferido","Mensal + 13º conferidos"].includes(st)?'ok':'pending')+'">'+esc(st)+'</td></tr>';
   }
   html+='<tr class="fs12-total"><td>TOTAL DOS 12 MESES</td>';
   for(const key of ["v","v13","vDoc","bfg","binss","binssFunc","fgtsCalc","fgtsMensal","fgts13","fgtsGuide",
    "cppEmployer","cppRat","cpp13","cppTotal"]){
    const a=aggregate(key);html+='<td title="'+a.count+'/12 competências com valor extraído">'+
     (a.count?money(a.sum):"—")+(a.count<12?' <small>('+a.count+'/12)</small>':'')+'</td>';
   }
   html+='<td>—</td><td>Levantamento preliminar</td></tr></tbody></table></div>'+
    '<p class="fs12-note"><strong>Fontes:</strong> resumo da folha e recibos; em dezembro, folha anual da segunda parcela do 13º (vencimentos brutos, sem somar o adiantamento como remuneração adicional). CPP e RAT: principal dos DARFs previdenciários pelos códigos 1138 e 1646, inclusive DARF anual do 13º. A coluna CPP 13º já está incluída no total, não deve ser somada de novo. <strong>Terceiros e INSS do segurado estão excluídos.</strong> Se não houver os dois códigos comprovados, o total fica em branco. Estes são valores documentais apurados, não pagos nem homologados para PGDAS-D.</p>';
   const aux=months.filter(m=>m.documents?.additional13?.length).map(m=>comp(m)+' ('+m.documents.additional13.length+' arquivo(s) do 13º)');
   if(aux.length)html+='<p class="fs12-aux"><strong>Documentos auxiliares do 13º localizados:</strong> '+esc(aux.join("; "))+' — leitura tributária pendente.</p>';
   html+='</section>';
  }
  if(overview?.companies?.length){
   html+='<section class="fs12-workspace"><h2 class="fs12-subtitle">Empresas cadastradas</h2><p class="fs12-note">'+overview.companies.length+
    ' empresa(s) na seleção. Escolha uma para extrair automaticamente os 12 meses; as demais não são processadas em segundo plano.</p></section>';
  }
  html+='<p class="fs12-note">Acesso conforme permissões individuais da GAV. Os PDFs originais permanecem no Drive. Nenhuma informação é transmitida ao PGDAS-D.</p></div>';
  return html;
 }
 function attach(root){
  root.querySelector("#fs12-pa")?.addEventListener("change",e=>{pa=e.target.value;companyId="";void overviewLoad();});
  root.querySelector("#fs12-office")?.addEventListener("change",e=>{officeId=e.target.value;companyId="";void overviewLoad();});
  root.querySelector("#fs12-company")?.addEventListener("change",e=>{
   const token=++jobToken;companyId=e.target.value;error="";progress=null;loading=true;refresh();
   void companyLoad(token).then(()=>{if(jobToken===token){loading=false;refresh();void extractMissing(token,false);}})
    .catch(err=>{if(jobToken===token){loading=false;error=err?.message||"Não foi possível carregar empresa.";refresh();}});
  });
  root.querySelectorAll("[data-fs]").forEach(btn=>btn.addEventListener("click",()=>{
   const action=btn.dataset.fs;
   if(action==="reload")return void reloadDriveAndOverview();
   if(action==="rescan")return void extractMissing(jobToken,true);
   if(action==="csv")return exportCsv();
  }));
 }
 const isDriveFailure=e=>/Drive|Google|refresh|autoriza|token|401|403|409|conex[aã]o/i.test(e?.message||"");
 async function reloadDriveAndOverview(){
  if(loading||progress)return;
  if(companyId&&context().admin===true){
   loading=true;error="";refresh();
   try{
    await invoke("gav-drive-index","index",{companyId});
    toast("Pasta do Drive sincronizada. Atualizando os valores do período.");
   }catch(e){
    loading=false;
    error="Não foi possível sincronizar a pasta no Drive: "+(e?.message||"falha desconhecida")+
     ". Confira a autorização Google Drive ou a sincronização em andamento.";
    refresh();return;
   }
  }
  await overviewLoad();
 }
 function stale(m,type){
  const ex=m.extraction;
  if(!ex||Number(ex.extractor_version)!==5)return true;
  if(type==="report"){
   // O relatório geral tem prioridade; caso inexista ou seja ilegível, os
   // recibos são documentos auxiliares rastreados por ID e data de alteração.
   const reports=m.documents?.report||[],receipts=m.documents?.receipt||[];
   const sources=ex.report_source_kind==="REPORT"&&ex.report_status==="OK"?
    reports.slice(0,1):[...reports.slice(0,1),...receipts];
   const signature=files=>files.map(d=>String(d.id)+":"+
    String(d.modifiedAt||"")).sort().join("|");
   const saved=Array.isArray(ex.report_sources)?ex.report_sources:[];
   if(signature(sources)!==signature(saved))return true;
   return !["OK","NO_TOTAL","ERROR","NO_FILE"].includes(ex.report_status);
  }
  const doc=m.documents?.fgts?.[0],detailDoc=m.documents?.fgtsDetail?.[0],
   cppDoc=m.documents?.darf?.[0],
   annualReport=m.month===12?m.documents?.annual13Report?.[0]:null,
   annualDarf=m.month===12?m.documents?.annual13Darf?.[0]:null;
  const changed=(id,modified,source)=>String(id||"")!==String(source?.id||"")||
   String(modified||"")!==String(source?.modifiedAt||"");
  return changed(ex.fgts_document_id,ex.fgts_modified_at,doc)||
   changed(ex.fgts_detail_document_id,ex.fgts_detail_modified_at,detailDoc)||
   changed(ex.cpp_darf_document_id,ex.cpp_darf_modified_at,cppDoc)||
   changed(ex.decimo13_document_id,ex.decimo13_modified_at,annualReport)||
   changed(ex.cpp_13_darf_document_id,ex.cpp_13_darf_modified_at,annualDarf)||
   !["OK","NO_TOTAL","ERROR","NO_FILE"].includes(ex.fgts_status);
 }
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
 async function readPages(documentId,type,scopeCompanyId){
  const blob=await invoke("gav-drive-pdf","read",{companyId:scopeCompanyId,documentId,mode:"inline"});
  const lib=await pdfLib();
  const pdf=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;
  try{
   if(type==="receipt"&&pdf.numPages>150)throw Error("Arquivo de recibos com mais de 150 páginas; exige leitura por partes.");
   const nums=type==="fgtsDetail"?Array.from({length:Math.min(pdf.numPages,30)},(_,i)=>i+1):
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
    const viewport=type==="fgtsDetail"?page.getViewport({scale:1}):null;
    const lines=groupPdfTextItems(txt.items,viewport);
    pages.push({page:n,lines});
   }
   return pages;
  }finally{await pdf.destroy();}
 }
 async function extractMissing(token,force){
  if(!detail||token!==jobToken)return;
  const targetCompany=companyId,targetPa=pa;
  const todo=detail.months.filter(m=>force||stale(m,"report")||stale(m,"fgts"));
  if(!todo.length)return;
  progress={done:0,total:todo.length,message:"Iniciando leitura dos PDFs…"};error="";refresh();
  const pending=[];
  try{
   for(const m of todo){
    if(token!==jobToken)return;
    progress.message="Lendo "+comp(m)+" · "+detail.company.legalName;
    refresh();
    const current=m.extraction||{};
    const row={year:m.year,month:m.month,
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
    if(force||stale(m,"report")){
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
        reportRead=parseFolha(await readPages(report.id,"report",targetCompany));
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
        row.reportReason=found.reason+(report?" Resumo da folha não legível; usado fallback.":"");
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
    if(force||stale(m,"fgts")){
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
          found.totals.fgtsGuiaCents);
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
    if(force||stale(m,"fgts")){
     // CPP apurada no DARF do mês: parte empresa (1138) + RAT (1646).
     const cppDoc=m.documents?.darf?.[0]||null;
     row.cppDarfDocumentId=cppDoc?.id||null;
     row.cppDarfTotals={};
     row.cppDarfStatus=cppDoc?"NO_TOTAL":"NO_FILE";
     row.cppDarfReason=cppDoc?"DARF ainda não discriminado.":"DARF previdenciário não localizado.";
     if(cppDoc){
      try{
       const read=parseCppDarf(await readPages(cppDoc.id,"darf",targetCompany),
        {year:m.year,month:m.month});
       row.cppDarfStatus=read.status;row.cppDarfTotals=read.totals;
       row.cppDarfReason=read.reason;
      }catch(e){
       if(isDriveFailure(e))throw e;
       row.cppDarfStatus="ERROR";row.cppDarfReason=String(e?.message||"Erro de leitura DARF.");
      }
     }
     // Folha anual e DARF do 13º aparecem APENAS na linha de dezembro,
     // independentemente do mês em que a primeira parcela foi adiantada.
     if(m.month===12){
      const annualDoc=m.documents?.annual13Report?.[0]||null,
       annualCppDoc=m.documents?.annual13Darf?.[0]||null;
      row.decimo13DocumentId=annualDoc?.id||null;
      row.decimo13Status=annualDoc?"NO_TOTAL":"NO_FILE";
      row.decimo13Totals={};
      row.decimo13Reason=annualDoc?"13º ainda sem total bruto verificado.":"Folha anual do 13º não localizada.";
      if(annualDoc){
       try{
        const result=parseFolha13(await readPages(annualDoc.id,"report",targetCompany),m.year);
        row.decimo13Status=result.status;row.decimo13Totals=result.totals;
        row.decimo13Reason=result.reason;
       }catch(e){
        if(isDriveFailure(e))throw e;
        row.decimo13Status="ERROR";row.decimo13Reason=String(e?.message||"Erro na folha anual do 13º.");
       }
      }
      row.cpp13DarfDocumentId=annualCppDoc?.id||null;
      row.cpp13Status=annualCppDoc?"NO_TOTAL":"NO_FILE";
      row.cpp13Totals={};
      row.cpp13Reason=annualCppDoc?"DARF do 13º sem valores confirmados.":"DARF anual do 13º não localizado.";
      if(annualCppDoc){
       try{
        const result=parseCppDarf(await readPages(annualCppDoc.id,"darf",targetCompany),
         {year:m.year,month:13});
        row.cpp13Status=result.status;row.cpp13Totals=result.totals;
        row.cpp13Reason=result.reason;
       }catch(e){
        if(isDriveFailure(e))throw e;
        row.cpp13Status="ERROR";row.cpp13Reason=String(e?.message||"Erro no DARF do 13º.");
       }
      }
     }
    }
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
   if(token===jobToken)toast("Levantamento automático concluído para as 12 competências.");
  }catch(e){
   if(token===jobToken){
    error="Leitura automática interrompida: "+(e?.message||"falha não identificada")+
     (isDriveFailure(e)?" Confira a autorização Google Drive do portal.":"");
   }
  }finally{if(token===jobToken){progress=null;refresh();}}
 }
 function exportCsv(){
  if(!detail)return;
  const header=["Competência","Vencimentos mensais (R$)","13º integral dezembro (R$)",
   "Total remuneração documental (R$)","Base FGTS (R$)","Base INSS empresa (R$)",
   "Base INSS recibos (R$)","FGTS calculado (R$)","FGTS mensal na guia (R$)",
   "FGTS 13º na guia (R$)","FGTS total na guia (R$)","CPP empresa 1138 (R$)",
   "RAT 1646 (R$)","CPP do 13º incluída (R$)","CPP total apurada (R$)",
   "Fonte folha","Conferência FGTS","FS12 homologada"];
  const rows=[header];
  for(const m of monthly()){
   const v=candidates(m);
   rows.push([String(m.month).padStart(2,"0")+"/"+m.year,csvNumber(v.v),csvNumber(v.v13),
    csvNumber(v.vDoc),csvNumber(v.bfg),csvNumber(v.binss),csvNumber(v.binssFunc),
    csvNumber(v.fgtsCalc),csvNumber(v.fgtsMensal),csvNumber(v.fgts13),csvNumber(v.fgtsGuide),
    csvNumber(v.cppEmployer),csvNumber(v.cppRat),csvNumber(v.cpp13),csvNumber(v.cppTotal),
    m.extraction?.report_source_kind||"",status(m),"NÃO HOMOLOGADA"]);
  }
  rows.push(["TOTAIS PRELIMINARES",...["v","v13","vDoc","bfg","binss","binssFunc",
   "fgtsCalc","fgtsMensal","fgts13","fgtsGuide","cppEmployer","cppRat","cpp13","cppTotal"].map(k=>{
    const x=aggregate(k);return x.count===12?csvNumber(x.sum):"INCOMPLETO "+x.count+"/12";
   }),"","PRELIMINAR","NÃO HOMOLOGADA"]);
  const csv="\uFEFF"+rows.map(row=>row.map(x=>'"'+String(x??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="GAV_FS12_Extracao_"+pa+"_"+(company()?.cnpj||"empresa")+".csv";
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
 }
 return {page,attach,load};
}

/* GAV Compartilhamento — FS12 (PA 11 e 12/2026).
   Valores só são considerados concluídos após conferência administrativa.
   Ler PDF oferece trechos de apoio, NUNCA valida automaticamente pagamentos. */
export function createFs12({invoke,esc,context,refresh,toast}){
 const LABELS=["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
 const formatCents=v=>v===null||v===undefined?"—":(Number(v)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 const editCents=v=>v===null||v===undefined?"":(Number(v)/100).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
 const parseCents=value=>{
  const txt=String(value||"").trim();
  if(!txt)return null;
  if(!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(txt))throw Error("Use valores em reais no formato 1.234,56.");
  const [inteiro,decimais=""]=txt.replace(/\./g,"").split(",");
  const cents=Number(inteiro)*100+Number((decimais+"00").slice(0,2));
  if(!Number.isSafeInteger(cents)||cents>999999999999)throw Error("Valor fora do limite.");
  return cents;
 };
 let pa="2026-11",officeId="",companyId="",monthKey="",overview=null,detail=null;
 let busy=false,error="",reading="",readError="",readLines=[],pdfjsPromise=null;
 let loaded=false;
 const officeOptions=()=>context().offices||[];
 const selectedCompany=()=>overview?.companies?.find(c=>c.id===companyId)||null;
 const selectedMonth=()=>detail?.months?.find(m=>m.key===monthKey)||null;
 const monthName=m=>LABELS[m.month-1]+"/"+m.year;
 const evidenceLabel=(docs)=>docs?.length?docs.length+" arquivo(s)":"Não localizado";
 const approved=m=>!!(m?.entry?.remunerations_checked&&m?.entry?.cpp_checked&&m?.entry?.fgts_checked);
 if(!document.getElementById("gav-fs12-styles")){
  const style=document.createElement("style");style.id="gav-fs12-styles";
  style.textContent=".gav-fs12{max-width:1480px}.gav-fs12 .fs12-filters{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.gav-fs12 .fs12-filters label{display:flex;flex-direction:column;gap:6px;min-width:180px;font-size:12px;font-weight:800;color:#546775}.gav-fs12 select,.gav-fs12 input,.gav-fs12 textarea{border:1px solid #d4dee1;border-radius:9px;padding:10px;color:#253542;background:#fff;width:100%;box-sizing:border-box}.gav-fs12 .fs12-note{font-size:12px;color:#546775;line-height:1.65}.gav-fs12 .fs12-alert{border:1px solid #e3c996;border-radius:10px;background:#fffaf0;padding:12px;color:#775d24;font-size:12px;margin:14px 0}.gav-fs12 .fs12-section{background:#fff;border:1px solid #d4dee1;border-radius:12px;padding:16px;margin:14px 0}.gav-fs12 .fs12-cards{display:grid;grid-template-columns:repeat(3,minmax(160px,1fr));gap:12px;margin:14px 0}.gav-fs12 .fs12-card{border:1px solid #d4dee1;border-radius:9px;padding:13px}.gav-fs12 .fs12-card b{display:block;font-size:19px;margin-top:6px}.gav-fs12 .fs12-scroll{overflow-x:auto}.gav-fs12 table{width:100%;border-collapse:collapse;min-width:770px;font-size:12px}.gav-fs12 td,.gav-fs12 th{border-bottom:1px solid #e7ebed;text-align:left;padding:10px;vertical-align:top}.gav-fs12 th{background:#f1f4f3;color:#253542}.gav-fs12 .fs12-status{font-weight:700;color:#946d2d}.gav-fs12 .fs12-status.ok{color:#246342}.gav-fs12 .fs12-fields{display:grid;grid-template-columns:repeat(3,minmax(170px,1fr));gap:12px}.gav-fs12 .fs12-fields label{font-size:12px;font-weight:700;display:flex;flex-direction:column;gap:7px}.gav-fs12 .fs12-check{display:flex;align-items:center;gap:8px;font-size:12px;margin-top:5px}.gav-fs12 .fs12-check input{width:17px;height:17px}.gav-fs12 .fs12-docs{display:grid;grid-template-columns:repeat(4,minmax(160px,1fr));gap:12px;margin:15px 0}.gav-fs12 .fs12-doc-list{border:1px solid #e0e5e6;border-radius:10px;padding:10px;min-width:0}.gav-fs12 .fs12-doc-list b{display:block;margin-bottom:8px}.gav-fs12 .fs12-doc-item{border-top:1px solid #edf0f1;padding-top:8px;margin-top:8px;overflow-wrap:anywhere;font-size:11px}.gav-fs12 .fs12-doc-actions{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}.gav-fs12 .fs12-extract{white-space:pre-wrap;max-height:250px;overflow:auto;background:#f1f4f3;padding:12px;border-radius:8px;font-size:11px}.gav-fs12 .fs12-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}.gav-fs12 button:disabled{opacity:.55;cursor:wait}@media(max-width:750px){.gav-fs12 .fs12-fields,.gav-fs12 .fs12-docs,.gav-fs12 .fs12-cards{grid-template-columns:1fr}}";
  document.head.appendChild(style);
 }
 async function loadOverview(){
  const currentOffice=officeId;
  busy=true;error="";refresh();
  try{
   overview=await invoke("gav-fs12","overview",{pa,officeId:currentOffice});
   if(!overview.companies.some(c=>c.id===companyId))companyId=overview.companies[0]?.id||"";
   await loadCompany(false);
   loaded=true;
  }catch(e){error=e?.message||"Falha ao carregar a FS12.";detail=null;}
  finally{busy=false;refresh();}
 }
 async function loadCompany(draw=true){
  detail=null;readLines=[];readError="";
  if(companyId){
   detail=await invoke("gav-fs12","company",{pa,companyId});
   if(!detail.months.some(m=>m.key===monthKey))monthKey=detail.months[detail.months.length-1]?.key||"";
  }
  if(draw)refresh();
 }
 async function load(){
  if(!officeId)officeId=context().officeId||"";
  await loadOverview();
 }
 function selectOptions(items,idProp,nameProp,chosen){
  return items.map(item=>'<option value="'+esc(item[idProp])+'" '+(item[idProp]===chosen?'selected':'')+'>'+esc(nameProp(item))+'</option>').join("");
 }
 function page(){
  const list=overview?.companies||[],s=selectedCompany(),months=detail?.months||[],selected=selectedMonth();
  let html='<div class="gav-fs12"><div class="page-head"><div><div class="eyebrow">CONTROLE FISCAL · ACESSO EXCLUSIVO GAV</div><h1>FS12 — Simples Nacional</h1><p>Folha dos 12 meses anteriores ao período de apuração, com conferência de CPP e FGTS.</p></div></div>'+
   '<div class="fs12-alert"><strong>Regra de segurança:</strong> arquivos encontrados não comprovam recolhimento. Os valores são registrados como revisados somente com sua confirmação. Empresas do Simples devem ser identificadas pela GAV; o cadastro atual não informa esse regime automaticamente. Não transmite nada ao PGDAS-D.</div>'+
   '<div class="fs12-filters"><label>Apuração<select id="fs12-pa"><option value="2026-11" '+(pa==="2026-11"?'selected':'')+'>Novembro/2026</option><option value="2026-12" '+(pa==="2026-12"?'selected':'')+'>Dezembro/2026</option></select></label>'+
   '<label>Escritório<select id="fs12-office"><option value="">Todos os escritórios</option>'+
   selectOptions(officeOptions(),"id",o=>o.display_name||o.code,officeId)+'</select></label>'+
   '<label>Empresa<select id="fs12-company">'+selectOptions(list,"id",c=>(c.code?c.code+" · ":"")+c.legalName,companyId)+'</select></label></div>'+
   '<div class="fs12-actions"><button class="btn btn-line btn-small" type="button" data-fs="reload" '+(busy?'disabled':'')+'>Atualizar levantamento</button>'+
   '<button class="btn btn-line btn-small" type="button" data-fs="csv" '+(!list.length?'disabled':'')+'>Exportar situação das empresas (CSV)</button></div>';
  if(error)html+='<div class="fs12-alert" role="alert">'+esc(error)+'</div>';
  if(busy&&!overview)html+='<div class="fs12-section">Consultando o inventário administrativo…</div>';
  if(overview){
   const full=list.filter(c=>c.totalCents!==null);
   const verified=list.reduce((sum,c)=>sum+Number(c.verifiedMonths||0),0);
   html+='<div class="fs12-cards"><div class="fs12-card"><small>Empresas cadastradas nesta seleção</small><b>'+list.length+'</b></div>'+
   '<div class="fs12-card"><small>Empresas com 12 meses conferidos</small><b>'+full.length+'</b></div>'+
   '<div class="fs12-card"><small>Competências com conferência completa</small><b>'+verified+'</b></div></div>';
  }
  if(s){
   const interval=months.length?monthName(months[0])+' a '+monthName(months[months.length-1]):"";
   html+='<section class="fs12-section"><h2 style="font-size:18px;margin:0 0 8px">'+esc(s.legalName)+'</h2>'+
    '<p class="fs12-note">CNPJ '+esc(s.cnpj||"")+' · Referência: '+esc(interval)+' · Conferidos: '+Number(s.verifiedMonths||0)+'/12</p>'+
    '<p class="fs12-note"><strong>Total FS12:</strong> '+formatCents(detail?.totalCents)+
    (detail?.totalCents===null?' — pendente de conferência integral':' — 12 meses integralmente conferidos')+'</p>';
   if(!detail)html+='<p class="fs12-note">Selecione uma empresa ou atualize a consulta.</p>';
   else{
    html+='<div class="fs12-scroll"><table><thead><tr><th>Mês</th><th>Relatório da folha</th><th>DARF previdenciário</th><th>FGTS</th><th>DCTFWeb / Créditos</th><th>Conferência</th><th></th></tr></thead><tbody>';
    for(const m of months){
     const d=m.documents||{},approvedMonth=approved(m);
     html+='<tr><td>'+monthName(m)+'</td><td>'+evidenceLabel(d.report)+'</td><td>'+evidenceLabel(d.darf)+'</td>'+
      '<td>'+evidenceLabel(d.fgts)+'</td><td>'+evidenceLabel(d.dctf)+'</td><td class="fs12-status '+(approvedMonth?'ok':'')+'">'+(approvedMonth?'✓ Conferido':'Pendente')+'</td>'+
      '<td><button class="btn btn-line btn-small" type="button" data-fs="month" data-val="'+esc(m.key)+'">'+(m.key===monthKey?'Selecionado':'Conferir')+'</button></td></tr>';
    }
    html+='</tbody></table></div>';
   }
   html+='</section>';
  }
  if(selected){
   const entry=selected.entry||{},docs=selected.documents||{};
   const docBlock=(key,label)=>{
    const items=docs[key]||[];
    return '<div class="fs12-doc-list"><b>'+esc(label)+' · '+items.length+'</b>'+
     (items.length?items.map(d=>'<div class="fs12-doc-item">'+esc(d.name)+
       '<div class="fs12-doc-actions"><button class="btn btn-line btn-small" type="button" data-fs="read" data-val="'+esc(d.id)+'">Ler PDF</button>'+
       '<button class="btn btn-line btn-small" type="button" data-fs="open" data-val="'+esc(d.id)+'">Abrir</button></div></div>').join(''):'<small>Nenhum arquivo classificado automaticamente.</small>')+
     '</div>';
   };
   html+='<section class="fs12-section" id="fs12-review"><h2 style="font-size:17px">Conferência de '+monthName(selected)+'</h2>'+
    '<p class="fs12-note">Confirme os valores pelo regime aplicável, confira remunerações e encargos efetivamente recolhidos. Retenções e PER/DCOMP exigem conciliação específica. O 13º pode exigir análise complementar, sem somar duas vezes.</p>'+
    '<div class="fs12-docs">'+docBlock("report","Fechamento da folha")+docBlock("darf","DARF INSS")+docBlock("fgts","Guia FGTS")+docBlock("dctf","DCTFWeb / Compensações")+'</div>'+
    ((docs.additional13||[]).length?'<details><summary>Arquivos adicionais da competência 13º (apenas conferência)</summary><p class="fs12-note">'+(docs.additional13||[]).map(d=>esc(d.name)).join(" · ")+'</p></details>':"")+
    (readError?'<div class="fs12-alert">'+esc(readError)+'</div>':"")+
    (readLines.length?'<div><strong>Trechos extraídos do PDF (não são valores aprovados)</strong><pre class="fs12-extract">'+esc(readLines.join("\n"))+'</pre></div>':"")+
    '<form id="fs12-form"><div class="fs12-fields">'+
    field("Remunerações pagas","remunerations",entry.remunerations_cents,entry.remunerations_checked)+
    field("CPP elegível e conferida","cpp",entry.cpp_cents,entry.cpp_checked)+
    field("FGTS efetivamente recolhido","fgts",entry.fgts_cents,entry.fgts_checked)+
    '</div><label style="display:block;margin-top:12px;font-size:12px;font-weight:700">Fonte da conferência / justificativa<textarea id="fs12-note" rows="3" maxlength="1500" placeholder="Informe pagamento, DCTFWeb, DAS, retenção, compensação, sem movimento ou pendências.">'+esc(entry.note||"")+'</textarea></label>'+
    '<div class="fs12-actions"><button class="btn btn-dark" type="submit" '+(busy?'disabled':'')+'>Salvar conferência do mês</button><span class="fs12-note">Os valores não confirmados não são somados como FS12 aprovada.</span></div></form></section>';
  }
  if(overview&&list.length){
   html+='<section class="fs12-section"><h2 style="font-size:17px">Carteira — panorama</h2><div class="fs12-scroll"><table><thead><tr><th>Empresa</th><th>CNPJ</th><th>Meses conferidos</th><th>FS12 aprovada</th><th></th></tr></thead><tbody>';
   for(const c of list){
    html+='<tr><td>'+esc(c.legalName)+'</td><td>'+esc(c.cnpj||"")+'</td><td>'+Number(c.verifiedMonths||0)+'/12</td><td>'+
     formatCents(c.totalCents)+'</td><td><button class="btn btn-line btn-small" data-fs="company" data-val="'+esc(c.id)+'" type="button">Abrir</button></td></tr>';
   }
   html+='</tbody></table></div></section>';
  }
  html+='<p class="fs12-note">Referência: Manual PGDAS-D, item 8.2. A extração do texto dos PDFs exige permissão válida do Google Drive e depende do leiaute de cada arquivo. Esta tela não envia informações tributárias ao governo.</p></div>';
  return html;
 }
 function field(label,name,value,flag){
  return '<div><label>'+esc(label)+' (R$)<input type="text" inputmode="decimal" id="fs12-'+name+'" placeholder="0,00" value="'+esc(editCents(value))+'"></label>'+
   '<label class="fs12-check"><input type="checkbox" id="fs12-'+name+'-checked" '+(flag?'checked':'')+'> Valor conferido</label></div>';
 }
 async function withBusy(fn){
  busy=true;error="";refresh();
  try{await fn()}catch(e){error=e?.message||"Operação não concluída.";toast(error);}
  finally{busy=false;refresh();}
 }
 function attach(root){
  root.querySelector("#fs12-pa")?.addEventListener("change",e=>{pa=e.target.value;companyId="";monthKey="";void loadOverview();});
  root.querySelector("#fs12-office")?.addEventListener("change",e=>{officeId=e.target.value;companyId="";monthKey="";void loadOverview();});
  root.querySelector("#fs12-company")?.addEventListener("change",e=>{companyId=e.target.value;monthKey="";void withBusy(()=>loadCompany());});
  root.querySelector("#fs12-form")?.addEventListener("submit",e=>{
   e.preventDefault();
   if(!selectedMonth())return;
   let payload;
   try{
    payload={pa,companyId,year:selectedMonth().year,month:selectedMonth().month,
     remunerationsCents:parseCents(root.querySelector("#fs12-remunerations")?.value),
     cppCents:parseCents(root.querySelector("#fs12-cpp")?.value),
     fgtsCents:parseCents(root.querySelector("#fs12-fgts")?.value),
     remunerationsChecked:!!root.querySelector("#fs12-remunerations-checked")?.checked,
     cppChecked:!!root.querySelector("#fs12-cpp-checked")?.checked,
     fgtsChecked:!!root.querySelector("#fs12-fgts-checked")?.checked,
     note:root.querySelector("#fs12-note")?.value||""};
   }catch(e){error=e?.message||"Confira os valores informados.";refresh();return;}
   void withBusy(async()=>{
    await invoke("gav-fs12","save",payload);
    await loadOverview();
    toast("Conferência salva para "+monthName(payload)+".");
   });
  });
  root.querySelectorAll("[data-fs]").forEach(button=>button.addEventListener("click",e=>{
   const action=e.currentTarget.dataset.fs,value=e.currentTarget.dataset.val;
   if(action==="reload")return void loadOverview();
   if(action==="csv")return exportCsv();
   if(action==="month"){monthKey=value;readLines=[];readError="";refresh();return;}
   if(action==="company"){companyId=value;monthKey="";return void withBusy(()=>loadCompany());}
   if(action==="read"||action==="open")return void readOrOpen(value,action);
  }));
 }
 async function pdfLibrary(){
  if(window.pdfjsLib)return window.pdfjsLib;
  if(!pdfjsPromise)pdfjsPromise=new Promise((resolve,reject)=>{
   const script=document.createElement("script");script.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
   script.crossOrigin="anonymous";script.onload=()=>window.pdfjsLib?resolve(window.pdfjsLib):reject(Error("Biblioteca PDF indisponível."));
   script.onerror=()=>reject(Error("Não foi possível carregar o leitor de PDF."));document.head.appendChild(script);
  }).catch(e=>{pdfjsPromise=null;throw e;});
  const pdfjs=await pdfjsPromise;
  pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  return pdfjs;
 }
 function excerpt(text){
  const lines=text.split(/\n/).map(s=>s.replace(/\s+/g," ").trim()).filter(Boolean);
  const rex=/\b(TOTAL|SALARIO|FOLHA|REMUNER|PRO.LABORE|FGTS|INSS|PATRONAL|VALOR|RECOLH|PRINCIPAL|CPP|CODIGO|DCTF|DAS|COMPENS|CREDITO|PERIODO|PAGAMENTO|BASE)\b/i;
  return lines.filter(line=>rex.test(line)).slice(0,45).map(line=>line.slice(0,190));
 }
 async function readOrOpen(documentId,action){
  if(busy||reading)return;
  // Abra a guia no gesto do usuário; abrir depois do download pode ser bloqueado.
  const tab=action==="open"?window.open("about:blank","_blank"):null;
  if(tab)tab.opener=null;
  reading=documentId;readError="";readLines=[];refresh();
  try{
   const blob=await invoke("gav-drive-pdf","read",{companyId,documentId,mode:"inline"});
   if(action==="open"){
    const url=URL.createObjectURL(blob);
    if(tab)tab.location.href=url;
    else toast("Permita a abertura do PDF no navegador.");
    setTimeout(()=>URL.revokeObjectURL(url),120000);
   }else{
    const pdfjs=await pdfLibrary();
    const pdf=await pdfjs.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;
    // Relatórios extensos costumam trazer o resumo consolidado nas páginas finais.
    // Leia também as páginas iniciais, sem carregar a folha individual inteira.
    const pageNumbers=pdf.numPages<=6?Array.from({length:pdf.numPages},(_,i)=>i+1):
     [...new Set([pdf.numPages-1,pdf.numPages,1,2,3].filter(n=>n>=1&&n<=pdf.numPages))];
    const chunks=[];
    for(const i of pageNumbers){
     const page=await pdf.getPage(i),text=await page.getTextContent();
     const groups=new Map();
     for(const item of text.items){
      const y=Math.round(item.transform?.[5]||0),group=groups.get(y)||[];
      group.push(String(item.str||""));groups.set(y,group);
     }
     chunks.push(...[...groups.entries()].sort((a,b)=>b[0]-a[0]).map(([,words])=>words.join(" ")));
    }
    readLines=excerpt(chunks.join("\n"));
    if(!readLines.length)readError="Não foram encontrados trechos reconhecíveis. Pode ser um PDF digitalizado ou de outro leiaute; confira o original.";
    await pdf.destroy();
   }
  }catch(e){if(tab)tab.close();readError=e?.message||"Não foi possível ler o documento. Confira a autorização do Google Drive.";}
  finally{reading="";refresh();}
 }
 function exportCsv(){
  const data=overview?.companies||[];
  const quote=x=>'"'+String(x??"").replace(/"/g,'""')+'"';
  const rows=[["Empresa","CNPJ","Meses conferidos","Status","FS12 (R$)"],...data.map(c=>[
   c.legalName,c.cnpj,c.verifiedMonths+"/12",c.totalCents===null?"PENDENTE":"CONFERIDO",
   c.totalCents===null?"":(c.totalCents/100).toFixed(2).replace(".",",")
  ])];
  const csv="\uFEFF"+rows.map(row=>row.map(quote).join(";")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="GAV_FS12_"+pa+".csv";document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),15000);
 }
 return {page,attach,load};
}

/* GAV Compartilhar v0.13.33 — 13º 1ª parcela em azul; sem movimento em verde. */
export function buildProcessingPage({data,officeLabel,officePicker,processingYear,processingMonth,filter,M,esc,fmt,title}){
 const info=data||{loaded:false,companies:[],total:0,concluded:0,pending:0,withoutMovement:0};
 const entries=info.companies||[];
 const payroll=entries.filter(c=>c.serviceKey==="FOLHA");
 const parcels=entries.filter(c=>c.serviceKey==="PARCELAMENTOS");
 const active=payroll.filter(c=>c.status!=="SEM_MOVIMENTO");
 const prepared=active.filter(c=>c.evidence?.payrollReceipt&&c.evidence?.payrollReport).length;
 const missingReceipt=active.filter(c=>!c.evidence?.payrollReceipt).length;
 const missingReport=active.filter(c=>!c.evidence?.payrollReport).length;
 const obligationsPending=active.filter(c=>c.status==="PENDENTE").length;
 const filters=[
  {id:"all",name:"Todas as folhas",count:payroll.length},
  {id:"ready",name:"Recibos / Relatório Folha",count:prepared},
  {id:"receipt",name:"Falta recibo",count:missingReceipt},
  {id:"report",name:"Falta relatório",count:missingReport},
  {id:"pending",name:"Obrigações pendentes",count:obligationsPending}
 ];
 const selected=filters.some(f=>f.id===filter)?filter:"all";
 const visible=payroll.filter(c=>{
  if(selected==="all")return true;
  if(c.status==="SEM_MOVIMENTO")return false;
  if(selected==="ready")return !!(c.evidence?.payrollReceipt&&c.evidence?.payrollReport);
  if(selected==="receipt")return !c.evidence?.payrollReceipt;
  if(selected==="report")return !c.evidence?.payrollReport;
  return c.status==="PENDENTE";
 });
 // O mesmo componente visual para todos os indicadores desta tela.
 const indicator=(state,message,detail="",hint="")=>
  '<div class="gav-process-indicator is-'+state+'"'+(hint?' title="'+esc(hint)+'"':"")+'>'+
   '<strong class="gav-process-indicator-state">'+esc(message)+'</strong>'+
   '<small class="gav-process-indicator-detail">'+esc(detail)+'</small></div>';
 const mark=(doc,caption="")=>doc?
  indicator("found","✓ Encontrado",caption?caption+": "+doc.name:doc.name,doc.name):
  indicator("pending","— Pendente","Não localizado");
 const companyCell=c=>{
  const digits=String(c.cnpj||"").replace(/[^0-9]/g,"");
  const cnpj=digits.length===14?
   '<div class="gav-process-cnpj">CNPJ '+esc(fmt(digits))+
   ' <button class="gav-copy-cnpj" type="button" data-do="copy-process-cnpj" data-val="'+esc(digits)+'" title="Copiar CNPJ">Copiar</button></div>':
   '<div class="gav-process-cnpj">CNPJ não cadastrado</div>';
  return '<div class="gav-process-company"><strong>'+esc((c.code?c.code+" · ":"")+c.legalName)+'</strong>'+
   cnpj+'<small>'+esc(c.serviceLabel||"Folha")+' · '+esc(c.reason)+'</small></div>';
 };
 const statusCell=c=>{
  const done=c.status==="CONCLUIDA",inactive=c.status==="SEM_MOVIMENTO";
  const name=inactive?"Sem movimento":done?"Concluída":"Pendente";
  const action=c.serviceKey==="PARCELAMENTOS"?"":inactive?
   (c.inactivityActive?'<button type="button" class="gav-process-toggle" data-do="processing-resume" data-val="'+esc(c.id)+'">Reativar</button>':""):
   !done?'<button type="button" class="gav-process-toggle" data-do="processing-inactive" data-val="'+esc(c.id)+'">Sem movimento</button>':"";
  const state=inactive?"found":done?"found":"pending";
  const description=inactive?"Competência sem movimento":done?"Documentação localizada":"Falta concluir obrigações";
  return '<div class="gav-process-result">'+indicator(state,(inactive?'✓ ':done?'✓ ':'• ')+name,description)+
   action+'</div>';
 };
 const isFirst13Receipt=doc=>{
  if(processingMonth!==13||!doc?.name)return false;
  const name=String(doc.name).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
  return /(?:^|\s)(?:1\s*(?:A|O|ª|º)?|PRIMEIR[AO])\s*PARC(?:ELA)?(?:\s|$)/.test(name);
 };
 const payrollCell=c=>{
  // Sem movimento é uma situação administrativa resolvida, não documento encontrado.
  if(c.status==="SEM_MOVIMENTO")return indicator("found","✓ Sem movimento","Competência sem movimento");
  const ev=c.evidence||{},receipt=ev.payrollReceipt,report=ev.payrollReport;
  const detailHint=[
   "Recibos: "+(receipt?.name||"Não localizado"),
   "Relatório Folha: "+(report?.name||"Não localizado")
  ].join(" | ");
  if(receipt&&report)return indicator("found","✓ Encontrados","Recibos + Relatório Folha",detailHint);
  if(receipt&&isFirst13Receipt(receipt))
   return indicator("advance","◐ Incompleto","✓ Recibo da 1ª parcela salvo",detailHint);
  if(receipt)return indicator("pending","◐ Incompleto","Falta relatório",detailHint);
  if(report)return indicator("pending","◐ Incompleto","Faltam recibos",detailHint);
  return indicator("pending","— Pendente","Faltam recibos e relatório",detailHint);
 };
 const obligationCell=(c,kind)=>{
  const isInss=kind==="INSS",doc=c.evidence?.[isInss?"darf":"fgts"];
  const flagged=!!c.obligationExceptions?.[kind]?.active;
  const inactive=c.status==="SEM_MOVIMENTO";
  // Guia encontrada: permanece como documento, sem oferecer marcação desnecessária.
  // Se já existia uma justificativa, o mesmo retângulo permite desfazê-la.
  if(inactive)return indicator("found","✓ Sem movimento","Competência sem movimento");
  if(doc&&!flagged)return mark(doc);
  const label=isInss?"INSS zerado":"FGTS sem guia";
  const action=flagged?"Desfazer "+label:"Marcar "+label;
  const state=doc?"found":flagged?"justified":"pending";
  const heading=doc?"✓ Encontrado":flagged?"✓ "+label:"— Pendente";
  const detail=doc?(flagged?"Guia encontrada · desfazer justificativa":doc.name):
    flagged?"Justificado pela GAV · clique para desfazer":
    "Clique para "+(isInss?"registrar INSS zerado":"registrar ausência de guia");
  return '<button type="button" class="gav-process-indicator gav-process-obligation-tile is-'+state+'"'+
    ' data-do="processing-obligation" data-val="'+esc(c.id)+'"'+
    ' data-kind="'+kind+'" data-enable="'+(!flagged)+'"'+
    ' aria-pressed="'+flagged+'" aria-label="'+esc(action+' — '+c.legalName)+'"'+
    ' title="'+esc(action+' · competência selecionada')+'">'+
    '<strong class="gav-process-indicator-state">'+esc(heading)+'</strong>'+
    '<small class="gav-process-indicator-detail">'+esc(detail)+'</small></button>';
 };
 const receiptGps=c=>{
  if(c.status==="SEM_MOVIMENTO")return indicator("found","✓ Sem movimento","Competência sem movimento");
  const ev=c.evidence||{};
  if(!ev.dctf&&!ev.gps)return mark(null);
  if(ev.dctf&&ev.gps)return indicator("found","✓ Encontrados","DCTFWeb + GPS",
    "DCTFWeb: "+ev.dctf.name+" | GPS: "+ev.gps.name);
  return mark(ev.dctf||ev.gps,ev.dctf?"DCTFWeb":"GPS");
 };
 const open=c=>'<div><button type="button" class="btn btn-line btn-small" data-do="pick" data-val="'+esc(c.id)+'">Abrir</button></div>';
 // Marcação permanente por empresa, sem modificar situação das obrigações.
 const gavSystemCell=c=>'<div class="gav-process-gav-cell"><label class="gav-process-gav-mark'+
  (c.payrollSystemGav?' is-checked':'')+'" title="Empresa com folha no Sistema GAV Folha RH. Válido para todas as competências.">'+
  '<input type="checkbox" data-gav-payroll-id="'+esc(c.id)+'" '+
  (c.payrollSystemGav?'checked ':'')+
  'aria-label="Sistema GAV Folha RH — '+esc(c.legalName)+'">'+
  '<span>Sistema GAV</span></label></div>';
 const folharow=c=>{
  const ev=c.evidence||{};
  return '<div class="gav-process-row gav-process-payroll-row'+(c.status==="SEM_MOVIMENTO"?" is-without-movement":"")+'">'+companyCell(c)+gavSystemCell(c)+
   '<div>'+payrollCell(c)+'</div><div>'+obligationCell(c,"INSS")+'</div><div>'+obligationCell(c,"FGTS")+'</div>'+
   '<div>'+receiptGps(c)+'</div>'+statusCell(c)+open(c)+'</div>';
 };
 const parcelrow=c=>'<div class="gav-process-row gav-process-installment-row">'+companyCell(c)+
  '<div>'+mark(c.evidence?.parcelamento)+'</div>'+statusCell(c)+open(c)+'</div>';
 const years=Array.from({length:8},(_,i)=>new Date().getFullYear()+1-i);
 let html='<div class="gav-processing-workspace"><div class="gav-processing-return">'+
  '<button type="button" class="btn btn-line" data-do="processing-back">← Voltar ao painel</button>'+
  '<span>Conferência administrativa · '+esc(officeLabel())+'</span></div>';
 html+=title("Processamento — "+officeLabel(),"Folha de Pagamento e Parcelamentos, com controle independente de recibos e obrigações.");
 html+='<div class="gav-process-head">'+officePicker()+
  '<div class="gav-process-filters"><label>Ano<select class="input" id="processingYearSelect">'+
  years.map(y=>'<option value="'+y+'" '+(processingYear===y?'selected':'')+'>'+y+'</option>').join("")+
  '</select></label><label>Competência<select class="input" id="processingMonthSelect">'+
  M.map((name,i)=>'<option value="'+(i+1)+'" '+(processingMonth===i+1?'selected':'')+'>'+esc(name)+'</option>').join("")+
  '</select></label><button type="button" class="btn btn-dark btn-small" data-do="processing-refresh">Atualizar conferência</button></div></div>';
 html+='<div class="gav-process-cards gav-process-metrics">'+
  '<div class="card gav-process-card"><span class="subtle">Serviços acompanhados</span><strong>'+Number(info.total||0)+'</strong></div>'+
  '<div class="card gav-process-card is-ready"><span class="subtle">Recibos / Relatório Folha</span><strong>'+prepared+
  '<small> de '+active.length+' folhas</small></strong></div>'+
  '<div class="card gav-process-card"><span class="subtle">Obrigações concluídas</span><strong>'+Number(info.concluded||0)+'</strong></div>'+
  '<div class="card gav-process-card"><span class="subtle">Obrigações pendentes</span><strong>'+Number(info.pending||0)+'</strong></div>'+
  '<div class="card gav-process-card"><span class="subtle">Sem movimento</span><strong>'+Number(info.withoutMovement||0)+'</strong></div></div>';
 if(!info.loaded)return html+'<div class="card card-pad">Conferindo documentos indexados de '+esc(M[processingMonth-1])+'/'+processingYear+'…</div></div>';
 html+='<section class="gav-process-section"><div class="gav-process-section-head"><div>'+
  '<span class="gav-process-kicker">CONTROLE DA FOLHA</span><h2>Folha de Pagamento</h2>'+
  '<p>Recibos e relatório podem estar encontrados mesmo com obrigações ainda pendentes.</p>'+
  '</div><span class="gav-process-section-count">'+payroll.length+' empresas</span></div>';
 html+='<div class="gav-process-quickfilters" role="group" aria-label="Filtrar folhas de pagamento">'+
  filters.map(f=>'<button type="button" data-do="processing-filter" data-val="'+f.id+'" class="gav-process-filter'+
   (selected===f.id?' is-active':'')+'" aria-pressed="'+(selected===f.id)+'">'+
   esc(f.name)+' <strong>'+f.count+'</strong></button>').join("")+'</div>';
 html+='<div class="card gav-process-table gav-process-table-scroll"><div class="gav-process-row gav-process-header gav-process-payroll-row">'+
  '<span>Empresa</span><span>Sistema<small>GAV Folha RH</small></span><span>Recibos / Relatório Folha<small>'+(processingMonth===13?"1ª parcela destacada":"Ambos necessários")+'</small></span>'+
  '<span>DARF de INSS</span><span>FGTS mensal</span><span>Recibo DCTFWeb<small>ou GPS</small></span>'+
  '<span>Situação das obrigações</span><span>Abrir</span></div>'+
  (visible.length?visible.map(folharow).join(""):'<div class="gav-process-empty">Nenhuma folha nesta seleção. Escolha outro filtro ou competência.</div>')+'</div></section>';
 html+='<section class="gav-process-section gav-process-parcel-section"><div class="gav-process-section-head"><div>'+
  '<span class="gav-process-kicker">CONTROLE SEPARADO</span><h2>Parcelamentos</h2>'+
  '<p>Conferência do DARF do período, sem misturar com a Folha de Pagamento.</p>'+
  '</div><span class="gav-process-section-count">'+parcels.length+' empresas</span></div>';
 html+='<div class="card gav-process-table gav-process-table-scroll"><div class="gav-process-row gav-process-header gav-process-installment-row">'+
  '<span>Empresa</span><span>DARF de parcelamento</span><span>Situação</span><span>Abrir</span></div>'+
  (parcels.length?parcels.map(parcelrow).join(""):'<div class="gav-process-empty">Nenhum parcelamento configurado neste escritório.</div>')+'</div></section>';
 html+='<p class="gav-process-note"><strong>Sistema GAV:</strong> marcador permanente por empresa, válido para todas as competências e sem alterar obrigações ou documentos.</p>';
 html+='<p class="gav-process-note"><strong>Conferência documental:</strong> Verde em recibos/relatório indica arquivos localizados na competência, não envio ao eSocial nem pagamento. O fechamento mantém os critérios existentes: DARF de INSS + FGTS mensal, ou recibo DCTFWeb, ou GPS; quando autorizadas pela GAV, as justificativas de INSS zerado ou FGTS sem guia substituem exclusivamente a guia correspondente na competência. Parcelamentos dependem do DARF mensal; FGTS rescisório, relatório FGTS e declaração DCTFWeb sem recibo não concluem a folha. Justificativas são controles internos, não comprovam pagamento nem envio; sem movimento é controle distinto. Dados baseados nos documentos já indexados no Drive.</p>';
 return html+'</div>';
}

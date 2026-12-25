/* GAV Compartilhar v0.13.30 — consulta de experiência por empresa. */
function createExperience({invoke,esc,refresh,notify,context}){
 let data=null,loadedFor="",loading=false,error="",filter="current",search="";
 const calc=(iso,days)=>{
  const m=String(iso||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m)return null;
  return new Date(Date.UTC(+m[1],+m[2]-1,+m[3])+(days-1)*86400000);
 };
 const fmt=d=>d?String(d.getUTCDate()).padStart(2,"0")+"/"+String(d.getUTCMonth()+1).padStart(2,"0")+"/"+d.getUTCFullYear():"—";
 const now=()=>{
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const n=key=>Number(parts.find(x=>x.type===key).value);
  return Date.UTC(n("year"),n("month")-1,n("day"));
 };
 const difference=(date,today)=>date?Math.round((date.getTime()-today)/86400000):null;
 const company=()=>context().selected;
 async function load(){
  const id=company();if(!id)return;
  loading=true;error="";refresh();
  try{
   const result=await invoke("gav-experience","list",{companyId:id});
   if(id===company()){data=result;loadedFor=id;}
  }catch(e){if(id===company())error=e?.message||"Consulta indisponível."}
  finally{loading=false;refresh()}
 }
 function records(){
  if(loadedFor!==company())return [];
  const today=now();
  return (data?.employees||[]).map(w=>{
   const first=calc(w.admission_date,w.first_days||45);
   const final=calc(w.admission_date,(w.first_days||45)+(w.second_days??45));
   const firstDays=difference(first,today),finalDays=difference(final,today);
   const dismissed=!!w.termination_date;
   const ended=dismissed||finalDays===null||finalDays<0||w.contract_status==="NAO_APLICAVEL";
   const due=firstDays!==null&&firstDays>=0?firstDays:finalDays;
   return {...w,first,final,firstDays,finalDays,dismissed,ended,due};
  });
 }
 function page(){
  const id=company();
  const head='<button type="button" class="btn btn-line btn-small gav-exp-back" data-do="back">← Voltar aos meus documentos</button>'+
   '<div class="gav-exp-head"><div><h1>Experiência dos empregados</h1><p>Consulte facilmente os vencimentos de 45 e 90 dias.</p></div>'+
   '<button type="button" class="btn btn-line btn-small" data-exp-action="reload" '+(loading?'disabled':'')+'>Atualizar consulta</button></div>';
  if(!id)return head+'<div class="card card-pad">Escolha uma empresa para consultar.</div>';
  if(loadedFor!==id)return head+'<div class="card card-pad">'+(loading?'Carregando empregados…':'Selecione Atualizar consulta para carregar os empregados.')+'</div>';
  const all=records(),active=all.filter(w=>!w.ended);
  const soon=active.filter(w=>w.due>=0&&w.due<=7).length;
  const month=active.filter(w=>w.due>=0&&w.due<=30).length;
  const totals='<div class="gav-exp-stats"><div class="gav-exp-stat"><strong>'+active.length+'</strong><small>Em acompanhamento</small></div>'+
   '<div class="gav-exp-stat"><strong>'+soon+'</strong><small>Vencem em 7 dias</small></div>'+
   '<div class="gav-exp-stat"><strong>'+month+'</strong><small>Vencem em 30 dias</small></div></div>';
  const filters=[["current","Em andamento"],["soon","Próximos 30 dias"],["all","Todos"],["history","Histórico"]];
  const tools='<div class="gav-exp-tools"><div class="gav-exp-filters">'+filters.map(pair=>
   '<button type="button" data-exp-action="filter" data-val="'+pair[0]+'" class="'+(filter===pair[0]?'is-active':'')+'">'+pair[1]+'</button>').join('')+
   '</div><label class="gav-exp-search"><span>Pesquisar empregado</span><input class="input" type="search" id="gavExpSearch" value="'+esc(search)+'" placeholder="Nome ou código"></label></div>';
  let list=all;
  const needle=search.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  if(needle)list=list.filter(w=>(w.employee_name+' '+w.employee_code).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(needle));
  if(filter==='current')list=list.filter(w=>!w.ended);
  if(filter==='soon')list=list.filter(w=>!w.ended&&w.due>=0&&w.due<=30);
  if(filter==='history')list=list.filter(w=>w.ended);
  list.sort((a,b)=>Number(a.ended)-Number(b.ended)||((a.due??9999)-(b.due??9999))||a.employee_name.localeCompare(b.employee_name,'pt-BR'));
  const daysLabel=n=>n===null?'—':n<0?'Prazo transcorrido':n===0?'Vence hoje':n===1?'Vence amanhã':'Faltam '+n+' dias';
  const cards=list.map(w=>{
   let cls='normal',status='Em acompanhamento';
   if(w.dismissed){cls='archive';status='Rescisão registrada'}
   else if(w.contract_status==='NAO_APLICAVEL'){cls='archive';status='Não aplicável'}
   else if(w.ended){cls='archive';status='Prazo de experiência encerrado'}
   else if(w.due<=7){cls='urgent';status='Prazo próximo'}
   else if(w.due<=30){cls='attention';status='Acompanhar'}
   const cell=(label,value,sub)=>'<div class="gav-exp-date"><small>'+label+'</small><strong>'+esc(value)+'</strong>'+(sub?'<span>'+esc(sub)+'</span>':'')+'</div>';
   return '<article class="gav-exp-person"><div class="gav-exp-person-top"><div><strong>'+esc(w.employee_name)+'</strong>'+
    '<small>'+esc(w.job_title||'Empregado')+' · Código '+esc(w.employee_code)+'</small></div>'+
    '<span class="gav-exp-badge '+cls+'">'+esc(status)+'</span></div><div class="gav-exp-dates">'+
    cell('Admissão',fmt(calc(w.admission_date,1)),'')+
    cell('1º prazo · 45 dias',fmt(w.first),daysLabel(w.firstDays))+
    cell('2º prazo · 90 dias',fmt(w.final),daysLabel(w.finalDays))+'</div>'+
    (w.dismissed?'<small class="gav-exp-dismissed">Rescisão registrada na folha: '+esc(fmt(calc(w.termination_date,1)))+'</small>':'')+'</article>';
  }).join('');
  const empty=search?'Nenhum empregado corresponde à pesquisa.':
   filter==='current'?'Sem vencimentos em andamento nos relatórios disponíveis. Use Todos ou Histórico para consultar empregados.':
   filter==='soon'?'Nenhum vencimento previsto nos próximos 30 dias.':'Nenhum empregado nesta lista.';
  return head+totals+tools+(error?'<div class="gav-exp-error">'+esc(error)+'</div>':'')+
   '<div class="gav-exp-list">'+(cards||'<div class="gav-exp-empty">'+esc(empty)+'</div>')+'</div>';
 }
 function attach(root){
  root.querySelectorAll('[data-exp-action]').forEach(btn=>btn.addEventListener('click',()=>{
   if(btn.dataset.expAction==='reload')return void load();
   if(btn.dataset.expAction==='filter'){filter=btn.dataset.val;refresh()}
  }));
  root.querySelector('#gavExpSearch')?.addEventListener('input',event=>{
   search=event.target.value;
   const original=root.querySelector('.gav-exp-list');if(!original)return;
   const detached=document.createElement('div');detached.innerHTML=page();
   const next=detached.querySelector('.gav-exp-list');if(next)original.replaceWith(next);
  });
 }
 return {load,page,attach};
}

import {createClient} from "https://esm.sh/@supabase/supabase-js@2.76.1";
import {pushCard,pushInit,pushToggle,pushLogout} from "./portal-push.js?v=0.13.17";
import {buildProcessingPage} from "./portal-processing.js?v=0.13.39";
import {createFs12} from "./fs12.js?v=0.13.77";
import {createOfficeAccess} from "./portal-office-access.js?v=0.13.77";
/* Experiência agora integrada ao próprio portal: carregamento independente. */
const ROOT="https://kiunegfjbfhvvlkxqvos.supabase.co";
const PUB="sb_publishable_QpDD6nZEdRPtvOeJCSOZ9A_FMaA2Za7";
const sb=createClient(ROOT,PUB,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
const logo="assets/logo-gav-sem-fundo.svg",lion="assets/leao-gav-sem-fundo.svg";
const app=document.getElementById("app");

const GAV_PORTAL_VERSION="0.13.78";
let gavAvailableVersion="",gavVersionCheckRunning=false;
const comparePortalVersions=(left,right)=>{
 const a=left.split(".").map(Number),b=right.split(".").map(Number);
 for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]-b[i]}
 return 0;
};
function showPortalUpdate(){
 if(!gavAvailableVersion||document.getElementById("gav-update-bar"))return;
 const box=document.createElement("div");
 box.id="gav-update-bar";box.className="gav-update-bar";box.setAttribute("role","status");
 const details=document.createElement("div");details.className="gav-update-details";
 const heading=document.createElement("strong");heading.textContent="Atualização disponível";
 const description=document.createElement("small");description.textContent="GAV Docs v"+gavAvailableVersion+" · sem reinstalar";
 details.append(heading,description);
 const button=document.createElement("button");button.type="button";button.className="gav-update-button";button.textContent="Atualizar agora";
 button.addEventListener("click",()=>{
  const url=new URL(location.href);url.searchParams.set("gav-update",gavAvailableVersion);
  location.assign(url.toString());
 });
 box.append(details,button);document.body.appendChild(box);
}
async function checkPortalUpdate(){
 if(gavVersionCheckRunning||document.hidden)return;
 gavVersionCheckRunning=true;
 try{
  const url=new URL("./version.json",location.href);url.searchParams.set("check",String(Date.now()));
  const response=await fetch(url,{cache:"no-store",credentials:"omit"});
  if(!response.ok)return;
  const result=await response.json(),available=String(result?.version||"");
  if(/^\d+\.\d+\.\d+$/.test(available)&&comparePortalVersions(available,GAV_PORTAL_VERSION)>0){
   gavAvailableVersion=available;showPortalUpdate();
  }
 }catch(_error){/* Falha de rede nunca interrompe documentos e navegação. */}
 finally{gavVersionCheckRunning=false}
}

let gavInstallPrompt=window.__gavInstallPrompt||null;
const gavInstalled=()=>window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
window.addEventListener("beforeinstallprompt",event=>{
 event.preventDefault();gavInstallPrompt=event;window.__gavInstallPrompt=event;
});
window.addEventListener("appinstalled",()=>{gavInstallPrompt=null;window.__gavInstallPrompt=null;document.querySelector(".gav-install-modal")?.remove();});
/* Service worker registrado antes do import() no index.html. */
const portalLayoutStyle=document.createElement("style");
portalLayoutStyle.textContent="@media(min-width:721px){.shell.gav-portal-shell{display:block;padding-left:248px}.shell.gav-portal-shell>.side{position:fixed;inset:0 auto 0 0;width:248px;height:100dvh;max-height:100dvh;overflow-y:auto;overscroll-behavior:contain;z-index:65;box-sizing:border-box}.shell.gav-portal-shell>.app-main{width:100%;min-width:0}}@media(max-width:720px){.shell.gav-portal-shell{display:block;padding-left:0}.shell.gav-portal-shell>.side{display:none}}.gav-client-preview-banner{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:#fcf8ee;color:#5b4622;border:1px solid #dfc991;border-radius:10px;padding:13px 15px;margin:0 0 20px}.gav-client-preview-banner p{font-size:12px;margin:4px 0}.gav-client-preview-banner .btn{min-height:42px}";
portalLayoutStyle.textContent += ".gav-company-toolbar{display:flex;align-items:end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:16px 0}.gav-company-toolbar>.form-field{min-width:220px}.gav-company-form-grid{display:grid;grid-template-columns:140px minmax(180px,1fr);gap:12px}.gav-company-form-grid .gav-company-name{grid-column:1/-1}.gav-company-actions{display:flex;gap:8px;flex-wrap:wrap}.gav-company-warning{color:#955616;font-size:12px;padding:10px 0}@media(max-width:650px){.gav-company-form-grid{grid-template-columns:1fr}.gav-company-form-grid .gav-company-name{grid-column:auto}.gav-company-toolbar>.form-field{width:100%}}";
portalLayoutStyle.textContent += ".gav-process-head{display:flex;align-items:end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:16px 0}.gav-process-filters{display:flex;gap:9px;align-items:end;flex-wrap:wrap}.gav-process-filters label{display:grid;gap:5px;font-size:12px;color:#69717b;font-weight:700}.gav-process-filters select{min-width:118px}.gav-process-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:18px 0}.gav-process-card{padding:17px}.gav-process-card strong{display:block;font-size:25px}.gav-process-table{overflow-x:auto}.gav-process-row{display:grid;grid-template-columns:minmax(190px,2.3fr) minmax(110px,1fr) minmax(110px,1fr) minmax(185px,1.55fr) minmax(125px,1.1fr) minmax(110px,1.2fr) minmax(70px,.7fr);gap:12px;align-items:center;padding:13px 16px;border-bottom:1px solid #edf0f3;font-size:12px}.gav-process-row.gav-process-header{background:#f7f7f6;color:#666;font-size:11px;font-weight:800}.gav-process-row>div:first-child{min-width:0}.gav-process-row small{display:block;color:#7b838a;line-height:1.4;margin-top:4px}.gav-process-good{color:#137650;font-weight:800}.gav-process-pending{color:#a06921;font-weight:800}.gav-process-status{display:inline-flex;align-items:center;justify-content:center;gap:5px;font-weight:800;font-size:12px;line-height:1.25;padding:8px 10px;border:1px solid transparent;border-radius:8px;white-space:nowrap}.gav-process-status.is-complete{background:#e6f5eb;border-color:#95d5ac;color:#11653c;box-shadow:0 1px 2px rgba(17,101,60,.09)}.gav-process-status.is-pending{background:#fbf5e9;border-color:#ead5ab;color:#895b19}.gav-process-note{font-size:12px;color:#69717b;line-height:1.6;margin-top:16px}@media(max-width:860px){.gav-process-row{grid-template-columns:minmax(170px,2fr) minmax(100px,1fr) minmax(100px,1fr) minmax(170px,1.6fr) minmax(125px,1fr) minmax(100px,1fr) minmax(70px,.7fr);width:965px}.gav-process-cards{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:520px){.gav-process-cards{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.gav-process-card{padding:11px}.gav-process-card strong{font-size:20px}}";
portalLayoutStyle.textContent += ".gav-process-cards{grid-template-columns:repeat(4,minmax(0,1fr))}.gav-process-company strong{display:block;line-height:1.45}.gav-process-cnpj{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:5px 0 4px;color:#65717c;font-size:11px}.gav-copy-cnpj{border:1px solid #d8c7a5;background:#fffaf0;color:#88642a;border-radius:7px;padding:4px 8px;font-size:10px;font-weight:800;cursor:pointer}.gav-process-result{display:flex;flex-direction:column;align-items:flex-start;gap:7px}.gav-process-toggle{border:0;background:transparent;color:#7e622c;font-size:11px;font-weight:800;text-decoration:underline;padding:2px 0;cursor:pointer}.gav-process-status.is-without-movement{background:#eef1f5;border-color:#c4cbd4;color:#485463;white-space:normal}@media(max-width:860px){.gav-process-cards{grid-template-columns:repeat(4,minmax(0,1fr))}.gav-process-row{grid-template-columns:minmax(218px,2.3fr) minmax(100px,1fr) minmax(95px,1fr) minmax(170px,1.5fr) minmax(120px,1fr) minmax(118px,1fr) minmax(70px,.7fr);width:1100px}}@media(max-width:520px){.gav-process-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}";
document.head.appendChild(portalLayoutStyle);
const M=["JANEIRO","FEVEREIRO","MARÇO","ABRIL","MAIO","JUNHO","JULHO","AGOSTO","SETEMBRO","OUTUBRO","NOVEMBRO","DEZEMBRO","DÉCIMO TERCEIRO"];
const C=[["ADMISSOES","Admissões"],["RESCISOES","Rescisões"],["FERIAS","Férias"],["FOLHA","Folha de Pagamento"],["GUIAS_IMPOSTOS","Guias e Impostos"],["OUTROS","Outros Documentos"]];
let role="",companies=[],docs=[],links=[],candidates=[],selected="",view="offices",cat="",year=new Date().getFullYear(),month="ALL",session=null,googleToken="",hasDriveSecret=false,notice="",busy=false;
let previewAsClient=false,clientDocs=[],pilotTestCredential=null,previewFs12=null,previewFs12Company="";
let passwordChangeRequired=false,clientManaged=false,officeCanFs12=false,clientFs12CompanyIds=new Set(),accessPanelOpen=false,accessPanelCompany="",accessStatus=null,clientCredential=null,clientInvite=null;
const officeInvitationHash=location.hash.match(/^#convite-escritorio=([a-f0-9]{64})$/i);
let officeActivationToken=officeInvitationHash?.[1]?.toLowerCase()||"",officeActivationInfo=null;
try{
 if(officeActivationToken)sessionStorage.setItem("gav-office-activation-token",officeActivationToken);
 else if(!location.hash){const saved=sessionStorage.getItem("gav-office-activation-token")||"";officeActivationToken=/^[a-f0-9]{64}$/.test(saved)?saved:"";}
 if(officeInvitationHash)sessionStorage.removeItem("gav-activation-token");
}catch(_e){}
if(officeInvitationHash)history.replaceState(null,"",location.pathname+location.search);
const invitationHash=location.hash.match(/^#convite=([a-f0-9]{64})$/i);
if(invitationHash){officeActivationToken="";try{sessionStorage.removeItem("gav-office-activation-token")}catch(_e){}}
let activationToken=invitationHash?.[1]?.toLowerCase()||"",activationCompany=null;
try{
 if(activationToken)sessionStorage.setItem("gav-activation-token",activationToken);
 else{
  const saved=sessionStorage.getItem("gav-activation-token")||"";
  activationToken=/^[a-f0-9]{64}$/.test(saved)?saved:"";
 }
}catch(_e){}
if(invitationHash)history.replaceState(null,"",location.pathname+location.search);
let syncRuns=[],mappingReport=null,offices=[],officeId="";
let folderLookup={officeId:"",loaded:false,items:[],error:"",stale:false,checkedAt:null,lastSuccessAt:null};
let companyFolders={officeId:"",loaded:false,rootAvailable:false,items:[],notice:"",error:"",lastCheckedAt:null,stale:false,payrollCompanyIds:[]};
let companySaveError="";
let folderPollRunning=false,lastFolderPollAt=0;
let companyEditorOpen=false,companyEditId="",companyDraft={cnpj:"",legalName:"",code:"",folderId:"",allocationsEnabled:false};
let showInactiveCompanies=false;
// Preferência administrativa: a última competência escolhida no Processamento vale
// para todos os escritórios e permanece após sair/entrar ou atualizar o navegador.
const PROCESSING_COMPETENCE_KEY="gav-processing-last-competence";
function readProcessingCompetence(){
 try{
  const value=localStorage.getItem(PROCESSING_COMPETENCE_KEY)||"";
  if(!/^\d{4}-(?:0[1-9]|1[0-3])$/.test(value))return null;
  const [year,month]=value.split("-").map(Number),currentYear=new Date().getFullYear();
  if(year<currentYear-6||year>currentYear+1)return null;
  return {year,month};
 }catch(_e){return null}
}
const initialCompetence=new Date();initialCompetence.setDate(1);initialCompetence.setMonth(initialCompetence.getMonth()-1);
const previousProcessingCompetence=readProcessingCompetence();
let processingYear=previousProcessingCompetence?.year??initialCompetence.getFullYear(),
 processingMonth=previousProcessingCompetence?.month??(initialCompetence.getMonth()+1),processingViewFilter="all";
function saveProcessingCompetence(){
 try{localStorage.setItem(PROCESSING_COMPETENCE_KEY,processingYear+"-"+String(processingMonth).padStart(2,"0"))}catch(_e){}
}
let processingData={officeId:"",year:0,month:0,loaded:false,companies:[],total:0,concluded:0,pending:0};
try{officeId=sessionStorage.getItem("gav-selected-office")||""}catch(_e){}
const adminView=()=>role==="admin"&&!previewAsClient;
const officeView=()=>role==="office"&&!previewAsClient;
const canUseFs12=()=>previewAsClient?!!previewFs12&&previewFs12Company===selected:!passwordChangeRequired&&(adminView()||(officeView()&&officeCanFs12)||(role==="client"&&clientFs12CompanyIds.size>0));
const TTM_ALLOCATION_OFFICE_ID="fc028f62-0a92-4e99-a4c9-4253d9438ad2";
let allocationEnabledIds=new Set();
const canUseAllocations=()=>!previewAsClient&&!passwordChangeRequired&&(
 adminView()?currentOffice()?.code==="TTM"&&officeCompanies().some(c=>allocationEnabledIds.has(c.id)):
 role==="client"&&allocationEnabledIds.has(selected)&&companies.some(c=>c.id===selected&&c.office_id===TTM_ALLOCATION_OFFICE_ID&&c.is_active)
);
const canUseExperience=()=>!passwordChangeRequired&&
  (role==="admin"||role==="client")&&!!selected&&!!current()?.is_active;
 const displayDocs=()=>previewAsClient?clientDocs:docs;
let previewId="",previewLoading=false,downloadBusy="";
const navigationHistory=[];
const pdfCache=new Map();
const pdfInFlight=new Map();
let pdfGeneration=0;
let autoSyncRunning=false,autoSyncLastAttempt=0,autoSyncLastResult="";
const esc=v=>String(v??"").replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[s]));
const cn=v=>String(v||"").replace(/\D/g,"");
const showError=e=>{notice=e?.message||String(e);busy=false;render()};
const current=()=>companies.find(c=>c.id===selected);
const currentOffice=()=>offices.find(o=>o.id===officeId);
const officeCompanies=()=>["admin","office"].includes(role)?companies.filter(c=>c.office_id===officeId&&c.is_active):companies.filter(c=>c.is_active);
const officeName=o=>o?.code==="REL GAV"?"GAV":o?.display_name||"Selecione o escritório";
const officeLabel=()=>officeName(currentOffice());
const officeSort={TTM:0,"DS CONTÁBIL":1,"REL GAV":2,AVULSOS:3};
const supportsOfficeCatalog=()=>["DS CONTÁBIL","REL GAV"].includes(currentOffice()?.code||"");
async function loadCompanyFolders({forceRefresh=false}={}){
 const requested=officeId;
 const prior=companyFolders.officeId===requested?companyFolders:null;
 if(!prior?.loaded)companyFolders={officeId:requested,loaded:false,rootAvailable:false,
  items:[],notice:"",error:"",lastCheckedAt:null,stale:false,payrollCompanyIds:[]};
 try{
  const result=await invoke("gav-company-admin","folders",{officeId:requested,forceRefresh});
  if(requested===officeId)companyFolders={officeId:requested,loaded:true,
   rootAvailable:!!result.rootAvailable,items:result.folders||[],
   notice:result.notice||"",error:"",stale:!!result.stale,
   lastCheckedAt:result.lastCheckedAt||null,payrollCompanyIds:result.payrollCompanyIds||[]};
 }catch(e){
  if(requested===officeId)companyFolders={officeId:requested,loaded:true,
   rootAvailable:prior?.rootAvailable||false,
   items:prior?.items||[],notice:prior?.notice||"",
   error:e?.message||"Não foi possível consultar as pastas.",
   stale:true,lastCheckedAt:prior?.lastCheckedAt||null,payrollCompanyIds:prior?.payrollCompanyIds||[]};
 }
}
async function refreshCompanyFoldersInView(){
 if(folderPollRunning||!adminView()||view!=="companies"||companyEditorOpen||busy||document.hidden)return;
 folderPollRunning=true;
 try{
  await loadCompanyFolders();
  lastFolderPollAt=Date.now();
  if(adminView()&&view==="companies"&&!companyEditorOpen&&!busy)render();
 }finally{folderPollRunning=false}
}
async function loadOfficeFolders(){
 const requested=officeId;
 if(!supportsOfficeCatalog()){
  folderLookup={officeId:requested,loaded:true,items:[],error:"",stale:false,checkedAt:null,lastSuccessAt:null};
  return;
 }
 const prior=folderLookup.officeId===requested?folderLookup:null;
 const checkedAt=new Date().toISOString();
 try{
  const result=await invoke("gav-office-catalog","list",{officeId:requested});
  if(requested===officeId)folderLookup={
   officeId:requested,loaded:true,items:result.folders||[],
   error:result.stale?(result.warning||"A conexão do Google Drive precisa ser renovada."):"",
   stale:!!result.stale,checkedAt:result.checkedAt||checkedAt,
   lastSuccessAt:result.lastSuccessAt||prior?.lastSuccessAt||null
  };
 }catch(e){
  if(requested===officeId)folderLookup={
   officeId:requested,loaded:true,items:prior?.items||[],
   error:e?.message||"Falha ao consultar as pastas do Drive.",
   stale:true,checkedAt,lastSuccessAt:prior?.lastSuccessAt||null
  };
 }
}
const fmt=v=>v&&v.length===14?v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,"$1.$2.$3/$4-$5"):v;
async function invoke(fn,action,body={}){
 const currentSession=await sb.auth.getSession();session=currentSession.data.session;const token=session?.access_token;if(!token)throw Error("Faça login novamente.");
 const r=await fetch(ROOT+"/functions/v1/"+fn,{method:"POST",headers:{"Content-Type":"application/json",apikey:PUB,Authorization:"Bearer "+token},body:JSON.stringify({action,...body})});
 const ct=r.headers.get("Content-Type")||"";
 if(fn==="gav-drive-pdf"&&r.ok)return await r.blob();
 const j=ct.includes("json")?await r.json():{error:"Serviço indisponível."};
 if(!r.ok)throw Error(j.error||"Falha no servidor.");return j;
}
const api=(action,body={})=>invoke("gav-portal-api",action,body);
async function publicActivation(action,body={}){
 const r=await fetch(ROOT+"/functions/v1/gav-client-activate",{
  method:"POST",headers:{"Content-Type":"application/json",apikey:PUB},
  body:JSON.stringify({action,...body})});
 const j=await r.json().catch(()=>({error:"Serviço indisponível."}));
 if(!r.ok)throw Error(j.error||"Não foi possível ativar o acesso.");
 return j;
}
const run=async task=>{busy=true;notice="";render();try{await task()}catch(e){notice=e.message||"Não foi possível concluir."}busy=false;render()};
const experience=createExperience({invoke,esc,notify:toastMessage,refresh:render,
  context:()=>({selected})});
const fs12=createFs12({invoke,esc,refresh:render,toast:toastMessage,
  context:()=>({offices,officeId,admin:adminView(),client:role==="client"})});
const activeFs12=()=>previewAsClient?previewFs12:fs12;
function createClientPreviewFs12(companyId){
 return createFs12({esc,refresh:render,toast:toastMessage,
  context:()=>({offices:[],officeId:"",admin:false,client:true,preview:true}),
  invoke:(fn,action,body={})=>{
   if(!previewAsClient||selected!==companyId||previewFs12Company!==companyId||fn!=="gav-fs12"||!["overview","company"].includes(action)||
      (action==="company"&&body.companyId!==companyId))throw Error("Consulta fora do escopo da prévia.");
   return invoke(fn,action,{...body,previewCompanyId:companyId});
  }});
}
const officeAccess=createOfficeAccess({invoke,esc,refresh:render,toast:toastMessage,offices:()=>offices});
 const allocations=window.GavAllocations?.({invoke,esc,notify:toastMessage,refresh:render,
 context:()=>({allowed:canUseAllocations(),admin:adminView(),ttmOfficeId:TTM_ALLOCATION_OFFICE_ID,selected,
  companies:(adminView()?officeCompanies():companies).map(c=>({...c,allocations_enabled:allocationEnabledIds.has(c.id)}))})});
async function loadDocs(){
 const company=selected;
 docs=[];
 if(!company)return;
 const all=[];
 for(let page=0;page<=40;page++){
  const result=await api("documents",{companyId:company,page});
  if(company!==selected)throw Error("A empresa mudou durante o carregamento.");
  all.push(...(result.documents||[]));
  if(!result.hasMore){docs=all;return}
 }
 throw Error("A empresa possui mais documentos do que o limite atual de listagem.");
}
async function loadClientPreview(){
 const company=selected,all=[];
 for(let page=0;page<=40;page++){
  const result=await api("clientPreview",{companyId:company,page});
  if(company!==selected)throw Error("A empresa mudou durante a conferência.");
  all.push(...(result.documents||[]));
  if(!result.hasMore)return all;
 }
 throw Error("A visualização do cliente ultrapassou o limite atual.");
}
async function syncPilot({interactive=false}={}){
 if(role!=="admin"||autoSyncRunning)return;
 const pilot=companies.find(c=>c.cnpj==="60955798000157");
 if(!pilot||!links.some(l=>l.company_id===pilot.id&&l.auto_publish_new))return;
 const now=Date.now();
 if(!interactive&&now-autoSyncLastAttempt<15*60*1000)return;
 autoSyncLastAttempt=now;
 autoSyncRunning=true;
 try{
  const result=await invoke("gav-drive-index","index",{companyId:pilot.id});
  autoSyncLastResult="Última verificação: "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+" · "+result.newFiles+" novos";
  if(selected===pilot.id){await loadDocs()} // Atualiza o estado em segundo plano, sem tirar o usuário da tela em uso.
  if(result.newFiles&&interactive)toastMessage(result.newFiles+" novo(s) arquivo(s); "+result.autoPublished+" liberado(s) automaticamente.");
 }catch(e){
  autoSyncLastResult="Sincronização pendente: "+(e.message||"verifique a autorização do Drive");
  if(interactive)toastMessage(autoSyncLastResult);
 }finally{autoSyncRunning=false}
}

async function bootstrap(){
 const s=await sb.auth.getSession();session=s.data.session;
 if(!session){role="";render();return}
 if(session.provider_token)googleToken=session.provider_token;
 try{
  const me=await api("me");role=me.role;passwordChangeRequired=!!me.passwordChangeRequired;clientManaged=!!me.clientManaged;companies=me.companies||[];officeCanFs12=me.officeCanFs12===true;clientFs12CompanyIds=new Set(me.clientFs12CompanyIds||[]);offices=["admin","office"].includes(role)?(me.offices||[]).sort((a,b)=>(officeSort[a.code]??99)-(officeSort[b.code]??99)):[];links=me.linked||[];candidates=me.candidate||[];syncRuns=me.sync||[];hasDriveSecret=me.driveSecretsConfigured;
  allocationEnabledIds=new Set();
  if(!passwordChangeRequired){
   try{
    const access=await invoke("gav-allocations","enabledCompanies");
    allocationEnabledIds=new Set(access.companyIds||[]);
   }catch(e){console.warn("Alocações: consulta de empresas habilitadas indisponível");}
  }
  if(role==="admin"){
   if(!offices.some(o=>o.id===officeId)){
    officeId=offices.find(o=>o.code==="TTM")?.id||offices[0]?.id||"";
   }
   if(!companies.some(c=>c.id===selected&&c.office_id===officeId&&c.is_active)){
    selected=officeCompanies()[0]?.id||"";
   }
  }else if(role==="office"){
   officeId=String(me.officeScope||"");
   if(!offices.some(o=>o.id===officeId))throw Error("Escritório sem autorização válida.");
   if(!companies.some(c=>c.id===selected&&c.office_id===officeId&&c.is_active))
    selected=officeCompanies()[0]?.id||"";
  }else{
   officeId="";
   let rememberedCompany="";
   try{rememberedCompany=sessionStorage.getItem("gav-client-company")||""}catch(_e){}
   if(!selected||!companies.some(c=>c.id===selected&&c.is_active))
     selected=companies.find(c=>c.id===rememberedCompany)?.id||
       companies.find(c=>c.id===me.primaryCompanyId)?.id||companies[0]?.id||"";
  }
  let renewingDrive=false;
  try{
   const started=Number(sessionStorage.getItem("gav-drive-renew-start")||0);
   renewingDrive=role==="admin"&&started>0&&Date.now()-started<15*60*1000;
   if(started>0&&!renewingDrive)sessionStorage.removeItem("gav-drive-renew-start");
  }catch(_e){}
  if(renewingDrive){
   try{
    if(!session.provider_refresh_token)throw Error("O Google não forneceu permissão offline. Clique em Autorizar / renovar Google Drive novamente.");
    await api("connectDrive",{refreshToken:session.provider_refresh_token});
    notice="Google Drive renovado e validado. A sincronização automática voltará nos próximos ciclos; no Processamento clique em Atualizar.";
   }catch(e){notice="A conexão Google Drive não foi restaurada: "+(e?.message||"autorize novamente pelo painel Google Drive");}
   finally{try{sessionStorage.removeItem("gav-drive-renew-start")}catch(_e){}}
  }
  if(passwordChangeRequired){docs=[];view=role==="office"?"security":"home"}else await loadDocs();
  if(view==="allocations"&&canUseAllocations())await allocations?.load();
   if(view==="experience"&&canUseExperience())await experience?.load();
  render();
  if(role==="admin")void syncPilot();
  if(role==="client"&&clientManaged&&!passwordChangeRequired)void pushInit({userId:session?.user?.id,invoke,render,notify:toastMessage});
 }catch(e){role="";notice=e.message||"Erro de autenticação.";render()}
}
const brand=()=>`<div class="logo-official"><img src="${logo}" alt="GAV Soluções Contábeis" onerror="this.style.display='none'"><span class="logo-text">GAV <small>SOLUÇÕES CONTÁBEIS</small></span></div>`;
function showInstallDialog(){
 document.querySelector(".gav-install-modal")?.remove();
 const already=gavInstalled();
 const hasNative=!!(window.__gavInstallPrompt||gavInstallPrompt);
 const wrapper=document.createElement("div");
 wrapper.className="overlay gav-install-modal";
 wrapper.innerHTML='<div class="modal" role="dialog" aria-modal="true" aria-labelledby="gav-install-title" style="max-width:540px">'+
 '<div class="modal-head"><div><div class="eyebrow">GAV COMPARTILHAMENTO</div><h3 id="gav-install-title" style="margin:8px 0 0;font-size:20px">Instalar no Windows</h3></div>'+
 '<button type="button" class="btn btn-line btn-small" data-install-close>Fechar</button></div>'+
 '<div class="modal-body" style="line-height:1.65">'+
 '<p style="margin:0 0 13px">Instale o portal para abrir pelo próprio ícone do leão na área de trabalho ou no menu Iniciar.</p>'+
 '<div class="notice" data-install-status style="margin-bottom:16px">'+(already?"O aplicativo já está aberto como programa instalado.":hasNative?"O navegador permite iniciar a instalação por aqui.":"O Chrome ainda não disponibilizou a instalação automática nesta aba. Siga a opção do próprio navegador abaixo.")+'</div>'+
 (hasNative&&!already?'<button class="btn btn-dark" type="button" data-install-native style="width:100%;margin-bottom:15px">Instalar agora</button>':"")+
 '<div style="border-top:1px solid #e6e8eb;padding-top:13px"><strong>Se a instalação automática não abrir:</strong>'+
 '<p style="font-size:13px;margin:9px 0"><b>Google Chrome:</b> clique no menu de três pontos (⋮) e procure <b>Transmitir, salvar e compartilhar → Instalar página como app</b>, ou o ícone de instalação na barra de endereços.</p>'+
 '<p style="font-size:13px;margin:9px 0"><b>Microsoft Edge:</b> menu de três pontos (⋯) → <b>Aplicativos → Instalar este site como um aplicativo</b>.</p>'+
 '<p class="subtle" style="margin:10px 0 0"><b>Atenção:</b> “Criar atalho” NÃO é o mesmo que instalar o aplicativo. Procure especificamente “Instalar página como app” no Chrome. Se essa opção não aparecer, abra este mesmo endereço no Edge e use Aplicativos → Instalar este site como aplicativo. A instalação no computador depende do navegador; o portal não pode forçá-la.</p></div>'+
 '</div></div>';
 document.body.appendChild(wrapper);
 const close=()=>wrapper.remove();
 wrapper.querySelector("[data-install-close]").addEventListener("click",close);
 wrapper.addEventListener("click",event=>{if(event.target===wrapper)close()});
 wrapper.querySelector("[data-install-native]")?.addEventListener("click",async()=>{
  const install=window.__gavInstallPrompt||gavInstallPrompt;
  const status=wrapper.querySelector("[data-install-status]");
  if(!install){status.textContent="O navegador não está oferecendo a instalação automática. Siga as instruções abaixo.";return}
  try{
   await install.prompt();
   const result=await install.userChoice;
   gavInstallPrompt=null;window.__gavInstallPrompt=null;
   if(result?.outcome==="accepted"){status.textContent="Instalação aceita. Confira o menu Iniciar do Windows.";wrapper.querySelector("[data-install-native]")?.remove();}
   else{status.textContent="A instalação não foi confirmada. Você ainda pode utilizar o menu do navegador.";wrapper.querySelector("[data-install-native]")?.remove();}
  }catch(_err){status.textContent="A instalação automática não pôde ser aberta. Utilize o menu do navegador indicado abaixo.";wrapper.querySelector("[data-install-native]")?.remove();}
 });
}
const installButton=()=>gavInstalled()?"":'<button class="btn btn-line btn-small" type="button" data-do="install-app" style="margin-top:14px;align-self:flex-start">Instalar como aplicativo no Windows</button>';
function invitationLogin(){
 const message=notice?'<div class="error" style="display:block;margin-bottom:15px">'+esc(notice)+'</div>':"";
 const form=activationCompany?
   '<h2>Crie sua senha</h2><p class="subtle">Empresa identificada: <strong>'+esc(activationCompany.legalName)+'</strong></p><p class="subtle">CNPJ: '+esc(fmt(activationCompany.cnpj))+'</p>'+
   '<form id="clientActivationPassword"><div class="form-field"><label for="activatePassword">Nova senha</label><input id="activatePassword" class="input" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></div>'+
   '<div class="form-field"><label for="activatePasswordRepeat">Confirme a senha</label><input id="activatePasswordRepeat" class="input" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></div>'+
   '<p class="subtle">Use pelo menos 12 caracteres, com letras e números.</p><button class="btn btn-dark login-action" type="submit" '+(busy?"disabled":"")+'>Criar minha senha e entrar</button></form>':
   '<h2>Primeiro acesso</h2><p class="subtle">Informe o CNPJ da empresa para identificar seu cadastro e criar sua senha.</p>'+
   '<form id="clientActivationIdentify"><div class="form-field"><label for="activateCnpj">CNPJ da empresa</label><input id="activateCnpj" class="input" placeholder="00.000.000/0000-00" inputmode="numeric" autocomplete="username" required></div>'+
   '<button class="btn btn-dark login-action" type="submit" '+(busy?"disabled":"")+'>Identificar empresa</button></form>';
 return '<div class="login-wrap"><section class="login-brand"><div>'+brand()+'</div><div><div class="gold-line"></div><div class="gav-lion-login"><img src="'+lion+'" alt="Símbolo GAV"></div><h1>Seus documentos.<br>Em um só lugar.</h1><p>Acesso individual e protegido para sua empresa.</p></div><span class="login-foot">Compromisso, organização e responsabilidade.</span></section>'+
 '<section class="login-panel"><div class="eyebrow">GAV COMPARTILHAR DOCS · ATIVAÇÃO DE CLIENTE</div>'+message+form+
 '<p class="subtle" style="font-size:12px;margin-top:25px">Este convite é individual e válido uma única vez. Não encaminhe a outras pessoas.</p>'+installButton()+'<button class="btn btn-line btn-small" data-do="activation-cancel" type="button">Voltar ao login</button></section></div>';
}
function officeInvitationLogin(){
 const message=notice?'<div class="error" style="display:block;margin-bottom:15px">'+esc(notice)+'</div>':"";
 const form=officeActivationInfo?
  '<h2>Crie sua senha</h2><p>'+esc(officeActivationInfo.officeName)+' · '+esc(officeActivationInfo.email)+'</p>'+
  '<form id="officeActivationPassword"><div class="form-field"><label for="officeActivatePass">Nova senha</label><input id="officeActivatePass" class="input" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></div>'+
  '<div class="form-field"><label for="officeActivateRepeat">Confirme a senha</label><input id="officeActivateRepeat" class="input" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></div>'+
  '<p class="subtle">Use 12 caracteres ou mais, com letras e números.</p><button class="btn btn-dark login-action" type="submit" '+(busy?"disabled":"")+'>Criar minha senha e entrar</button></form>':
  '<h2>Ativar acesso do escritório</h2><p class="subtle">Informe o e-mail cadastrado pela GAV.</p><form id="officeActivationIdentify"><div class="form-field"><label for="officeActivateEmail">E-mail de acesso</label><input id="officeActivateEmail" class="input" type="email" autocomplete="username" required></div>'+
  '<button class="btn btn-dark login-action" type="submit" '+(busy?"disabled":"")+'>Continuar</button></form>';
 return '<div class="login-wrap"><section class="login-brand"><div>'+brand()+'</div><div><div class="gold-line"></div><div class="gav-lion-login"><img src="'+lion+'" alt="Símbolo GAV"></div><h1>Acesso do escritório</h1><p>Documentos organizados e acesso individual protegido.</p></div></section>'+
 '<section class="login-panel"><div class="eyebrow">GAV · ATIVAÇÃO DE ESCRITÓRIO</div>'+message+form+
 '<p class="subtle">Convite individual, de uso único.</p><button class="btn btn-line btn-small" type="button" data-do="office-activation-cancel">Voltar ao login</button></section></div>';
}
function clearOfficeActivation(){
 officeActivationToken="";officeActivationInfo=null;
 try{sessionStorage.removeItem("gav-office-activation-token")}catch(_e){}
}
async function identifyOfficeActivation(e){
 e.preventDefault();
 const email=String(app.querySelector("#officeActivateEmail")?.value||"").trim().toLowerCase();
 if(!officeActivationToken||!email)return;
 await run(async()=>{officeActivationInfo=await publicActivation("inspectOffice",{token:officeActivationToken,email});});
}
async function finishOfficeActivation(e){
 e.preventDefault();
 if(!officeActivationToken||!officeActivationInfo)return;
 const password=app.querySelector("#officeActivatePass")?.value||"",again=app.querySelector("#officeActivateRepeat")?.value||"";
 if(password!==again||password.length<12||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)){notice="As senhas devem conferir e ter pelo menos 12 caracteres, com letras e números.";render();return;}
 const email=officeActivationInfo.email;
 await run(async()=>{
  await publicActivation("activateOffice",{token:officeActivationToken,email,password});
  clearOfficeActivation();
  const {error}=await sb.auth.signInWithPassword({email,password});
  if(error){role="";throw Error("Senha criada. Entre no acesso dos escritórios com seu e-mail e senha.");}
  role="";selected="";view="home";await bootstrap();
 });
}
const legalLinks=()=>`<nav aria-label="Informações legais" class="subtle" style="display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:20px;padding-top:12px;border-top:1px solid #e3e3e3"><a href="./sobre.html" target="_blank" rel="noopener noreferrer">Sobre o portal</a><a href="./privacidade.html" target="_blank" rel="noopener noreferrer">Política de Privacidade</a><a href="./termos.html" target="_blank" rel="noopener noreferrer">Termos de Serviço</a></nav>`;
function login(){
 if(officeActivationToken)return officeInvitationLogin();
 if(activationToken)return invitationLogin();
 return `<div class="login-wrap"><section class="login-brand"><div>${brand()}</div><div><div class="gold-line"></div><div class="gav-lion-login"><img src="${lion}" alt="Símbolo GAV"></div><h1>Seus documentos.<br>Em um só lugar.</h1><p>Documentos originais organizados por empresa, competência e categoria, com acesso individual e protegido.</p></div><span class="login-foot">Compromisso, organização e responsabilidade.</span></section><section class="login-panel"><div class="eyebrow">GAV COMPARTILHAR DOCS · PORTAL SEGURO</div><h2>Bem-vindo!</h2>${notice?`<div class="error" style="display:block;margin-bottom:15px">${esc(notice)}</div>`:""}<p class="subtle">Entre com o CNPJ e a senha que você cadastrou.</p><form id="clientLogin"><div class="form-field"><label for="cnpj">CNPJ da empresa</label><input id="cnpj" class="input" placeholder="00.000.000/0000-00" autocomplete="username" required></div><div class="form-field"><label for="pwd">Senha</label><input id="pwd" class="input" type="password" autocomplete="current-password" required></div><button class="btn btn-dark login-action" type="submit">Acessar documentos</button></form><div style="margin-top:18px;border-top:1px solid #e3e3e3;padding-top:16px"><details><summary style="cursor:pointer;font-weight:750">Acesso dos escritórios · TTM / DS Contábil</summary><form id="officeLogin" style="margin-top:14px"><div class="form-field"><label for="officeLoginEmail">E-mail do usuário</label><input class="input" id="officeLoginEmail" type="email" autocomplete="username" required></div><div class="form-field"><label for="officeLoginPass">Senha</label><input class="input" id="officeLoginPass" type="password" autocomplete="current-password" required></div><button type="submit" class="btn btn-dark">Entrar no escritório</button></form></details></div><div style="margin-top:22px;border-top:1px solid #e3e3e3;padding-top:20px"><div class="subtle" style="font-size:12px;margin-bottom:10px">Acesso da administração GAV</div><button class="btn btn-line" data-do="google" ${busy?"disabled":""}>Entrar com Google · Administrador</button></div><p class="subtle" style="font-size:11px;margin-top:22px">Sua empresa precisa estar autorizada. No primeiro acesso, use o convite individual enviado pela GAV no WhatsApp. <button class="btn btn-line btn-small" data-do="activation-help" type="button">Primeiro acesso: criar minha senha</button> Para recuperar a senha, solicite à GAV.</p>${installButton()}${legalLinks()}</section></div>`;
}
const nav=()=>previewAsClient?[["home","Início"],...(canUseFs12()?[["fs12","FS12 · Simples"]]:[])]:adminView()?[["offices","Escritórios"],["home","Início"],["processing","Processamento"],["fs12","FS12 · Simples"],...(canUseAllocations()?[["allocations","Alocações"]]:[]),["drive","Google Drive"],["companies","Empresas"],["office-access","Usuários"]]:
 officeView()?[["home","Central de Documentos"],...(canUseFs12()?[["fs12","FS12 · Simples"]]:[]),["security","Minha senha"]]:
 clientManaged?[["home","Início"],...(canUseFs12()?[["fs12","FS12 · Simples"]]:[]),...(canUseAllocations()?[["allocations","Alocações"]]:[]),["security","Minha senha"]]:
 [["home","Início"],...(canUseAllocations()?[["allocations","Alocações"]]:[])];
function shell(){
 const firm=current(),navLinks=nav(),processingWide=adminView()&&view==="processing";
 const clientSwitch=role==="client"&&!previewAsClient&&companies.length>1&&!passwordChangeRequired?
   '<div class="gav-client-switch"><label for="clientCompanySelect">Empresa para consultar</label><select id="clientCompanySelect" class="input">'+
   companies.filter(c=>c.is_active).map(c=>'<option value="'+esc(c.id)+'" '+(selected===c.id?'selected':'')+'>'+esc(c.legal_name)+' · '+esc(fmt(c.cnpj))+'</option>').join('')+
   '</select><small>Um acesso para todas as empresas autorizadas pela GAV.</small></div>':"";
 return `<div class="shell gav-portal-shell${processingWide?" gav-processing-fullscreen":""}"><aside class="side"><div class="side-top"><div class="side-logo">${brand()}</div></div><div class="side-caption">NAVEGAÇÃO</div>${navLinks.map(([id,name])=>`<button class="nav ${view===id?"active":""}" data-do="view" data-val="${id}">${esc(name)}</button>`).join("")}<div class="gav-lion-sidebar" aria-label="Símbolo da GAV Soluções Contábeis"><img src="${lion}" alt="Leão GAV"></div><div class="side-bottom"><div style="font-weight:800;margin-bottom:9px">${adminView()?"Administrador GAV":officeView()?"Usuário do escritório":"Portal do cliente"}</div><div class="subtle" style="margin-bottom:14px">Conexão segura · v${GAV_PORTAL_VERSION}</div><button class="nav" data-do="${previewAsClient?"exit-preview":"logout"}">${previewAsClient?"Voltar à GAV":"Sair da conta"}</button></div></aside><main class="app-main"><header class="topbar"><div><span class="mobile-brand">GAV <small>SOLUÇÕES CONTÁBEIS</small></span><div class="header-title">${adminView()?"Painel administrativo":officeView()?"Central de Documentos":"Portal de documentos"}</div><div class="header-desc">${esc(adminView()||officeView()?(officeLabel()+(firm?" · "+firm.legal_name:"")):(firm?.legal_name||"GAV Soluções Contábeis"))}</div></div><div class="top-actions"><span class="gav-version-chip" title="Versão atual">v${GAV_PORTAL_VERSION}</span>${!gavInstalled()?`<button class="btn btn-line btn-small" data-do="install-app">Instalar app</button>`:""}<div class="avatar">${adminView()?"AD":officeView()?"ES":"CL"}</div><button class="btn btn-line btn-small" data-do="${previewAsClient?"exit-preview":"logout"}">${previewAsClient?"Voltar à GAV":"Sair"}</button></div></header><div class="content">${previewAsClient?`<div class="gav-client-preview-banner"><div><strong>Prévia do cliente — ${esc(firm?.legal_name||"empresa")}</strong><p>Mostra os módulos autorizados e os arquivos liberados, após a definição da senha definitiva. A prévia é somente consulta e não concede acesso.</p></div><button class="btn btn-dark btn-small" data-do="exit-preview">Voltar à administração</button></div>`:""}${notice?`<div class="error" style="display:block;margin-bottom:18px">${esc(notice)}</div>`:""}${busy?`<div class="card card-pad" style="margin-bottom:18px">Processando sua solicitação…</div>`:""}${clientSwitch}${content()}${legalLinks()}</div></main><nav class="bottom-bar" aria-label="Navegação">${navLinks.map(([id,name])=>`<button class="bottom-nav ${view===id?"active":""}" data-do="view" data-val="${id}">${esc(name)}</button>`).join("")}</nav></div>`;
}
const title=(name,sub)=>`<div class="page-head"><div><div class="eyebrow">CENTRAL DE DOCUMENTOS</div><h1>${esc(name)}</h1><p>${esc(sub)}</p></div></div>`;
const officePicker=()=>adminView()?`<div class="form-field"><label for="officeSelect">Escritório</label><select id="officeSelect" class="input">${offices.map(o=>`<option value="${esc(o.id)}" ${o.id===officeId?"selected":""}>${esc(officeName(o))}</option>`).join("")}</select></div>`:"";
const picker=()=>adminView()||officeView()?`<div class="gav-scope-picker">${adminView()?officePicker():""}<div class="form-field"><label for="companySelect">Empresa do escritório</label><select id="companySelect" class="input" ${officeCompanies().length?"":"disabled"}>${officeCompanies().length?officeCompanies().map(c=>`<option value="${esc(c.id)}" ${c.id===selected?"selected":""}>${esc((c.code||"")+" · "+c.legal_name)}</option>`).join(""):`<option>Nenhuma empresa cadastrada</option>`}</select></div></div>`:"";
const filtered=()=>displayDocs().filter(d=>(year==="ALL"||d.year===Number(year))&&(month==="ALL"||d.month===Number(month))&&(view!=="category"||d.category===cat));
// Ao entrar na categoria, priorizar a competência do mês anterior quando houver arquivos.
// Se não houver, usar o mês corrente com arquivos; se também não houver, exibir todos os meses do ano atual.
function suggestDocumentPeriod(category=""){
 const now=new Date(),prior=new Date(now.getFullYear(),now.getMonth()-1,1);
 const available=displayDocs().filter(d=>!category||d.category===category);
 const has=(y,m)=>available.some(d=>Number(d.year)===y&&Number(d.month)===m);
 if(has(prior.getFullYear(),prior.getMonth()+1)){
  year=prior.getFullYear();month=prior.getMonth()+1;
 }else{
  year=now.getFullYear();month=has(year,now.getMonth()+1)?now.getMonth()+1:"ALL";
 }
}

const checkedDocs=new Set();
let listPage=0;
const PAGE_SIZE=60;
let bulkDownloading=false,bulkProgress="";
function visibleSelectionDocs(){
 if(view==="category"||view==="recent")return filtered().slice().sort(documentSort).slice(listPage*PAGE_SIZE,(listPage+1)*PAGE_SIZE);
 if(view==="home")return displayDocs().slice().sort(documentSort).slice(0,5);
 return [];
}
function resetSelection(){checkedDocs.clear();bulkProgress="";}
function selectionBar(items){
 const count=items.filter(d=>checkedDocs.has(d.id)).length;
 const all=items.length>0&&count===items.length;
 return '<div class="gav-bulk-toolbar" role="group" aria-label="Download de varios documentos">'
  +'<label class="gav-select-all-label"><input type="checkbox" data-check-all '+(all?'checked ':'')+(!items.length||bulkDownloading?'disabled ':'')+'> Marcar todos ('+items.length+')</label>'
  +'<span class="gav-select-count" id="gavSelectionCount">'+count+' selecionado(s) · até 60 por ZIP</span>'
  +'<button class="btn btn-dark btn-small" data-do="bulk-download" id="gavDownloadSelected" '+(!count||bulkDownloading?'disabled':'')+'>'+(bulkDownloading?esc(bulkProgress||"Preparando ZIP..."):"Baixar selecionados")+'</button>'
  +'</div>';
}
function refreshSelectionToolbar(){
 const eligible=visibleSelectionDocs();
 const count=eligible.filter(d=>checkedDocs.has(d.id)).length;
 const all=document.querySelector("[data-check-all]");
 if(all){all.checked=eligible.length>0&&count===eligible.length;all.indeterminate=count>0&&count<eligible.length;}
 const label=document.getElementById("gavSelectionCount");if(label)label.textContent=count+" selecionado(s) · até 60 por ZIP";
 const btn=document.getElementById("gavDownloadSelected");
 if(btn){btn.disabled=!count||bulkDownloading;btn.textContent=bulkDownloading?(bulkProgress||"Preparando ZIP..."):"Baixar selecionados";}
}
function sanitizeZipName(name){
 return (String(name||"documento").replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").replace(/^\.+/,"_").trim().slice(0,160)||"documento");
}


async function downloadSelectedZip(){
 if(bulkDownloading)return;
 const items=visibleSelectionDocs().filter(d=>checkedDocs.has(d.id));
 if(!items.length){toastMessage("Marque os documentos que deseja baixar.");return}
 if(items.length>60){toastMessage("Selecione até 60 arquivos por ZIP. Use o filtro de mês para dividir os documentos.");return}
 const company=selected,generation=pdfGeneration;
 bulkDownloading=true;bulkProgress="Preparando arquivos...";refreshSelectionToolbar();
 try{
  const entries={};const names=new Set();let totalSize=0,done=0;
  for(let i=0;i<items.length;i+=3){
   await Promise.all(items.slice(i,i+3).map(async d=>{
    const file=await fetchPdf(d.id,"download");
    if(company!==selected||generation!==pdfGeneration||!role)throw Error("A sessão mudou. Faça a seleção novamente.");
    totalSize+=file.blob.size;
    if(totalSize>180*1024*1024)throw Error("O lote ultrapassa 180 MB. Selecione menos documentos.");
    // ZIP sem pastas internas: o usuário já selecionou categoria e mês no portal.
    const name=sanitizeZipName(d.file_name);
    const dot=name.lastIndexOf(".");
    const stem=dot>0?name.slice(0,dot):name,ext=dot>0?name.slice(dot):"";
    let zipPath=name,serial=2;
    while(names.has(zipPath.toLocaleLowerCase("pt-BR"))){
     zipPath=stem+" ("+serial+")"+ext;
     serial++;
    }
    names.add(zipPath.toLocaleLowerCase("pt-BR"));
    entries[zipPath]=new Uint8Array(await file.blob.arrayBuffer());
    done++;bulkProgress="Baixando: "+done+"/"+items.length;refreshSelectionToolbar();
   }));
  }
  bulkProgress="Montando ZIP...";refreshSelectionToolbar();
  const {zip}=await import("https://esm.sh/fflate@0.8.3");
  const result=await new Promise((resolve,reject)=>{
   zip(entries,{level:0},(error,data)=>error?reject(error):resolve(data));
  });
  if(company!==selected||generation!==pdfGeneration||!role)throw Error("A sessão mudou. Refaça a seleção.");
  const blob=new Blob([result],{type:"application/zip"});
  const url=URL.createObjectURL(blob),anchor=document.createElement("a");
  anchor.href=url;
  anchor.download="GAV_"+sanitizeZipName((current()?.legal_name||"EMPRESA").replace(/\s+/g,"_"))+"_"+new Date().toISOString().slice(0,10)+".zip";
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  resetSelection();
  toastMessage("Download do ZIP solicitado: "+items.length+" arquivos.");
 }catch(e){toastMessage("Não foi possível baixar o ZIP: "+(e.message||String(e)))}
 finally{bulkDownloading=false;bulkProgress="";refreshSelectionToolbar()}
}

function periodLabel(d){
 if(d.year&&d.month&&M[d.month-1])return M[d.month-1]+"/"+d.year;
 if(d.year)return "DOCUMENTOS DE "+d.year+" · SEM MÊS DEFINIDO";
 return "SEM COMPETÊNCIA DEFINIDA";
}
function documentSort(a,b){
 return (Number(b.year)||0)-(Number(a.year)||0)
  ||(Number(b.month)||0)-(Number(a.month)||0)
  ||String(a.file_name||"").localeCompare(String(b.file_name||""),"pt-BR");
}
function fileGroups(items){
 if(!items.length)return '<div class="empty">Nenhum documento disponível nesta seleção.</div>';
 const groups=new Map();
 items.slice().sort(documentSort).forEach(d=>{
  const label=periodLabel(d);
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(d);
 });
 return [...groups.entries()].map(([label,list])=>{
  const first=list[0],isAdminMonth=adminView()&&view==="category"&&first?.month&&first?.year;
  const allPublished=list.every(d=>!!d.published_at),target=isAdminMonth?first.category+"|"+first.year+"|"+first.month:"";
  const action=isAdminMonth?(allPublished?"revoke-month":"publish-month"):"";
  const caption=allPublished?"Revogar":"Publicar";
  return `<section class="gav-month-group"><div class="gav-month-head"><strong>${esc(label)}</strong><div class="gav-month-head-right"><span>${list.length} ${list.length===1?"arquivo":"arquivos"}</span>${isAdminMonth?`<button class="btn ${allPublished?"btn-line":"btn-dark"} btn-small gav-month-main-action" data-do="${action}" data-val="${esc(target)}">${caption} pasta inteira</button>`:""}</div></div>${files(list)}</section>`;
 }).join("");
}
function files(items){
 if(!items.length)return '<div class="empty">Nenhum documento disponível nesta seleção.</div>';
 return `<div class="gav-document-list">${items.map(d=>{
  const date=d.month&&d.year?M[d.month-1]+"/"+d.year:d.year?String(d.year):"SEM COMPETÊNCIA";
  const status=adminView()?(d.published_at?" · PUBLICADO":" · A CONFERIR"):"";
  const isImage=String(d.mime_type||"").startsWith("image/"),kind=isImage?"IMG":"PDF",typeLabel=isImage?"imagem":"PDF";
  return `<div class="gav-doc-row"><label class="gav-doc-checkbox" title="Selecionar para baixar"><input type="checkbox" data-check-id="${esc(d.id)}" aria-label="Selecionar ${esc(d.file_name)}" ${checkedDocs.has(d.id)?"checked":""} ${bulkDownloading?"disabled":""}></label><span class="gav-doc-file" aria-hidden="true">${kind}</span><div class="gav-doc-main"><strong class="gav-doc-name">${esc(d.file_name)}</strong><span class="gav-doc-detail">${esc(date)}${status}</span></div><div class="gav-doc-actions"><button class="btn btn-line btn-small gav-btn-preview" data-do="pdf" data-val="${esc(d.id)}" aria-label="Visualizar ${esc(d.file_name)}">Visualizar</button><button class="btn btn-dark btn-small gav-btn-download" data-do="download" data-val="${esc(d.id)}" aria-label="Baixar ${esc(d.file_name)}">Baixar</button>${adminView()?`<button class="btn btn-line btn-small" data-do="publish" data-val="${esc(d.id)}">${d.published_at?"Revogar":"Publicar"}</button>`:""}</div></div>`;
 }).join("")}</div>`;
}
function officePasswordHtml(){
 return title(passwordChangeRequired?"Primeiro acesso — crie sua senha":"Minha senha",
  "Senha pessoal do usuário do escritório.")+
  '<div class="card card-pad" style="max-width:530px"><p class="subtle">Use pelo menos 12 caracteres, com letras e números.</p>'+
  '<form id="officePasswordForm"><div class="form-field"><label>Nova senha</label>'+
  '<input id="officeNewPass" class="input" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></div>'+
  '<div class="form-field"><label>Confirmar senha</label>'+
  '<input id="officeRepeatPass" class="input" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></div>'+
  '<button class="btn btn-dark" type="submit">Salvar senha</button></form></div>';
}
async function saveOfficePassword(e){
 e.preventDefault();
 if(!officeView())return;
 const password=app.querySelector("#officeNewPass")?.value||"",
  again=app.querySelector("#officeRepeatPass")?.value||"";
 if(password!==again){toastMessage("As senhas não conferem.");return;}
 if(password.length<12||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)){
  toastMessage("Use uma senha com 12 caracteres, letras e números.");return;
 }
 await run(async()=>{
  await invoke("gav-office-access","changePassword",{password});
  const result=await sb.auth.refreshSession();
  if(result.error)throw Error("Senha alterada. Saia e entre novamente com sua nova senha.");
  passwordChangeRequired=false;view="home";
  await bootstrap();
  toastMessage("Senha definitiva salva com sucesso.");
 });
}
function clientPasswordHtml(){
 return title(passwordChangeRequired?"Primeiro acesso — defina sua senha":"Minha senha",passwordChangeRequired?"Antes de acessar os documentos, cadastre sua senha definitiva.":"Altere sua senha quando precisar.")
 +'<div class="card card-pad" style="max-width:530px"><p class="subtle">A senha deve ter ao menos 12 caracteres, incluindo letras e números.</p><form id="clientPasswordForm"><div class="form-field"><label for="newClientPass">Nova senha</label><input id="newClientPass" class="input" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></div><div class="form-field"><label for="repeatClientPass">Confirme a senha</label><input id="repeatClientPass" class="input" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></div><button class="btn btn-dark login-action" type="submit">Salvar minha senha</button></form></div>';
}
function clientAccessHtml(){
 if(!adminView()||!accessPanelOpen||accessPanelCompany!==selected)return "";
 const info=accessStatus;
 let out='<div class="card card-pad" style="margin:15px 0"><h3 class="block-title">Login do cliente</h3><p class="subtle">Para o primeiro acesso, envie um convite individual ao WhatsApp do responsável. O cliente informa o CNPJ e cria a própria senha.</p>';
 if(!info)return out+'<p class="subtle">Conferindo situação da conta...</p></div>';
 const status=!info.exists?"Ainda não criado":!info.active?"Suspenso":info.needsPasswordChange?"Aguardando troca da senha":"Ativo";
 out+='<div class="notice">CNPJ: <strong>'+esc(fmt(info.cnpj))+'</strong> · Situação: <strong>'+esc(status)+'</strong></div><div class="admin-actions" style="margin-top:14px">';
 if(!info.exists||info.needsPasswordChange)out+='<button class="btn btn-dark" data-do="issue-client-invite">Gerar convite para criar senha</button>';
 out+='<button class="btn btn-line" data-do="issue-client-access">'+(info.exists?"Renovar senha provisória":"Senha provisória (alternativa)")+'</button>';
 if(info.active){
  out+='<button class="btn btn-line" data-do="disable-client-access">Suspender acesso</button>';
  out+='<button class="btn btn-line" data-do="set-client-fs12" data-enable="'+(!info.fs12Enabled)+'">'+
    (info.fs12Enabled?"Retirar FS12 deste cliente":"Liberar FS12 deste cliente")+'</button>';
 }
 out+='<button class="btn btn-line" data-do="close-client-access">Fechar</button></div>';
 if(info.exists&&info.active&&!info.needsPasswordChange){
   const otherIds=new Set((info.linkedCompanies||[]).map(c=>c.id));
   const available=companies.filter(c=>c.is_active&&c.id!==selected&&!otherIds.has(c.id))
     .sort((a,b)=>a.legal_name.localeCompare(b.legal_name,"pt-BR"));
   out+='<div class="gav-company-links"><h4>Empresas vinculadas a este acesso</h4>'+
     '<p class="subtle">O responsável utiliza este CNPJ e a mesma senha para consultar as empresas autorizadas. O vínculo é deste login, não de qualquer pessoa que use o mesmo sobrenome.</p>';
   if(info.linkedCompanies?.length){
     out+='<div class="gav-linked-list">'+info.linkedCompanies.map(c=>
       '<div class="gav-linked-row"><div><strong>'+esc(c.legal_name)+'</strong><small>CNPJ '+esc(fmt(c.cnpj))+'</small></div>'+
       '<button class="btn btn-line btn-small" data-do="unlink-client-company" data-val="'+esc(c.id)+'">Retirar vínculo</button></div>').join('')+'</div>';
   }else out+='<p class="subtle">Nenhuma outra empresa vinculada.</p>';
   if(available.length){
     out+='<div class="form-field"><label for="linkCompanySelect">Adicionar empresa autorizada</label><select id="linkCompanySelect" class="input">'+
       '<option value="">Selecione a outra empresa</option>'+
       available.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.legal_name)+' · '+esc(fmt(c.cnpj))+'</option>').join('')+'</select></div>'+
       '<label class="gav-link-reciprocal"><input type="checkbox" id="linkBothLogins"> Permitir entrar também pelo CNPJ da outra empresa (caso o segundo login já esteja ativo)</label>'+
       '<button class="btn btn-dark btn-small" data-do="link-client-company">Vincular empresa</button>';
   }
   out+='<p class="subtle gav-link-warning">Confirme a identidade e a autorização do responsável pelas duas empresas. Nenhuma pasta será alterada e nenhum documento será publicado por essa operação.</p></div>';
 }
 if(clientInvite?.companyId===selected){
  out+='<div class="notice" style="margin-top:14px"><strong>Convite pronto para enviar por WhatsApp</strong><p>CNPJ: <strong>'+esc(fmt(clientInvite.cnpj))+'</strong></p><p><code style="user-select:all;overflow-wrap:anywhere">'+esc(clientInvite.inviteUrl)+'</code></p><p class="subtle">Link individual de uso único, válido por 7 dias. Compartilhe somente com o responsável pela empresa.</p><div class="admin-actions" style="margin-top:12px"><button class="btn btn-dark btn-small" data-do="send-client-invite-whatsapp">Enviar pelo WhatsApp</button><button class="btn btn-line btn-small" data-do="copy-client-invite">Copiar convite</button></div><p class="subtle" style="margin-top:10px">O WhatsApp abrirá com a mensagem e o link individual preenchidos. Escolha o contato e confirme o envio. O WhatsApp comum exibe o endereço; botão dentro da mensagem exige integração oficial.</p></div>';
 }
 if(clientCredential?.companyId===selected){
  out+='<div class="notice" style="margin-top:14px"><strong>Dados para entregar ao cliente — exibição temporária</strong><p><b>CNPJ:</b> '+esc(fmt(clientCredential.cnpj))+'</p><p><b>Senha provisória:</b> <code style="user-select:all;font-weight:800;overflow-wrap:anywhere">'+esc(clientCredential.password)+'</code></p><p class="subtle">Copie agora. Não há envio automático. A senha provisória deverá ser trocada no primeiro acesso.</p><button class="btn btn-dark btn-small" data-do="copy-client-access">Copiar mensagem para envio privado</button></div>';
 }
 return out+"</div>";
}
function home(){
 const firm=current(),items=displayDocs();
 if(adminView()&&!firm)return `${title("Início — "+officeLabel(),"Empresas e pastas do escritório selecionado.")}${picker()}<div class="card card-pad" style="margin-top:20px"><div class="empty">Nenhuma empresa com CNPJ cadastrado. Confira as pastas encontradas para vincular somente empresas autorizadas.</div></div>${folderCatalogHtml()}`;
 return `${title(officeView()?"Central de Documentos":"Meus documentos",adminView()?"Conferência dos arquivos da empresa selecionada":officeView()?"Documentos publicados das empresas do escritório.":"Documentos liberados pela GAV para sua empresa.")}${picker()}${role==="client"&&clientManaged&&!passwordChangeRequired?pushCard():""}${adminView()?`<div style="margin:12px 0 20px"><button class="btn btn-dark" data-do="client-preview">Ver como o cliente</button>${items.some(d=>d.review_status==="PENDENTE")&&links.some(l=>l.company_id===firm?.id&&l.last_synced_at)?` <button class="btn btn-line" data-do="release-history">Liberar histórico após conferência</button>`:""}${links.some(l=>l.company_id===firm?.id&&l.is_active)?` <button class="btn btn-dark" data-do="client-access">Gerenciar login do cliente</button> <button class="btn btn-line" data-do="create-company-test">Gerar login de teste</button> <button class="btn btn-line" data-do="remove-company-test">Desativar login de teste</button>`:""}${pilotTestCredential&&pilotTestCredential.cnpj===firm?.cnpj?`<div class="card card-pad" style="margin-top:14px"><strong>Acesso de teste criado (não encaminhe ao cliente)</strong><p>CNPJ de acesso: <strong>${esc(pilotTestCredential.cnpj)}</strong></p><p>Senha de teste: <code style="user-select:all;overflow-wrap:anywhere">${esc(pilotTestCredential.password)}</code></p><p class="subtle">Para testar o login real sem sair da GAV, abra o portal em uma janela anônima e entre com o CNPJ e esta senha. Apenas os arquivos publicados ficarão visíveis.</p></div>`:""}<p class="subtle" style="margin-top:9px">Novos arquivos são liberados automaticamente. Publicar serve para o histórico antigo ainda pendente; Revogar oculta um arquivo.</p></div>`:""}${adminView()?clientAccessHtml():""}${firm?`<div class="hero"><div><small>ÁREA EXCLUSIVA DA EMPRESA</small><h2>${esc(firm.legal_name)}</h2><p>CNPJ ${esc(fmt(firm.cnpj))} · Documentos por competência e categoria.</p></div></div>`:""}<div class="stats"><div class="card stat"><span class="caption">${adminView()?"Documentos cadastrados":"Documentos disponíveis"}</span><strong>${items.length}</strong></div>${adminView()?`<div class="card stat"><span class="caption">Documentos liberados</span><strong>${items.filter(x=>x.published_at).length}</strong></div>`:""}<div class="card stat"><span class="caption">Categorias com arquivos</span><strong>${new Set(items.map(x=>x.category)).size}</strong></div></div><div class="section-title">Categorias</div><div class="cat-grid gav-cat-grid-seven">${C.map(([id,n])=>`<button class="category" data-do="cat" data-val="${id}"><span class="cat-name">${esc(n)}</span><span class="cat-count">${items.filter(d=>d.category===id).length} documento(s)</span></button>`).join("")}${canUseExperience()?`<button type="button" class="category gav-category-experience" data-do="view" data-val="experience" aria-label="Consultar experiência dos empregados da empresa"><span class="cat-name">Experiência</span><span class="cat-count">Prazos 45 + 45 dias</span></button>`:""}</div><div class="section-title">Documentos recentes</div><div class="card card-pad">${selectionBar(items.slice().sort(documentSort).slice(0,5))}${files(items.slice().sort(documentSort).slice(0,5))}</div>`;
}
function recent(){
 const arr=filtered().slice().sort(documentSort),years=[...new Set([new Date().getFullYear(),...displayDocs().map(d=>d.year).filter(Boolean)])].sort((a,b)=>b-a);
 const shown=arr.slice(listPage*PAGE_SIZE,(listPage+1)*PAGE_SIZE);
 const heading=view==="category"?(C.find(c=>c[0]===cat)?.[1]||"Documentos"):"Documentos";
 const from=arr.length?listPage*PAGE_SIZE+1:0,to=arr.length?Math.min(arr.length,(listPage+1)*PAGE_SIZE):0;
 return `${title(heading,"Arquivos por mês, com visualização e download em um clique.")}<button class="btn btn-line btn-small" data-do="back" style="margin-bottom:16px">← Voltar</button>${picker()}<div class="gav-month-filter"><select id="yearSelect" class="input" aria-label="Selecionar ano"><option value="ALL">TODOS OS ANOS</option>${years.map(y=>`<option value="${y}" ${String(year)===String(y)?"selected":""}>${y}</option>`).join("")}</select><select id="monthSelect" class="input" aria-label="Selecionar mês"><option value="ALL">TODOS OS MESES</option>${M.map((m,i)=>`<option value="${i+1}" ${String(month)===String(i+1)?"selected":""}>${m}</option>`).join("")}</select></div><div class="card card-pad">${selectionBar(shown)}${fileGroups(shown)}<div class="gav-doc-pager"><span>Exibindo ${from}–${to} de ${arr.length} documentos. Selecione um mês para localizar mais rápido.</span><div><button class="btn btn-line btn-small" data-do="prev-doc-page" ${listPage===0?"disabled":""}>Anterior</button> <button class="btn btn-line btn-small" data-do="next-doc-page" ${to>=arr.length?"disabled":""}>Próximos</button></div></div></div>`;
}
function folderCatalogHtml(){
 if(!adminView()||!supportsOfficeCatalog())return "";
 const full=folderLookup.officeId===officeId?folderLookup:{loaded:false,items:[],error:""};
 const data={...full,items:(full.items||[]).filter(f=>/^\s*\d{1,4}(?:\s|[_.-]|$)/.test(f.name))};
 const unknown=data.items.filter(f=>!f.hasCnpj);
 let html='<div class="card card-pad" style="margin-top:18px"><h3 class="block-title">Empresas numeradas no Google Drive — '+esc(officeLabel())+'</h3><p class="subtle">Somente pastas com código numérico no início. Pastas sem número ficam fora desta carteira; cadastro avulso apenas quando solicitado.</p><button class="btn btn-line btn-small" data-do="catalog-refresh" '+(busy?"disabled":"")+'>Atualizar relação do Drive</button>';
 const officeTime=iso=>{
  if(!iso)return "sem registro";
  const time=new Date(iso);
  return Number.isFinite(time.getTime())?
   time.toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"sem registro";
 };
 if(data.error||data.stale){
  html+='<div class="gav-drive-refresh-feedback is-stale" role="status" aria-live="polite">'+
   '<strong>Conexão do Google Drive interrompida</strong>'+
   '<p>'+esc(data.error||"A relação exibida é anterior à última consulta.")+'</p>'+
   '<small>Última consulta bem-sucedida: '+esc(officeTime(data.lastSuccessAt))+
   ' · Tentativa mais recente: '+esc(officeTime(data.checkedAt))+'.</small>'+
   '<p><button type="button" class="btn btn-dark btn-small" data-do="google-drive">Autorizar / renovar Google Drive</button></p>'+
   '<small>Atualizar relação não renova a permissão do Google. Os cadastros e arquivos indexados estão preservados.</small>'+
   '</div>';
 }else if(data.loaded){
  html+='<p class="gav-drive-refresh-feedback is-ok" role="status" aria-live="polite">'+
   '✓ Relação conferida no Google Drive: '+esc(officeTime(data.checkedAt))+'</p>';
 }
 if(data.loaded)html+='<p class="subtle" style="margin:14px 0">'+data.items.length+' pasta(s) numerada(s) · '+(data.items.length-unknown.length)+' empresa(s) cadastrada(s) · '+unknown.length+' registro(s) aguardando conferência.</p>';
 else html+='<p class="subtle" style="margin-top:14px">Aguardando consulta das pastas numeradas.</p>';
 for(const f of unknown){
  html+='<div class="gav-drive-row"><div class="gav-drive-firm"><strong>'+esc(f.name)+'</strong><small>Relação de cadastro em conferência · sem liberação de documentos</small></div></div>';
 }
 html+='<p class="footnote">Não é necessário redigitar razão social ou CNPJ. Os dados disponíveis serão reaproveitados e os registros incompletos permanecerão em conferência, sem inventar informações.</p></div>';
 return html;
}
function officesPage(){
 const cards=offices.map(o=>{
  const firms=companies.filter(c=>c.office_id===o.id&&c.is_active);
  const linked=firms.filter(c=>links.some(l=>l.company_id===c.id&&l.is_active)).length;
  return `<button class="gav-office-card ${o.id===officeId?"is-current":""}" data-do="office-select" data-val="${esc(o.id)}"><span class="gav-office-card-title">${esc(officeName(o))}</span><span class="gav-office-card-count">${firms.length} ${firms.length===1?"empresa":"empresas"}</span><span class="gav-office-card-meta">${linked} pasta(s) vinculada(s)</span><span class="gav-office-card-link">Abrir escritório</span></button>`;
 }).join("");
 return `${title("Escritórios","Selecione o escritório para consultar somente as empresas e documentos dessa carteira.")}<div class="gav-office-grid">${cards}</div><p class="footnote">A organização por escritório é exclusiva do painel administrativo. O cliente continua acessando somente a própria empresa pelo CNPJ e senha.</p>`;
}
function companyEditorHtml(){
 if(!companyEditorOpen||!adminView())return "";
 const f=companyFolders.officeId===officeId?companyFolders:{loaded:false,items:[],rootAvailable:false,notice:"",error:""};
 const folder=f.items.find(x=>x.id===companyDraft.folderId);
 const used=f.items.filter(x=>!x.retired&&(!x.linkedCompanyId||x.linkedCompanyId===companyEditId));
 const options='<option value="">'+(companyEditId?"Manter pasta vinculada / Sem pasta":"Selecione uma pasta (ou cadastre sem pasta)")+'</option>'+
  used.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===companyDraft.folderId?"selected":"")+'>'+esc(x.name)+(x.linkedCompanyId===companyEditId?" · já vinculada":"")+'</option>').join("");
 const current=companyEditId?companies.find(c=>c.id===companyEditId):null;
 return '<div id="gavCompanyEditor" class="card card-pad gav-company-editor" role="region" aria-label="Cadastro de empresa" style="margin:16px 0" tabindex="-1">'+
  '<h3 class="block-title">'+(current?"Editar empresa":folder?"Cadastrar empresa da pasta "+esc(folder.name):"Cadastrar nova empresa")+'</h3>'+
  '<p class="subtle">Informe os dados corretos e selecione a pasta que você criou dentro do diretório deste escritório. O CNPJ é validado antes de salvar.</p>'+
  (companySaveError?'<div class="gav-company-save-error" role="alert" tabindex="-1" id="gavCompanySaveError"><strong>Cadastro não concluído</strong><p>'+esc(companySaveError)+'</p></div>':"")+
  '<form id="companyEditorForm"><div class="gav-company-form-grid">'+
  '<div class="form-field"><label for="companyCode">Código (opcional)</label><input class="input" id="companyCode" maxlength="4" inputmode="numeric" placeholder="Ex.: 080" value="'+esc(companyDraft.code)+'"></div>'+
  '<div class="form-field"><label for="companyCnpj">CNPJ da empresa</label><input class="input" id="companyCnpj" inputmode="numeric" maxlength="18" placeholder="00.000.000/0000-00" value="'+esc(companyDraft.cnpj)+'" required></div>'+
  '<div class="form-field gav-company-name"><label for="companyLegalName">Razão social / nome</label><input class="input" id="companyLegalName" maxlength="180" value="'+esc(companyDraft.legalName)+'" required></div>'+
  (currentOffice()?.code==="TTM"?'<div class="form-field"><label for="companyAllocationsEnabled">Disponibilizar Alocações</label><select class="input" id="companyAllocationsEnabled"><option value="false" '+(!companyDraft.allocationsEnabled?"selected":"")+'>Não</option><option value="true" '+(companyDraft.allocationsEnabled?"selected":"")+'>Sim</option></select><small>Somente empresas que informam dias, faltas e obras/CNO.</small></div>':"")+
  '<div class="form-field gav-company-name"><label for="companyFolderId">Pasta do Google Drive</label><select class="input" id="companyFolderId" '+(!f.rootAvailable?"disabled":"")+'>'+options+'</select></div>'+
  '<div class="form-field gav-company-name"><label class="gav-company-service-option"><input type="checkbox" id="companyPayrollEnabled" '+(companyDraft.payrollEnabled?"checked":"")+'> Incluir no Controle de Processamento da Folha</label><small>Com esta opção marcada, a empresa aparecerá no Processamento após salvar. Desmarque somente se não precisar acompanhar a folha.</small></div></div>'+
  (current?.folder_label?'<p class="subtle">Pasta atualmente cadastrada: <strong>'+esc(current.folder_label)+'</strong></p>':"")+
  (folder?'<p class="subtle">Pasta selecionada: <strong>'+esc(folder.name)+'</strong>. O vínculo será conferido no Google Drive antes de salvar.</p>':"")+
  (f.error?'<p class="gav-company-warning">'+esc(f.error)+'</p>':"")+
  (f.notice?'<p class="subtle">'+esc(f.notice)+'</p>':"")+
  '<p class="subtle">Nenhum documento antigo será publicado automaticamente. Para liberar acesso ao cliente, a pasta precisa estar vinculada e os documentos revisados.</p>'+
  '<div class="admin-actions"><button class="btn btn-dark" type="submit" '+(busy?"disabled":"")+'>Salvar cadastro</button>'+
  '<button class="btn btn-line" type="button" data-do="company-reload-folders" '+(busy?"disabled":"")+'>Atualizar pastas do Drive</button>'+
  '<button class="btn btn-line" type="button" data-do="company-cancel">Cancelar</button></div></form></div>';
}
function companiesPage(){
 const sorter=(a,b)=>(a.code||"").localeCompare(b.code||"","pt-BR",{numeric:true})||a.legal_name.localeCompare(b.legal_name,"pt-BR");
 const list=officeCompanies().slice().sort(sorter);
 const inactive=companies.filter(c=>c.office_id===officeId&&!c.is_active).slice().sort(sorter);
 const folder=companyFolders.officeId===officeId?companyFolders:{loaded:false,items:[],rootAvailable:false,notice:"",error:"",lastCheckedAt:null,stale:false};
 const unmatched=folder.items.filter(x=>!x.linkedCompanyId&&!x.retired);
 let out=title("Cadastro de empresas — "+officeLabel(),"Cadastre e organize as empresas que fazem parte da carteira ativa.");
 out+='<div class="gav-company-toolbar">'+officePicker()+'<div class="admin-actions"><button class="btn btn-dark" data-do="company-new">+ Nova empresa</button>'+
  '<button class="btn btn-line" data-do="company-reload-folders">Atualizar pastas do Drive</button></div></div>';
 const when=folder.lastCheckedAt?new Date(folder.lastCheckedAt).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"ainda não realizada";
 out+='<div class="card card-pad"><strong>'+list.length+' empresa(s) ativa(s)</strong>'+
  '<p class="subtle" style="margin-top:8px"><strong>Descoberta automática do Drive: a cada 5 minutos.</strong> Última conferência: '+esc(when)+
   '. Esta tela atualiza a lista enquanto estiver aberta. Pastas novas ficam aguardando cadastro e validação do CNPJ.</p>'+
  '<p class="subtle">Desativar retira a empresa da carteira, do Processamento e da sincronização, preservando documentos e pasta no Google Drive.</p>'+
  (folder.error?'<p class="gav-company-warning">'+esc(folder.error)+'</p>':"")+
  (folder.notice?'<p class="subtle">'+esc(folder.notice)+'</p>':"")+
  (folder.loaded&&folder.rootAvailable?'<p class="subtle">'+unmatched.length+' pasta(s) disponíveis para cadastro.</p>':"")+'</div>';
 out+=companyEditorHtml();
 out+='<div class="card card-pad" style="margin-top:16px"><div class="section-title">Empresas ativas deste escritório</div>';
 out+=list.length?'<div class="file-list">'+list.map(c=>{
  const linked=links.some(l=>l.company_id===c.id&&l.is_active);
  return '<div class="file-row"><div class="file-expand"><b>'+esc((c.code?c.code+" · ":"")+c.legal_name)+'</b>'+
   '<small class="file-meta">CNPJ '+esc(fmt(c.cnpj))+' · '+(linked?"Pasta vinculada":"Sem pasta vinculada")+'</small></div>'+
   '<div class="gav-company-actions"><button class="btn btn-line btn-small" data-do="company-edit" data-val="'+esc(c.id)+'">Editar</button>'+
    '<button class="btn btn-line btn-small" data-do="pick" data-val="'+esc(c.id)+'">Documentos</button>'+
    '<button class="btn btn-line btn-small" data-do="open-company-access" data-val="'+esc(c.id)+'">Acessos</button>'+
    '<button class="btn btn-line btn-small gav-company-deactivate" data-do="company-deactivate" data-val="'+esc(c.id)+'">Desativar</button></div></div>';
 }).join("")+'</div>':'<div class="empty">Nenhuma empresa ativa neste escritório.</div>';
 out+='</div>';
 if(inactive.length){
  out+='<div class="card card-pad gav-company-archive" style="margin-top:16px"><div class="gav-company-archive-head"><div>'+
   '<strong>Empresas desativadas</strong><p class="subtle">Fora da carteira ativa e do Processamento. Documentos históricos preservados.</p></div>'+
   '<button type="button" class="btn btn-line btn-small" data-do="company-toggle-inactive">'+
   (showInactiveCompanies?"Ocultar":"Mostrar")+' desativadas ('+inactive.length+')</button></div>';
  if(showInactiveCompanies){
   out+='<div class="file-list gav-company-archive-list">'+inactive.map(c=>
    '<div class="file-row"><div class="file-expand"><b>'+esc((c.code?c.code+" · ":"")+c.legal_name)+'</b>'+
    '<small class="file-meta">CNPJ '+esc(fmt(c.cnpj))+' · Desativada</small></div>'+
    '<div class="gav-company-actions"><button class="btn btn-line btn-small" data-do="company-reactivate" data-val="'+esc(c.id)+'">Reativar empresa</button></div></div>').join("")+'</div>';
  }
  out+='</div>';
 }
 if(folder.rootAvailable&&unmatched.length){
  out+='<div class="card card-pad" style="margin-top:16px"><div class="section-title">Pastas ainda sem empresa vinculada</div>'+
   '<p class="subtle">Ao selecionar uma pasta, você precisará confirmar a razão social e o CNPJ.</p>'+
   unmatched.map(folder=>'<div class="gav-drive-row"><div class="gav-drive-firm"><strong>'+esc(folder.name)+'</strong><small>Aguardando cadastro e conferência</small></div>'+
    '<button class="btn btn-line btn-small" data-do="company-from-folder" data-val="'+esc(folder.id)+'">Cadastrar esta pasta</button></div>').join("")+'</div>';
 }
 return out;
}
async function loadProcessing(){
 if(!adminView())return;
 const office=officeId,y=processingYear,m=processingMonth;
 processingData={officeId:office,year:y,month:m,loaded:false,companies:[],total:0,concluded:0,pending:0};
 const result=await invoke("gav-processing-summary","summary",{officeId:office,year:y,month:m});
 if(office===officeId&&y===processingYear&&m===processingMonth)processingData={...result,loaded:true};
}
function processingPage(){
 const data=processingData.officeId===officeId&&processingData.year===processingYear&&processingData.month===processingMonth?
  processingData:{loaded:false,companies:[],total:0,concluded:0,pending:0,withoutMovement:0};
 const sync=data.loaded?data.driveSync:null;
 const stale=sync&&sync.autoFolders>0&&sync.staleFolders>0;
 const when=sync?.lastSyncedAt?new Date(sync.lastSyncedAt).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"sem registro";
 const warning=stale?'<div class="gav-process-sync-warning" role="alert"><div><strong>Google Drive sem atualização recente</strong>'+
  '<p>Última sincronização registrada: '+esc(when)+'. '+sync.staleFolders+' de '+sync.autoFolders+
  ' pastas automáticas estão atrasadas. O Processamento só reconhece arquivos depois da sincronização.</p></div>'+
  '<button class="btn btn-dark btn-small" type="button" data-do="google-drive">Autorizar / renovar Google Drive</button></div>':"";
 return warning+buildProcessingPage({data,officeLabel,officePicker,processingYear,processingMonth,
  filter:processingViewFilter,M,esc,fmt,title});
}
function drivePage(){
 const all=officeCompanies().filter(c=>c.is_active),linked=all.filter(c=>links.some(l=>l.company_id===c.id&&l.is_active));
 const completed=all.filter(c=>links.some(l=>l.company_id===c.id&&l.last_synced_at));
 const report=currentOffice()?.code==="TTM"?mappingReport:null;
 const reportHtml=report?'<div class="card card-pad" style="margin:16px 0"><strong>Conferência das pastas TTM</strong><p class="subtle">'
   +report.linked+' novas pastas vinculadas; '+report.already+' já estavam vinculadas.</p>'
   +(report.summary||[]).map(r=>'<div class="gav-drive-row"><span>'+esc(r.code+' · '+r.name)+'</span><small>'+esc(r.status.replaceAll("_"," "))+'</small></div>').join("")+'</div>':"";
 return `${title("Google Drive — "+officeLabel(),"Pastas verificadas por empresa, com importação segura e arquivos novos automáticos após revisão.")}${officePicker()}
 <div class="card card-pad">
 <div class="section-title">Conexão Google Drive</div>
 <p>Os documentos continuam nas pastas originais. O servidor consulta apenas empresas autorizadas.</p>
 <button class="btn btn-line" data-do="google-drive">Autorizar / renovar Google Drive</button>
 <p class="subtle" style="margin-top:10px">Credenciais: ${hasDriveSecret?"configuradas":"pendentes"}. ${esc(autoSyncLastResult)}</p>
 </div>
 <div class="card card-pad" style="margin-top:16px">
 <div class="section-title">Carteira ${esc(officeLabel())}</div>
 <p><strong>${all.length} empresas cadastradas</strong> · ${linked.length} com pasta vinculada · ${completed.length} com sincronização concluída.</p>
 ${currentOffice()?.code==="TTM"?`<p class="subtle">Somente nomes de pasta correspondentes exatamente aos cadastros serão vinculados. O histórico não é publicado automaticamente.</p><button class="btn btn-dark" data-do="ttm-expand" ${busy?"disabled":""}>Conferir e vincular pastas da TTM</button> <p class="subtle" style="margin-top:10px">A importação inicial será realizada pelo servidor, uma empresa por vez.</p>`:`<p class="subtle">As empresas deste escritório serão cadastradas e vinculadas à sua pasta própria, sem misturar arquivos com a carteira TTM.</p>`} <button class="btn btn-line" data-do="refresh-drive-status">Atualizar situação</button>
 </div>
 ${reportHtml}
 ${folderCatalogHtml()}
 <div class="card card-pad" style="margin-top:16px"><div class="section-title">Empresas e sincronização</div>
 <div class="gav-drive-table">
 ${all.map(c=>{
  const l=links.find(x=>x.company_id===c.id&&x.is_active);
  const last=syncRuns.find(x=>x.company_id===c.id);
  const success=l?.last_synced_at?{indexed_count:l.last_indexed_count,finished_at:l.last_synced_at}:syncRuns.find(x=>x.company_id===c.id&&x.state==="CONCLUIDO");
  const state=!l?"Pasta não vinculada":last?.state==="FALHOU"?"Falha: "+(last.error_safe||"verificar Drive"):success?success.indexed_count+" arquivos indexados":last?.state==="INICIADO"?"Importação em andamento":"Aguardando primeira importação";
  return `<div class="gav-drive-row"><div class="gav-drive-firm"><strong>${esc((c.code||"")+" · "+c.legal_name)}</strong><small>${esc(state)}</small>${l?`<small>${l.auto_publish_new?"Novos documentos automáticos":"Novos documentos ainda não automáticos"}</small>`:""}</div><div class="gav-drive-actions">${l?`<button class="btn btn-line btn-small" data-do="index-company" data-val="${esc(c.id)}">Sincronizar agora</button>${success?`<button class="btn btn-line btn-small" data-do="${l.auto_publish_new?"pause-company-auto":"enable-company-auto"}" data-val="${esc(c.id)}">${l.auto_publish_new?"Pausar automático":"Ativar novos automáticos"}</button>`:""}`:""}<button class="btn btn-line btn-small" data-do="pick" data-val="${esc(c.id)}">Abrir</button></div></div>`;
 }).join("")}
 </div></div>`;
}
function content(){if(view==="office-access"&&adminView())return officeAccess.page();if(officeView()&&(passwordChangeRequired||view==="security"))return officePasswordHtml();if(view==="companies"&&adminView())return companiesPage();if(clientManaged&&(passwordChangeRequired||view==="security"))return clientPasswordHtml();if(!companies.length)return title("Sem empresas autorizadas","O acesso está ativo, mas não há vínculo de empresa. Solicite liberação à GAV.");if(view==="offices"&&adminView())return officesPage();if(view==="companies"&&adminView())return companiesPage();if(view==="drive"&&adminView())return drivePage();if(view==="processing"&&adminView())return processingPage();if(view==="fs12"&&canUseFs12())return activeFs12().page();if(view==="allocations"&&canUseAllocations())return allocations?allocations.page():title("Alocações","Carregamento indisponível.");if(view==="experience"&&canUseExperience())return experience.page();if(view==="recent"||view==="category")return recent();return home()}
function toastMessage(message){
 document.querySelectorAll(".gav-toast").forEach(e=>e.remove());
 const node=document.createElement("div");
 node.className="gav-toast";node.setAttribute("role","status");node.textContent=message;
 document.body.appendChild(node);
 setTimeout(()=>{if(node.isConnected)node.remove()},4600);
}
function clearPdfCache(){
 pdfGeneration++;
 pdfInFlight.clear();
 for(const item of pdfCache.values())URL.revokeObjectURL(item.url);
 pdfCache.clear();
 previewId="";previewLoading=false;
 document.body.style.overflow="";
}
function previewMarkup(){
 if(!previewId)return "";
 const d=displayDocs().find(x=>x.id===previewId);if(!d)return "";
 const stored=pdfCache.get(selected+":"+previewId);
 const ready=stored&&!previewLoading,im=String(d.mime_type||"").startsWith("image/");
 return `<div class="gav-preview-overlay" id="gavPdfOverlay" role="dialog" aria-modal="true" aria-label="Visualização do documento"><div class="gav-preview-box"><div class="gav-preview-header"><div class="gav-preview-header-title">${esc(d.file_name)}</div><div class="gav-preview-header-actions"><button class="btn btn-dark btn-small" data-do="preview-download" data-val="${esc(d.id)}">Baixar</button>${ready?`<a class="btn btn-line btn-small" href="${esc(stored.url)}" target="_blank" rel="noopener">Abrir em outra aba</a>`:""}<button class="btn btn-line btn-small" data-do="close-preview">Fechar</button></div></div><div class="gav-preview-content">${ready?`${im?`<img src="${esc(stored.url)}" alt="${esc(d.file_name)}" style="max-width:100%;max-height:100%;object-fit:contain">`:`<iframe src="${esc(stored.url)}" title="Documento PDF original" loading="eager"></iframe>`}`:`<div class="gav-preview-pending"><strong>Carregando documento…</strong>Buscando o arquivo original no Google Drive.<div class="subtle" style="margin-top:9px">Arquivos maiores podem levar alguns instantes.</div></div>`}</div><div class="gav-preview-note">Para anexar este documento em outro sistema, use o botão <strong>Baixar</strong>.</div></div></div>`;
}
function paintPreview(){
 document.getElementById("gavPdfOverlay")?.remove();
 if(!previewId)return;
 app.insertAdjacentHTML("beforeend",previewMarkup());
 document.body.style.overflow="hidden";
 const layer=document.getElementById("gavPdfOverlay");
 if(!layer)return;
 layer.querySelectorAll("[data-do]").forEach(b=>b.addEventListener("click",handle));
 layer.addEventListener("click",e=>{if(e.target===layer)closePdf()});
}
function closePdf(){
 previewId="";previewLoading=false;
 document.getElementById("gavPdfOverlay")?.remove();
 document.body.style.overflow="";
}
async function fetchPdf(id,mode){
 const key=selected+":"+id;
 if(pdfCache.has(key)){
  const saved=pdfCache.get(key);
  pdfCache.delete(key);pdfCache.set(key,saved);
  return saved;
 }
 if(pdfInFlight.has(key))return pdfInFlight.get(key);
 const requestedCompany=selected,generation=pdfGeneration;
 const promise=(async()=>{
  const blob=await invoke("gav-drive-pdf","download",{companyId:requestedCompany,documentId:id,mode,...(role==="admin"&&googleToken?{googleToken}:{})});
  // Não permitir reutilização após troca de CNPJ, saída da conta ou expiração de sessão.
  if(generation!==pdfGeneration||requestedCompany!==selected||!role)throw Error("A sessão mudou. Reabra o documento.");
  if(!blob||!["application/pdf","image/jpeg","image/png","image/webp"].includes(blob.type))throw Error("O servidor não retornou um documento válido.");
  const item={url:URL.createObjectURL(blob),blob};
  pdfCache.set(key,item);
  while(pdfCache.size>3){
   const oldest=pdfCache.keys().next().value;
   if(oldest===key)break;
   const dropped=pdfCache.get(oldest);
   URL.revokeObjectURL(dropped.url);
   pdfCache.delete(oldest);
  }
  return item;
 })();
 pdfInFlight.set(key,promise);
 try{return await promise}
 finally{if(pdfInFlight.get(key)===promise)pdfInFlight.delete(key)}
}
async function openPdf(id){
 if(!displayDocs().some(x=>x.id===id))return;
 previewId=id;
 previewLoading=!pdfCache.has(selected+":"+id);
 paintPreview();
 if(!previewLoading)return;
 try{
  await fetchPdf(id,"preview");
  if(previewId===id){previewLoading=false;paintPreview();}
 }catch(e){
  if(previewId===id){closePdf();toastMessage("Não foi possível visualizar: "+e.message);}
 }
}
async function downloadPdf(id){
 const d=displayDocs().find(x=>x.id===id);if(!d||downloadBusy)return;
 downloadBusy=id;
 const controls=[...document.querySelectorAll('[data-do="download"],[data-do="preview-download"]')].filter(b=>b.dataset.val===id);
 controls.forEach(b=>{b.disabled=true;b.textContent="Baixando…";b.setAttribute("aria-busy","true")});
 try{
  const file=await fetchPdf(id,"download");
  const anchor=document.createElement("a");
  anchor.href=file.url;anchor.download=(d.file_name||"documento.pdf").replace(/[\\/:*?"<>|]/g,"_");
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  toastMessage("Download solicitado: "+d.file_name);
 }catch(e){toastMessage("Não foi possível baixar: "+e.message)}
 finally{
  downloadBusy="";
  controls.forEach(b=>{if(b.isConnected){b.disabled=false;b.textContent="Baixar";b.removeAttribute("aria-busy")}});
 }
}
function render(){
 app.innerHTML=officeActivationToken?officeInvitationLogin():role?shell():login();
 if(view==="allocations"&&canUseAllocations())allocations?.attach(app);
 if(view==="experience"&&canUseExperience())experience?.attach(app);
 if(view==="fs12"&&canUseFs12())activeFs12().attach(app);
 if(view==="office-access"&&adminView())officeAccess.attach(app);
 app.querySelectorAll("[data-do]").forEach(b=>b.addEventListener("click",handle));
 // Identificação Sistema GAV: grava diretamente na empresa (não na competência).
 // Só atualiza o indicador depois de confirmação do servidor.
 if(view==="processing"&&adminView()){
  app.querySelectorAll("[data-gav-payroll-id]").forEach(box=>box.addEventListener("change",async e=>{
   const input=e.currentTarget,id=input.dataset.gavPayrollId;
   const company=processingData.companies?.find(c=>c.id===id&&c.serviceKey==="FOLHA");
   const previous=company?.payrollSystemGav===true;
   const requested=input.checked;
   if(!company||busy||!processingData.loaded){input.checked=previous;return;}
   const currentOfficeId=officeId,currentYear=processingYear,currentMonth=processingMonth;
   input.disabled=true;
   try{
    const saved=await invoke("gav-processing-summary","setPayrollSystemGav",{
     companyId:id,officeId:currentOfficeId,year:currentYear,month:currentMonth,enabled:requested
    });
    if(view==="processing"&&officeId===currentOfficeId){
     const entry=processingData.companies?.find(c=>c.id===id&&c.serviceKey==="FOLHA");
     if(entry)entry.payrollSystemGav=saved.enabled===true;
     render();
     toastMessage(saved.enabled?"Empresa marcada: Sistema GAV.":"Marcação Sistema GAV desfeita.");
    }
   }catch(err){
    if(input.isConnected){input.checked=previous;input.disabled=false;}
    if(view==="processing"&&officeId===currentOfficeId)
     toastMessage("Não foi possível salvar Sistema GAV: "+(err?.message||"tente novamente."));
   }
  }));
 }
 app.querySelectorAll("[data-check-id]").forEach(b=>b.addEventListener("change",()=>{
  if(b.checked)checkedDocs.add(b.dataset.checkId);else checkedDocs.delete(b.dataset.checkId);
  refreshSelectionToolbar();
 }));
 app.querySelector("[data-check-all]")?.addEventListener("change",event=>{
  for(const d of visibleSelectionDocs()){if(event.currentTarget.checked)checkedDocs.add(d.id);else checkedDocs.delete(d.id)}
  app.querySelectorAll("[data-check-id]").forEach(b=>{b.checked=checkedDocs.has(b.dataset.checkId)});
  refreshSelectionToolbar();
 });
 app.querySelector("#clientLogin")?.addEventListener("submit",loginClient);
 app.querySelector("#officeLogin")?.addEventListener("submit",loginOffice);
 app.querySelector("#officeActivationIdentify")?.addEventListener("submit",identifyOfficeActivation);
 app.querySelector("#officeActivationPassword")?.addEventListener("submit",finishOfficeActivation);
 app.querySelector("#officePasswordForm")?.addEventListener("submit",saveOfficePassword);
 app.querySelector("#companyEditorForm")?.addEventListener("submit",saveCompanyEditor);
 for(const [field,key] of [["companyCnpj","cnpj"],["companyLegalName","legalName"],["companyCode","code"]]){
  app.querySelector("#"+field)?.addEventListener("input",e=>{companyDraft[key]=e.target.value});
 }
 app.querySelector("#companyFolderId")?.addEventListener("change",e=>{
  companyDraft.folderId=e.target.value;
  const entry=companyFolders.items.find(f=>f.id===companyDraft.folderId);
  const prefix=entry?.name.match(/^\s*(\d{1,4})(?:\s|[_.-]|$)/)?.[1];
  if(prefix&&!companyDraft.code){companyDraft.code=prefix;const code=app.querySelector("#companyCode");if(code)code.value=prefix;}
 });
 app.querySelector("#clientActivationIdentify")?.addEventListener("submit",identifyActivation);
 app.querySelector("#clientActivationPassword")?.addEventListener("submit",completeActivation);
 app.querySelector("#clientPasswordForm")?.addEventListener("submit",saveClientPassword);
 app.querySelector("#officeSelect")?.addEventListener("change",e=>changeOffice(e.target.value));
 app.querySelector("#processingMonthSelect")?.addEventListener("change",e=>{processingMonth=Number(e.target.value);saveProcessingCompetence();processingViewFilter="all";void run(loadProcessing)});
 app.querySelector("#processingYearSelect")?.addEventListener("change",e=>{processingYear=Number(e.target.value);saveProcessingCompetence();processingViewFilter="all";void run(loadProcessing)});
 app.querySelector("#companySelect")?.addEventListener("change",e=>changeCompany(e.target.value));
 app.querySelector("#clientCompanySelect")?.addEventListener("change",e=>changeCompany(e.target.value));
 app.querySelector("#yearSelect")?.addEventListener("change",e=>{resetSelection();listPage=0;year=e.target.value;render()});
 app.querySelector("#monthSelect")?.addEventListener("change",e=>{resetSelection();listPage=0;month=e.target.value;render()});
 if(previewId)paintPreview();
 refreshSelectionToolbar();
}
function beginCompanyEditor(id="",folderId=""){
 if(!adminView())return;
 const company=id?companies.find(c=>c.id===id&&c.office_id===officeId):null;
 if(id&&!company){toastMessage("Empresa não encontrada neste escritório.");return}
 companyEditId=company?.id||"";
 companySaveError="";
 const existing=companyFolders.items.find(f=>f.linkedCompanyId===companyEditId);
 const chosen=companyFolders.items.find(f=>f.id===folderId);
 const codeFromFolder=chosen?.name.match(/^\s*(\d{1,4})(?:\s|[_.-]|$)/)?.[1]||"";
 companyDraft={cnpj:company?fmt(company.cnpj):"",legalName:company?.legal_name||"",
  code:company?.code||codeFromFolder,folderId:folderId||existing?.id||"",allocationsEnabled:allocationEnabledIds.has(company?.id),
  payrollEnabled:company?companyFolders.payrollCompanyIds?.includes(company.id)===true:currentOffice()?.code==="DS CONTÁBIL"};
 companyEditorOpen=true;view="companies";
 render();
 // O formulário fica antes da relação de empresas; sem rolagem, clicar em
 // "Cadastrar esta pasta" no final da página parece não fazer nada.
 const editor=document.getElementById("gavCompanyEditor");
 if(editor){
  editor.scrollIntoView({behavior:"auto",block:"start"});
  window.requestAnimationFrame(()=>{
   if(document.getElementById("gavCompanyEditor")!==editor)return;
   const field=document.getElementById(company?"companyLegalName":"companyCnpj");
   field?.focus({preventScroll:true});
  });
 }else toastMessage("Não foi possível mostrar o formulário de cadastro.");
}
async function saveCompanyEditor(e){
 e.preventDefault();
 if(!adminView()||!companyEditorOpen||busy)return;
 const d={
  cnpj:cn(app.querySelector("#companyCnpj")?.value),
  legalName:app.querySelector("#companyLegalName")?.value?.trim()||"",
  code:app.querySelector("#companyCode")?.value?.trim()||"",
  folderId:app.querySelector("#companyFolderId")?.value||"",
  allocationsEnabled:app.querySelector("#companyAllocationsEnabled")?.value==="true",
  payrollEnabled:!!app.querySelector("#companyPayrollEnabled")?.checked
 };
 companyDraft={...d};companySaveError="";notice="";
 const failForm=(message)=>{
  companySaveError=message;busy=false;render();
  const el=document.getElementById("gavCompanySaveError");
  if(el){el.scrollIntoView({behavior:"auto",block:"center"});el.focus({preventScroll:true})}
 };
 if(d.cnpj.length!==14){failForm("Confira o CNPJ: informe os 14 números.");return}
 if(d.legalName.length<2){failForm("Preencha a razão social ou nome da empresa.");return}
 if(!d.folderId&&!companyEditId){failForm("Selecione a pasta do Google Drive antes de cadastrar a empresa.");return}
 busy=true;render();
 let committed=false,companyId="",message="";
 try{
  const result=await invoke("gav-company-admin","save",{officeId,companyId:companyEditId,...d});
  if(!result?.ok||!result?.companyId)throw Error("O servidor não confirmou o cadastro.");
  committed=true;companyId=result.companyId;
  companyEditorOpen=false;companyEditId="";companySaveError="";
  companyDraft={cnpj:"",legalName:"",code:"",folderId:"",allocationsEnabled:false,payrollEnabled:false};
  message="Empresa cadastrada com sucesso."+(result.payrollEnabled?
   " Incluída no Controle de Processamento da Folha.":" Sem controle de Folha, conforme seleção.");
  selected=companyId;view="companies";
  await bootstrap();
  await loadCompanyFolders();
  if(result.linked){
   try{
    const sync=await invoke("gav-drive-index","index",{companyId});
    message+=" Pasta vinculada. "+sync.indexed+" documento(s) conferido(s) no Drive.";
   }catch(syncError){
    message+=" Pasta vinculada, mas a importação dos documentos não terminou: "+
     (syncError?.message||"falha temporária")+
     ". Os dados cadastrais estão salvos; sincronize novamente na aba Google Drive.";
   }
  }else message+=" Pasta já vinculada ou cadastro atualizado.";
  notice=message;
 }catch(e){
  if(!committed){failForm(e?.message||"O servidor não concluiu o cadastro.");return}
  companyEditorOpen=false;view="companies";
  notice="Cadastro salvo no banco, mas a atualização da tela não terminou: "+(e?.message||"erro temporário")+
   ". Entre novamente em Empresas para conferir.";
 }finally{busy=false;render()}
}
async function changeOffice(id){
 if(role!=="admin"||!offices.some(o=>o.id===id))return;
 const keepProcessing=view==="processing"&&adminView();
 if(keepProcessing)processingViewFilter="all";
 const keepCompanies=view==="companies"&&adminView();
 const keepExperience=view==="experience"&&adminView();
 showInactiveCompanies=false;
 companyEditorOpen=false;companyEditId="";companyDraft={cnpj:"",legalName:"",code:"",folderId:"",allocationsEnabled:false};
 companyFolders={officeId:id,loaded:false,rootAvailable:false,items:[],notice:"",error:""};
 resetSelection();listPage=0;pilotTestCredential=null;previewAsClient=false;clientDocs=[];mappingReport=null;accessPanelOpen=false;accessStatus=null;clientCredential=null;
 clearPdfCache();officeId=id;
 try{sessionStorage.setItem("gav-selected-office",id)}catch(_e){}
 selected=officeCompanies()[0]?.id||"";
 view=keepProcessing?"processing":keepCompanies?"companies":keepExperience?"experience":"home";cat="";year="ALL";month="ALL";
 folderLookup={officeId:id,loaded:false,items:[],error:""};
 await run(async()=>{
  await loadDocs();
  await loadOfficeFolders();
  if(keepProcessing)await loadProcessing();
  if(keepCompanies)await loadCompanyFolders();
  if(keepExperience)await experience?.load();
 });
}
async function changeCompany(id){
 if(["admin","office"].includes(role)&&!officeCompanies().some(c=>c.id===id)){
  toastMessage("Selecione uma empresa do escritório atual.");return;
 }
 if(!companies.some(c=>c.id===id))return;
 resetSelection();listPage=0;pilotTestCredential=null;previewAsClient=false;clientDocs=[];accessPanelOpen=false;accessStatus=null;clientCredential=null;clearPdfCache();
 const keepExperience=view==="experience";
 selected=id;view=keepExperience?"experience":"home";cat="";year="ALL";month="ALL";
 if(role==="client")try{sessionStorage.setItem("gav-client-company",id)}catch(_e){}
 await run(async()=>{await loadDocs();if(keepExperience)await experience?.load()});
}
async function saveClientPassword(e){
 e.preventDefault();
 const p=app.querySelector("#newClientPass")?.value||"",confirmPass=app.querySelector("#repeatClientPass")?.value||"";
 if(p!==confirmPass){toastMessage("As senhas informadas não são iguais.");return}
 if(p.length<12||!/[a-zA-Z]/.test(p)||!/[0-9]/.test(p)){toastMessage("Use pelo menos 12 caracteres, com letras e números.");return}
 await run(async()=>{
  await api("changeClientPassword",{password:p});
  const r=await sb.auth.refreshSession();
  if(r.error)throw Error("Senha alterada. Saia e entre novamente usando a senha nova.");
  passwordChangeRequired=false;view="home";
  await bootstrap();
  toastMessage("Senha atualizada com sucesso.");
 });
}
async function openClientAccess(){
 if(!adminView()||!selected)return;
 accessPanelOpen=true;accessPanelCompany=selected;accessStatus=null;clientCredential=null;clientInvite=null;
 await run(async()=>{accessStatus=await api("clientAccessStatus",{companyId:selected})});
}
async function identifyActivation(e){
 e.preventDefault();
 const id=cn(app.querySelector("#activateCnpj")?.value);
 if(id.length!==14){notice="Informe o CNPJ completo, com 14 números.";render();return}
 await run(async()=>{
  const result=await publicActivation("inspect",{token:activationToken,cnpj:id});
  activationCompany={cnpj:result.cnpj,legalName:result.legalName};
 });
}
async function completeActivation(e){
 e.preventDefault();
 if(!activationToken||!activationCompany)return;
 const password=app.querySelector("#activatePassword")?.value||"";
 const repeat=app.querySelector("#activatePasswordRepeat")?.value||"";
 if(password!==repeat){notice="As senhas informadas não conferem.";render();return}
 if(password.length<12||password.length>128||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)){
  notice="Use uma senha com pelo menos 12 caracteres, incluindo letras e números.";render();return;
 }
 const companyCnpj=activationCompany.cnpj;
 await run(async()=>{
  await publicActivation("activate",{token:activationToken,cnpj:companyCnpj,password});
  activationToken="";activationCompany=null;
  try{sessionStorage.removeItem("gav-activation-token")}catch(_e){}
  const {error}=await sb.auth.signInWithPassword({
   email:"cliente-"+companyCnpj+"@acesso.gavsolucoescontabeis.com.br",password});
  if(error){notice="Senha criada. Faça login com seu CNPJ e a senha que acabou de cadastrar.";return}
  await bootstrap();
 });
}
async function loginOffice(e){
 e.preventDefault();
 const email=String(app.querySelector("#officeLoginEmail")?.value||"").trim().toLowerCase(),
 password=app.querySelector("#officeLoginPass")?.value||"";
 if(!email||!password){notice="Informe seu e-mail e senha.";render();return;}
 await run(async()=>{
  const {error}=await sb.auth.signInWithPassword({email,password});
  if(error)throw Error("E-mail ou senha inválidos.");
  selected="";await bootstrap();
 });
}
async function loginClient(e){e.preventDefault();const id=cn(app.querySelector("#cnpj")?.value),password=app.querySelector("#pwd")?.value;if(id.length!==14){notice="Informe um CNPJ com 14 números.";render();return}await run(async()=>{const {error}=await sb.auth.signInWithPassword({email:"cliente-"+id+"@acesso.gavsolucoescontabeis.com.br",password});if(error)throw Error("CNPJ ou senha inválidos.");selected="";try{sessionStorage.removeItem("gav-client-company")}catch(_e){}await bootstrap()})}
async function google({renewDrive=false}={}){
 const options={redirectTo:location.origin+location.pathname};
 if(renewDrive){
  options.scopes="https://www.googleapis.com/auth/drive.readonly";
  options.queryParams={access_type:"offline",prompt:"consent"};
  try{sessionStorage.setItem("gav-drive-renew-start",String(Date.now()))}catch(_e){}
 }
 const {error}=await sb.auth.signInWithOAuth({provider:"google",options});
 if(error){
  if(renewDrive)try{sessionStorage.removeItem("gav-drive-renew-start")}catch(_e){}
  showError(error);
 }
}

async function handle(e){
 const a=e.currentTarget.dataset.do,v=e.currentTarget.dataset.val;
 if(a==="office-activation-cancel"){clearOfficeActivation();notice="";await bootstrap();return;}
  if(a==="copy-process-cnpj"){
   if(!adminView()||view!=="processing")return;
   const digits=String(v||"").replace(/\D/g,"");
   if(digits.length!==14)return;
   try{
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(digits);
    else{
     const field=document.createElement("textarea");
     field.value=digits;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";
     document.body.appendChild(field);field.select();
     const copied=document.execCommand("copy");field.remove();
     if(!copied)throw Error("Cópia indisponível.");
    }
    toastMessage("CNPJ copiado: "+fmt(digits));
   }catch(_e){toastMessage("Não foi possível copiar automaticamente. Selecione o CNPJ na tela.")}
   return;
  }
  if(a==="processing-back"){
  if(!adminView()||view!=="processing")return;
  processingViewFilter="all";view="home";resetSelection();listPage=0;cat="";year="ALL";month="ALL";
  render();return;
 }
 if(a==="processing-filter"){
  if(!adminView()||view!=="processing"||!["all","ready","receipt","report","pending"].includes(v))return;
  processingViewFilter=v;render();return;
 }
 if(a==="processing-obligation"){
  if(!adminView()||view!=="processing"||busy)return;
  const kind=e.currentTarget.dataset.kind,enabled=e.currentTarget.dataset.enable==="true";
  if(!["INSS","FGTS"].includes(kind))return;
  const company=processingData.companies?.find(c=>c.id===v&&c.serviceKey==="FOLHA");
  if(!company)return;
  if(enabled&&(company.status==="SEM_MOVIMENTO"||company.evidence?.[kind==="INSS"?"darf":"fgts"])){
   toastMessage("A guia já foi localizada ou a empresa está sem movimento. Atualize a conferência.");
   return;
  }
  const label=kind==="INSS"?"DARF de INSS zerado":"FGTS sem guia",comp=M[processingMonth-1]+"/"+processingYear;
  const message=enabled?
   "Confirmar "+label+" na empresa "+company.legalName+" em "+comp+
    "?\n\nÉ somente controle administrativo para esta competência. Não comprova pagamento, recolhimento nem transmissão.":
   "Desfazer "+label+" da empresa "+company.legalName+" em "+comp+
    "?\n\nSe não houver documento, o indicador voltará a PENDENTE.";
  if(!window.confirm(message))return;
  await run(async()=>{
   await invoke("gav-processing-summary","setObligationException",{
    officeId,companyId:v,year:processingYear,month:processingMonth,
    obligation:kind,active:enabled
   });
   await loadProcessing();
   toastMessage(enabled?label+" registrado para "+comp+".":"Justificativa desfeita.");
  });
  return;
 }
 if(a==="processing-inactive"||a==="processing-resume"){
   if(!adminView()||view!=="processing"||busy)return;
   const company=processingData.companies.find(c=>c.id===v);
   if(!company||company.serviceKey!=="FOLHA")return;
   const marking=a==="processing-inactive";
   if(marking&&company.status!=="PENDENTE")return;
   if(!marking&&company.status!=="SEM_MOVIMENTO")return;
   const comp=M[processingMonth-1]+"/"+processingYear;
   const message=processingMonth===13?(marking?"Registrar SEM MOVIMENTO somente no 13º de "+processingYear+" da empresa "+company.legalName+"? A folha mensal permanece normal.":"Reativar somente o 13º de "+processingYear+"?"):marking?
    "Registrar SEM MOVIMENTO na folha de "+company.legalName+" desde "+comp+" e nas competências seguintes até reativar?\n\nÉ só controle administrativo; não transmite obrigações nem altera documentos do Google Drive.":
    "Reativar o acompanhamento da folha de "+company.legalName+" a partir de "+comp+"?\n\nO histórico de meses anteriores será mantido.";
   if(!window.confirm(message))return;
   await run(async()=>{
    await invoke("gav-processing-summary",marking?"markWithoutMovement":"resumeMovement",{
     companyId:company.id,officeId,year:processingYear,month:processingMonth
    });
    await loadProcessing();
    notice=processingMonth===13?(marking?"13º sem movimento registrado.":"13º reativado."):marking?"Sem movimento registrado desde "+comp+".":"Folha reativada desde "+comp+".";
   });
   return;
  }

 if(a==="view"){
  if(v==="processing")processingViewFilter="all";
  resetSelection();listPage=0;view=v;cat="";year=new Date().getFullYear();month="ALL";navigationHistory.length=0;
  if(v==="recent")suggestDocumentPeriod();
  if(v==="processing"&&adminView())await run(loadProcessing);
  else if(v==="fs12"&&canUseFs12())await activeFs12().load();
  else if(v==="office-access"&&adminView())await officeAccess.load();
  else if(v==="allocations"&&canUseAllocations())await run(async()=>{if(!allocations)throw Error("Módulo de alocações indisponível.");await allocations.load()});
  else if(v==="experience"&&canUseExperience())await run(async()=>{await experience.load()});
  else if(v==="companies"&&adminView())await run(()=>loadCompanyFolders({forceRefresh:true}));
  else render();return;
 }
 if(a==="company-toggle-inactive"){
  if(!adminView()||view!=="companies")return;
  showInactiveCompanies=!showInactiveCompanies;render();return;
 }
 if(a==="company-deactivate"||a==="company-reactivate"){
  if(!adminView()||view!=="companies"||busy)return;
  const company=companies.find(c=>c.id===v&&c.office_id===officeId);
  if(!company)return;
  const activate=a==="company-reactivate";
  if(company.is_active===activate){toastMessage("A empresa já está na situação escolhida.");return}
  const message=activate?
   "Reativar "+company.legal_name+" na carteira "+officeLabel()+"?\\n\\nA pasta original será conferida no Google Drive. Os logins de clientes não serão reativados automaticamente.":
   "RETIRAR "+company.legal_name+" da carteira "+officeLabel()+"?\\n\\nA empresa sairá da relação ativa e do Processamento. A sincronização da pasta será interrompida e acessos a esta empresa serão suspensos.\\n\\nNenhum documento histórico ou pasta do Google Drive será apagado.";
  if(!window.confirm(message))return;
  await run(async()=>{
   const result=await invoke("gav-company-admin",activate?"reactivate":"deactivate",{officeId,companyId:company.id});
   if(!activate&&selected===company.id)selected=officeCompanies().find(c=>c.id!==company.id)?.id||"";
   await bootstrap();
   view="companies";
   await loadCompanyFolders();
   notice=result.notice||"Situação da empresa atualizada.";
  });
  return;
 }
 if(a==="company-new"){beginCompanyEditor();if(!companyFolders.loaded)await run(loadCompanyFolders);return}
 if(a==="company-edit"){beginCompanyEditor(v);if(!companyFolders.loaded)await run(loadCompanyFolders);return}
 if(a==="company-from-folder"){
  if(!adminView())return;
  const picked=companyFolders.items.find(f=>f.id===v&&!f.linkedCompanyId&&!f.retired);
  if(!picked){
   toastMessage("Pasta não encontrada ou já vinculada. Atualize as pastas do Drive.");
   return;
  }
  beginCompanyEditor("",picked.id);
  return;
 }
 if(a==="company-cancel"){companyEditorOpen=false;companyEditId="";companySaveError="";render();return}
 if(a==="company-reload-folders"){if(adminView())await run(()=>loadCompanyFolders({forceRefresh:true}));return}
 if(a==="back"){resetSelection();listPage=0;view="home";cat="";year="ALL";month="ALL";navigationHistory.length=0;render();return}
 if(a==="cat"){resetSelection();listPage=0;navigationHistory.push({view,cat,year,month});cat=v;view="category";suggestDocumentPeriod(cat);render();return}
 if(a==="google"){await google();return}
 if(a==="google-drive"){if(adminView())await google({renewDrive:true});return}
 if(a==="logout"){await pushLogout();try{sessionStorage.removeItem("gav-selected-office");sessionStorage.removeItem("gav-client-company")}catch(_e){}resetSelection();pilotTestCredential=null;previewAsClient=false;clientDocs=[];clearPdfCache();await sb.auth.signOut();session=null;role="";googleToken="";notice="";render();return}
 if(a==="set-client-fs12"){
  if(!adminView()||!accessStatus?.active||!accessStatus.exists||accessPanelCompany!==selected)return;
  const enabled=e.currentTarget.dataset.enable==="true";
  if(!window.confirm((enabled?"Liberar":"Retirar")+" acesso FS12 para o login do CNPJ "+fmt(current()?.cnpj||"")+
   "?\n\nEsta permissão valerá somente para a empresa selecionada."))return;
  await run(async()=>{
   await api("setClientFs12",{companyId:selected,enabled});
   accessStatus=await api("clientAccessStatus",{companyId:selected});
   notice=enabled?"FS12 liberada para este login e empresa.":"FS12 bloqueada para este login e empresa.";
  });
  return;
 }
 if(a==="office-select"){await changeOffice(v);return}
 if(a==="catalog-refresh"){if(role==="admin"&&!previewAsClient)await run(loadOfficeFolders);return}
 if(a==="processing-refresh"){if(adminView())await run(loadProcessing);return}
 if(a==="pick"){await changeCompany(v);return}
 if(a==="release-history"){
  if(role!=="admin"||previewAsClient)return;
  const firm=current(),pending=docs.filter(d=>d.review_status==="PENDENTE");
  if(!firm||!pending.length)return;
  const confirmed=window.confirm("ATENÇÃO: liberar TODOS os "+pending.length+" documentos antigos pendentes de "+firm.legal_name+" para os usuários autorizados dessa empresa?\n\nFaça esta operação somente depois de conferir se a pasta não contém arquivos de outras empresas. Os arquivos bloqueados ou removidos não serão liberados.");
  if(!confirmed)return;
  await run(async()=>{
   const result=await api("releaseCompanyHistory",{companyId:selected,confirmName:firm.legal_name});
   await loadDocs();notice=result.released+" documento(s) antigos liberados para "+firm.legal_name+".";
  });
  return;
 }
 if(a==="install-app"){showInstallDialog();return}
 if(a==="activation-cancel"){
  activationToken="";activationCompany=null;notice="";
  try{sessionStorage.removeItem("gav-activation-token")}catch(_e){}
  render();return;
 }
 if(a==="activation-help"){notice="Para criar sua senha, abra o convite individual enviado pela GAV ao WhatsApp do responsável da empresa.";render();return}
 if(a==="push-toggle"){await pushToggle();return}
 if(a==="client-access"){await openClientAccess();return}
 if(a==="open-company-access"){
   if(!adminView()||!companies.some(c=>c.id===v&&c.is_active))return;
   selected=v;view="home";resetSelection();clearPdfCache();
   await run(async()=>{await loadDocs()});
   await openClientAccess();
   return;
 }
 if(a==="link-client-company"||a==="unlink-client-company"){
   if(!adminView()||!accessStatus?.exists||!accessStatus.active||accessPanelCompany!==selected||busy)return;
   const link=a==="link-client-company";
   const targetId=link?app.querySelector("#linkCompanySelect")?.value:v;
   const other=companies.find(c=>c.id===targetId&&c.is_active);
   if(!other||other.id===selected){toastMessage("Selecione uma empresa válida.");return}
   const reciprocal=link?!!app.querySelector("#linkBothLogins")?.checked:false;
   const message=link?
     "Autorizar o acesso do CNPJ "+fmt(current()?.cnpj)+" aos documentos de "+other.legal_name+"?"+
     (reciprocal?"\\n\\nOs dois CNPJs terão acesso às duas empresas.":"\\n\\nSomente o CNPJ de origem receberá o vínculo.")+
     "\\n\\nConfirma que é o mesmo responsável autorizado?":
     "Retirar o acesso do CNPJ "+fmt(current()?.cnpj)+" aos documentos de "+other.legal_name+"?"+
     "\\n\\nCaso o outro CNPJ tenha vínculo recíproco, ele pode ser revogado separadamente no cadastro daquele acesso.";
   if(!window.confirm(message))return;
   await run(async()=>{
     await api(link?"linkClientCompany":"unlinkClientCompany",{companyId:selected,targetCompanyId:other.id,reciprocal});
     accessStatus=await api("clientAccessStatus",{companyId:selected});
     notice=link?"Empresa vinculada ao acesso de "+fmt(current()?.cnpj)+".":"Vínculo retirado com sucesso.";
   });
   return;
 }
 if(a==="issue-client-invite"){
  if(!adminView()||accessPanelCompany!==selected||!accessStatus)return;
  if(!window.confirm("Gerar link individual de ativação para "+(current()?.legal_name||"empresa")+"?\n\nO convite anterior, se existir, será cancelado. Envie o novo link somente ao responsável pelo WhatsApp."))return;
  await run(async()=>{
   const response=await invoke("gav-client-invite","create",{companyId:selected});
   clientInvite={...response,companyId:selected};clientCredential=null;
  });return;
 }
 if(a==="send-client-invite-whatsapp"||a==="copy-client-invite"){
  if(!adminView()||!clientInvite||clientInvite.companyId!==selected)return;
  const msg="*GAV Soluções Contábeis* 🔐\n\nOlá! Seu acesso ao nosso Portal de Documentos está disponível.\n\n*Ativar meu acesso:*\n"+clientInvite.inviteUrl+"\n\nInforme o CNPJ da sua empresa e crie sua senha pessoal.\n\nEste convite é individual, válido por 7 dias e deve ser utilizado apenas pelo responsável autorizado.\n\n*GAV Soluções Contábeis*\nCompromisso, organização e responsabilidade.";
  if(a==="send-client-invite-whatsapp"){
   const url="https://wa.me/?text="+encodeURIComponent(msg);
   window.open(url,"_blank","noopener,noreferrer");
   toastMessage("WhatsApp aberto. Selecione o cliente e confirme o envio da mensagem.");
  }else{
   try{await navigator.clipboard.writeText(msg);toastMessage("Mensagem e link copiados. Envie somente ao responsável autorizado.")}
   catch(e){toastMessage("Não foi possível copiar automaticamente. Selecione e copie o link exibido acima.")}
  }
  return;
 }
 if(a==="close-client-access"){accessPanelOpen=false;accessStatus=null;clientCredential=null;render();return}
 if(a==="issue-client-access"){
  if(!adminView()||accessPanelCompany!==selected||!accessStatus)return;
  const wasCreated=!!accessStatus.exists;
  const message=(wasCreated?"Renovar a senha e reativar o login":"Criar acesso individual para")+" "+(current()?.legal_name||"empresa")+"?\n\nApenas a GAV receberá a senha provisória. O cliente deverá trocá-la antes de consultar documentos.";
  if(!window.confirm(message))return;
  await run(async()=>{
   const response=await api("issueClientAccess",{companyId:selected,confirmReset:wasCreated});
   clientCredential={...response,companyId:selected};
   accessStatus=await api("clientAccessStatus",{companyId:selected});
  });return;
 }
 if(a==="disable-client-access"){
  if(!adminView()||accessPanelCompany!==selected)return;
  if(!window.confirm("Suspender o login desta empresa? Documentos e cadastros serão preservados."))return;
  await run(async()=>{
   await api("disableClientAccess",{companyId:selected});
   clientCredential=null;clientInvite=null;
   accessStatus=await api("clientAccessStatus",{companyId:selected});
  });return;
 }
 if(a==="copy-client-access"){
  if(!clientCredential||clientCredential.companyId!==selected)return;
  const msg="GAV Soluções Contábeis — acesso aos documentos\nPortal: https://gavsolucoescontabeis-commits.github.io/GAV-COMPARTILHAMENTO/\nCNPJ: "+fmt(clientCredential.cnpj)+"\nSenha provisória: "+clientCredential.password+"\nNo primeiro acesso, você deverá criar sua senha definitiva.";
  try{await navigator.clipboard.writeText(msg);toastMessage("Mensagem copiada. Envie somente ao responsável, de forma privada.")}
  catch(e){toastMessage("Não foi possível copiar. Selecione os dados exibidos na tela.")}
  return;
 }
 if(a==="client-preview"){resetSelection();
  if(role!=="admin"||previewAsClient)return;
  await run(async()=>{
   const companyId=selected,visible=await loadClientPreview();
   previewFs12=null;previewFs12Company="";
   try{
    const info=await api("clientAccessStatus",{companyId});
    if(info.exists&&info.active&&info.fs12Enabled){
     previewFs12Company=companyId;previewFs12=createClientPreviewFs12(companyId);
    }
   }catch(err){notice="Não foi possível conferir a permissão do FS12: "+(err?.message||"falha desconhecida");}
   if(companyId!==selected)throw Error("A empresa mudou durante a conferência.");
   clearPdfCache();clientDocs=visible;previewAsClient=true;
   view="home";cat="";year="ALL";month="ALL";
  });
  return;
 }
 if(a==="create-company-test"){
  if(role!=="admin"||previewAsClient||!links.some(l=>l.company_id===selected&&l.is_active))return;
  if(!window.confirm("Criar ou renovar uma conta de TESTE desta empresa? Ela poderá acessar somente os documentos já publicados dessa empresa. Não compartilhe esta senha com o cliente."))return;
  await run(async()=>{pilotTestCredential=await api("createCompanyTestAccess",{companyId:selected})});
  return;
 }
 if(a==="remove-company-test"){
  if(role!=="admin"||previewAsClient||!links.some(l=>l.company_id===selected&&l.is_active))return;
  if(!window.confirm("Desativar e excluir a conta de teste desta empresa?"))return;
  await run(async()=>{await api("removeCompanyTestAccess",{companyId:selected});pilotTestCredential=null;notice="Conta temporária de teste desativada."});
  return;
 }
 if(a==="exit-preview"){resetSelection();
  clearPdfCache();previewAsClient=false;clientDocs=[];previewFs12=null;previewFs12Company="";
  view="home";cat="";year="ALL";month="ALL";render();return;
 }
 if(a==="next-doc-page"||a==="prev-doc-page"){
  const all=filtered().length,maximum=Math.max(0,Math.ceil(all/PAGE_SIZE)-1);
  resetSelection();
  listPage=Math.min(maximum,Math.max(0,listPage+(a==="next-doc-page"?1:-1)));
  render();return;
 }
 if(a==="bulk-download"){await downloadSelectedZip();return}
 if(a==="pdf"){await openPdf(v);return}
 if(a==="download"||a==="preview-download"){await downloadPdf(v);return}
 if(a==="close-preview"){closePdf();return}
 if(a==="publish-month"||a==="revoke-month"){
  if(role!=="admin")return;
  const [c,y,m]=v.split("|"),files=docs.filter(d=>d.category===c&&String(d.year)===y&&String(d.month)===m);
  const willPublish=a==="publish-month";
  const selectedFiles=files.filter(d=>willPublish?!d.published_at:!!d.published_at);
  if(!selectedFiles.length){toastMessage("Não há arquivos pendentes dessa operação.");return}
  const label=M[Number(m)-1]+"/"+y,company=current()?.legal_name||"empresa";
  if(!window.confirm((willPublish?"PUBLICAR":"REVOGAR")+" "+selectedFiles.length+" arquivo(s) da categoria "+(C.find(x=>x[0]===c)?.[1]||c)+" de "+label+" para "+company+"?\n\nConfira se todos pertencem à empresa. A liberação afetará o acesso dos clientes."))return;
  await run(async()=>{const result=await api(willPublish?"publishMonth":"revokeMonth",{companyId:selected,category:c,year:Number(y),month:Number(m)});await loadDocs();notice=result.updated+" documento(s) "+(willPublish?"publicados":"revogados")+" em "+label+"."});
  return;
 }
 if(a==="publish"){await run(async()=>{const d=docs.find(x=>x.id===v);await api(d.published_at?"unpublish":"publish",{companyId:selected,documentId:v});await loadDocs()});return}
 if(a==="link"){await run(async()=>{await api("linkPilot",{companyId:(companies.find(c=>c.cnpj==="60955798000157")||{}).id,googleToken});await bootstrap();view="drive"});return}

 if(a==="refresh-drive-status"){
  if(role!=="admin"||previewAsClient)return;
  await run(async()=>{await bootstrap();view="drive"});
  return;
 }
 if(a==="ttm-expand"){
  if(role!=="admin"||previewAsClient)return;
  if(!window.confirm("Conferir as pastas da TTM e vincular somente as empresas com nome de pasta exatamente igual ao cadastrado? Nenhum documento antigo será publicado automaticamente."))return;
  await run(async()=>{
   const report=await invoke("gav-folder-expand","linkVerified",{});
   mappingReport=report;
   await bootstrap();view="drive";
   notice=report.linked+" pasta(s) vinculada(s); "+report.already+" já vinculada(s). A importação inicial seguirá pelo servidor.";
  });
  return;
 }
 if(a==="index-company"){
  if(role!=="admin"||previewAsClient||!companies.some(c=>c.id===v)||!links.some(l=>l.company_id===v&&l.is_active))return;
  await run(async()=>{
   const result=await invoke("gav-drive-index","index",{companyId:v});
   await bootstrap();view="drive";
   notice=result.indexed+" documentos verificados, "+result.newFiles+" novos; "+result.autoPublished+" liberados automaticamente.";
  });
  return;
 }
 if(a==="enable-company-auto"||a==="pause-company-auto"){
  if(role!=="admin"||previewAsClient)return;
  const company=companies.find(c=>c.id===v),link=links.find(l=>l.company_id===v&&l.is_active);
  if(!company||!link)return;
  if(!window.confirm((a==="enable-company-auto"?"Ativar":"Pausar")+" a liberação automática de arquivos NOVOS de "+company.legal_name+"? Os documentos antigos não serão alterados."))return;
  await run(async()=>{
   await api(a==="enable-company-auto"?"activateCompanyAutoSync":"pauseCompanyAutoSync",{companyId:v});
   await bootstrap();view="drive";
   notice="Regra automática atualizada para "+company.legal_name+".";
  });
  return;
 }
 if(a==="index"){await syncPilot({interactive:true});render();return}
}
document.addEventListener("visibilitychange",()=>{
 if(!document.hidden){
  void syncPilot();void checkPortalUpdate();
  if(Date.now()-lastFolderPollAt>60*1000)void refreshCompanyFoldersInView();
 }
});
window.addEventListener("focus",()=>{void checkPortalUpdate()});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)void checkPortalUpdate()});
 window.addEventListener("online",()=>{void checkPortalUpdate()});
setInterval(()=>{void checkPortalUpdate()},4*60*1000);
setInterval(()=>{if(!document.hidden)void syncPilot()},15*60*1000);
setInterval(()=>{void refreshCompanyFoldersInView()},60*1000);
sb.auth.onAuthStateChange((event,s)=>{if(event==="TOKEN_REFRESHED"&&s)session=s;if(event==="SIGNED_OUT"){resetSelection();pilotTestCredential=null;previewAsClient=false;clientDocs=[];clearPdfCache();role="";session=null;render()}});
void checkPortalUpdate();
if(officeActivationToken)render();else await bootstrap();

import {parseReceipts,selecionarVersoes} from "./receipt-parser.js";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.76.1";
import {getDocumentProxy} from "npm:unpdf@0.12.2";
const db=createClient(Deno.env.get("SUPABASE_URL")!,(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!,{auth:{persistSession:false,autoRefreshToken:false}});
const origin="https://gavsolucoescontabeis-commits.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json"}});
const deny=(message:string,status=400):never=>{throw {message,status};};
const get=(r:any)=>{if(r.error)deny("Consulta ao Compartilhamento indisponível.",502);return r.data;};
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))).map(n=>n.toString(16).padStart(2,"0")).join("");
const active=async(id:string)=>!!get(await db.from("gav_admin_users").select("user_id").eq("user_id",id).eq("active",true).maybeSingle());
async function admin(req:Request){
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
 if(!token)deny("Entre na administração GAV.",401);
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.email?.toLowerCase()!=="gavsolucoescontabeis@gmail.com"||!user.email_confirmed_at||!user.app_metadata?.providers?.includes("google")||!await active(user.id))deny("Administração GAV não autorizada.",403);
 return user!.id;
}
async function googleToken(){
 const client=Deno.env.get("GOOGLE_OAUTH_CLIENT_ID"),secret=Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET"),refresh=get(await db.rpc("gav_read_drive_refresh"));
 if(!client||!secret||!refresh)deny("Drive não autorizado.",409);
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:client!,client_secret:secret!,refresh_token:refresh,grant_type:"refresh_token"})});
 if(!r.ok)deny("Conexão do Drive precisa ser renovada.",409);
 return (await r.json()).access_token;
}
async function info(id:string,token:string){
 const u=new URL("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(id));u.searchParams.set("fields","id,parents,trashed,mimeType,size,modifiedTime");
 const r=await fetch(u,{headers:{Authorization:"Bearer "+token}});if(!r.ok)throw Error("Metadados do documento indisponíveis.");return r.json();
}
async function readDoc(doc:any,companyId:string,access:string){
 const folder=get(await db.from("gav_drive_folders").select("drive_folder_id").eq("id",doc.drive_folder_link_id).eq("company_id",companyId).eq("is_active",true).maybeSingle());
 if(!folder)throw Error("Pasta não autorizada.");
 let node=await info(doc.drive_file_id,access);
 if(node.trashed||node.mimeType!=="application/pdf"||!node.modifiedTime||Date.parse(node.modifiedTime)!==Date.parse(doc.drive_modified_at))throw Error("Documento alterado; aguardar indexação.");
 if(!Number.isFinite(Number(node.size))||Number(node.size)>3000000)throw Error("Recibo acima do limite de leitura.");
 let parents=node.parents||[],valid=false;const seen=new Set<string>();
 for(let n=0;n<24&&parents.length;n++){if(parents.includes(folder.drive_folder_id)){valid=true;break;}const id=parents.find((x:string)=>!seen.has(x));if(!id)break;seen.add(id);node=await info(id,access);if(node.trashed)break;parents=node.parents||[];}
 if(!valid)throw Error("Documento fora da pasta vinculada.");
 const r=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(doc.drive_file_id)+"?alt=media",{headers:{Authorization:"Bearer "+access}});
 if(!r.ok)throw Error("PDF indisponível.");
 const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>3000000)throw Error("PDF acima do limite.");
 const pdf=await getDocumentProxy(bytes,{isEvalSupported:false,disableFontFace:true,useSystemFonts:false});
 try{if(pdf.numPages>10)throw Error("Recibo acima de 10 páginas.");const lines:string[]=[],visual:string[]=[];for(let n=1;n<=pdf.numPages;n++){const page=await pdf.getPage(n);const content=await page.getTextContent();const viewport=page.getViewport({scale:1});const pos:any[]=[];for(const item of content.items)if("str" in item){lines.push(String(item.str));const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);pos.push({x,y,s:String(item.str)});}pos.sort((a,b)=>a.y-b.y||a.x-b.x);const groups:any[]=[];for(const item of pos){let line=groups.at(-1);if(!line||Math.abs(line.y-item.y)>2.3){line={y:item.y,parts:[]};groups.push(line);}line.parts.push(item);}visual.push(...groups.map(line=>line.parts.sort((a:any,b:any)=>a.x-b.x).map((x:any)=>x.s).join(" ")));}return {lines,visual};}finally{await pdf.destroy();}
}

function receiptKind(name,year,month){
 const n=String(name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ").trim();
 if(month===13)return /^RECIBOS? (?:1|2)(?:[ªA°º])?\s*PARC(?:ELA)?\.?\s*13(?:[º°O])?(?:\s+SALARIO|\s+20\d{2})?\.PDF$/.test(n)?"13":"";
 if(month<1||month>12)return "";
 return new RegExp("^RECIBOS? "+String(month).padStart(2,"0")+String(year)+"\\.PDF$").test(n)?"MENSAL":"";
}

// Recibos individuais complementam o conjunto mensal. Benefícios e demais
// documentos não entram na seleção, ainda que tenham número de competência.
function namedReceipt(name,year,month){
 if(month<1||month>12)return false;
 const n=String(name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ").trim();
 if(/\b(VALE|VT|VA|ALIMENTACAO|TRANSPORTE|DCTFWEB|DIRF|FERIAS|RESCISAO|ADIANTAMENTO)\b/.test(n))return false;
 const m=String(month).padStart(2,"0"),yy=String(year);
 return new RegExp("^RECIBOS? (?:(?:[A-Z]+ )+)?"+m+"(?:"+yy+"|"+yy.slice(-2)+")(?: [A-Z]+)*\\.PDF$").test(n)&&!receiptKind(name,year,month);
}
async function device(req:Request){
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
 if(!/^gavp_[a-f0-9]{64}$/.test(token))deny("Autorize o GAV Folha no Compartilhamento.",401);
 const row=get(await db.from("gav_folha_receipt_access").select("owner_id,company_id").eq("token_hash",await hash(token)).maybeSingle());
 if(!row||!await active(row.owner_id))deny("Acesso revogado.",401);
 const company=get(await db.from("gav_companies").select("id,cnpj,legal_name,code").eq("id",row.company_id).eq("is_active",true).eq("payroll_system_gav",false).maybeSingle());
 if(!company)deny("Empresa não habilitada para importação de recibos.",403);
 return company;
}
const pilot="00097554000159";
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 try{
  if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==origin))deny("Origem não autorizada.",403);
  const b=await req.json();
  if(["authorize","revoke","authorization-status"].includes(b.action)){
   const owner_id=await admin(req);
   if(b.action==="authorization-status"){const row=get(await db.from("gav_folha_receipt_access").select("issued_at").eq("owner_id",owner_id).maybeSingle());return reply({authorized:!!row,issuedAt:row?.issued_at||null});}
   if(b.action==="revoke"){get(await db.from("gav_folha_receipt_access").delete().eq("owner_id",owner_id));return reply({ok:true});}
   const company=get(await db.from("gav_companies").select("id").eq("cnpj",pilot).eq("is_active",true).eq("payroll_system_gav",false).maybeSingle());
   if(!company)deny("Condomínio não habilitado.",409);
   const token="gavp_"+Array.from(crypto.getRandomValues(new Uint8Array(32))).map(n=>n.toString(16).padStart(2,"0")).join("");
   get(await db.from("gav_folha_receipt_access").upsert({owner_id,company_id:company.id,token_hash:await hash(token),issued_at:new Date().toISOString()},{onConflict:"owner_id"}));
   return reply({token});
  }
  const company=await device(req);
  if(b.action==="status")return reply({ok:true,cnpj:company.cnpj,empresa:company.legal_name});
  if(!["list","read"].includes(b.action))deny("Ação não autorizada.");
  if(String(b.cnpj||"")!==company.cnpj)deny("Empresa fora da autorização.",403);
  const year=Number(b.year);
  if(!Number.isInteger(year)||![2025,2026].includes(year))deny("Ano fora do piloto.");
  const all=get(await db.from("gav_documents").select("id,drive_file_id,drive_folder_link_id,file_name,relative_path,drive_modified_at,year,month").eq("company_id",company.id).eq("year",year).eq("mime_type","application/pdf").eq("category","FOLHA").eq("review_status","APROVADO").limit(2001));
  if(all.length>2000)deny("Índice acima do limite; conferir documentos.",409);
  const docs=all.filter(d=>receiptKind(d.file_name,d.year,d.month));
  if(b.action==="list")return reply({cnpj:company.cnpj,year,documents:docs.map(d=>({id:d.id,name:d.file_name,month:d.month,kind:receiptKind(d.file_name,d.year,d.month),modified:d.drive_modified_at})).sort((a,b)=>a.month-b.month||a.name.localeCompare(b.name))});
  const doc=docs.find(d=>d.id===b.id);
  if(!doc)deny("Recibo não autorizado ou não indexado.",404);
  const kind=receiptKind(doc.file_name,doc.year,doc.month);
  const access=await googleToken();
  const candidatos=kind==="MENSAL"?[doc,...all.filter(d=>d.month===doc.month&&d.id!==doc.id&&namedReceipt(d.file_name,year,d.month))]:[doc];
  if(candidatos.length>10)deny("Muitas versões dos recibos; conferir documentos.",409);
  const lotes=[],falhas=[];
  for(const d of candidatos){
   try{
    const page=await readDoc(d,company.id,access);
    let recibos;
    try{recibos=parseReceipts(page.lines,{cnpj:company.cnpj,year,month:d.month,kind});}
    catch(first){try{recibos=parseReceipts(page.visual,{cnpj:company.cnpj,year,month:d.month,kind});}
    catch(second){throw Error(String(first?.message||"estrutura não reconhecida"));}}
    lotes.push({id:d.id,name:d.file_name,modified:d.drive_modified_at,recibos});
   }catch(e){falhas.push({competencia:year+"-"+String(d.month).padStart(2,"0"),empregado:"",codigo:"",motivo:"Não foi possível ler "+d.file_name+": "+String(e?.message||"estrutura não reconhecida")});}
  }
  if(!lotes.length)deny(falhas[0]?.motivo||"Nenhum recibo legível.",422);
  const resultado=selecionarVersoes(lotes);
  resultado.ocorrencias.push(...falhas);
  return reply({cnpj:company.cnpj,year,month:doc.month,id:doc.id,name:doc.file_name,modified:doc.drive_modified_at,kind,...resultado});
 }catch(e){return reply({error:String(e?.message||"Consulta indisponível.").slice(0,200)},e?.status||502);}
});

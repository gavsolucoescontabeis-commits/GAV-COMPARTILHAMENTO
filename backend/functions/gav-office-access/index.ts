import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.76.1";

const db=createClient(Deno.env.get("SUPABASE_URL")!,
 (JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!,
 {auth:{persistSession:false,autoRefreshToken:false}});
const origin="https://gavsolucoescontabeis-commits.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const send=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
const deny=(message:string,status=400):never=>{throw {message,status};};
function ok(result:any):any{
 if(result.error){console.error("gav-office-access",result.error.code);deny("Falha no cadastro de acesso.",502);}
 return result.data;
}
function generatePassword(){
 const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#";
 const data=new Uint8Array(30);crypto.getRandomValues(data);
 return Array.from(data,x=>alphabet[x%alphabet.length]).join("");
}
const hex=(bytes:Uint8Array)=>Array.from(bytes,v=>v.toString(16).padStart(2,"0")).join("");
async function issueInvite(uid:string,email:string){
 const token=hex(crypto.getRandomValues(new Uint8Array(32)));
 const hash=hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))));
 const expiresAt=new Date(Date.now()+7*24*60*60*1000).toISOString();
 const saved=ok(await db.from("gav_office_users").update({invite_token_hash:hash,invite_expires_at:expiresAt,updated_at:new Date().toISOString()})
  .eq("user_id",uid).eq("active",true).eq("password_change_required",true).select("user_id"));
 if(saved.length!==1)deny("O usuário precisa estar ativo e aguardando ativação.",409);
 return {ok:true,email,inviteUrl:origin+"/GAV-COMPARTILHAMENTO/#convite-escritorio="+token,expiresAt};
}
async function existingUser(email:string){
 for(let p=1;p<=20;p++){
  const r=await db.auth.admin.listUsers({page:p,perPage:1000});
  if(r.error)deny("Não foi possível conferir o e-mail.",502);
  const user=r.data.users.find((u:any)=>u.email?.toLowerCase()===email);
  if(user)return user;
  if(r.data.users.length<1000)break;
 }
 return null;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 try{
  if(req.method!=="POST"||(req.headers.get("origin")&&req.headers.get("origin")!==origin))
   deny("Origem não autorizada.",403);
  const bearer=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
  const {data:{user},error}=await db.auth.getUser(bearer);
  if(error||!user)deny("Sessão inválida.",401);
  const body=await req.json(),action=String(body.action||"");
  if(action==="changePassword"){
   const member=ok(await db.from("gav_office_users").select("user_id,active,password_change_required")
    .eq("user_id",user.id).eq("active",true).maybeSingle());
   if(!member||user.app_metadata?.gav_account_kind!=="office")deny("Acesso de escritório inválido.",403);
   const password=String(body.password||"");
   if(password.length<12||password.length>128||!/[A-Za-z]/.test(password)||!/\d/.test(password))
    deny("Use uma senha de 12 a 128 caracteres, com letras e números.",400);
   const changed=await db.auth.admin.updateUserById(user.id,{password,
    app_metadata:{...user.app_metadata,gav_password_change_required:false,gav_password_changed_at:new Date().toISOString()}});
   if(changed.error)deny("Não foi possível alterar a senha.",502);
   ok(await db.from("gav_office_users").update({password_change_required:false,invite_token_hash:null,invite_expires_at:null,updated_at:new Date().toISOString()})
    .eq("user_id",user.id));
   return send({ok:true});
  }
  const admin=user.email?.toLowerCase()==="gavsolucoescontabeis@gmail.com"&&!!user.email_confirmed_at&&
   !!user.app_metadata?.providers?.includes("google")&&
   !!ok(await db.from("gav_admin_users").select("user_id").eq("user_id",user.id).eq("active",true).maybeSingle());
  if(!admin)deny("Somente a administração GAV pode gerenciar usuários.",403);
  if(action==="list"){
   const users=ok(await db.from("gav_office_users").select("user_id,office_id,email,active,can_documents,can_fs12,password_change_required,created_at,updated_at").order("email"));
   return send({users});
  }
  const officeId=String(body.officeId||"");
  if(action==="create"){
   const email=String(body.email||"").trim().toLowerCase();
   if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.includes("acesso.gavsolucoescontabeis.com.br"))
    deny("Informe o e-mail real do usuário do escritório.",400);
   const office=ok(await db.from("gav_offices").select("id,code").eq("id",officeId).maybeSingle());
   if(!office||!["TTM","DS CONTÁBIL"].includes(office.code))
    deny("Selecione TTM ou DS Contábil.",400);
   const canDocuments=body.canDocuments===true,canFs12=body.canFs12===true;
   if(!canDocuments||canFs12&&!canDocuments)deny("Ative a Central de Documentos para liberar o usuário.",400);
   if(await existingUser(email))deny("E-mail já possui uma conta. Use outro usuário ou confira o cadastro existente.",409);
   const password=generatePassword();
   const created=await db.auth.admin.createUser({email,password,email_confirm:true,
    app_metadata:{gav_account_kind:"office",gav_password_change_required:true}});
   if(created.error||!created.data.user)deny("Não foi possível criar o usuário de escritório.",502);
   const uid=created.data.user.id;
   try{
    ok(await db.from("gav_office_users").insert({user_id:uid,office_id:office.id,email,active:true,
     can_documents:canDocuments,can_fs12:canFs12,password_change_required:true,created_by:user.id}));
   }catch(e){
    await db.auth.admin.deleteUser(uid);
    throw e;
   }
   return send({...await issueInvite(uid,email),userId:uid,officeId,requiresChange:true});
  }
  const uid=String(body.userId||"");
  if(!/^[a-f0-9-]{36}$/i.test(uid))deny("Usuário inválido.",400);
  const row=ok(await db.from("gav_office_users").select("user_id,email,office_id,active").eq("user_id",uid).maybeSingle());
  if(!row)deny("Usuário não cadastrado.",404);
  if(action==="setPermissions"){
   const canDocuments=body.canDocuments===true,canFs12=body.canFs12===true;
   if(!canDocuments||canFs12&&!canDocuments)deny("A Central de Documentos é necessária para acesso ao escritório.",400);
   ok(await db.from("gav_office_users").update({can_documents:canDocuments,
    can_fs12:canFs12,updated_at:new Date().toISOString()}).eq("user_id",uid));
   return send({ok:true,canDocuments,canFs12});
  }
  if(action==="setActive"){
   if(typeof body.active!=="boolean")deny("Status inválido.",400);
   ok(await db.from("gav_office_users").update({active:body.active,...(!body.active?{invite_token_hash:null,invite_expires_at:null}:{}),updated_at:new Date().toISOString()}).eq("user_id",uid));
   return send({ok:true,active:body.active});
  }
  if(action==="resetPassword"||action==="issueInvite"){
   if(!row.active)deny("Reative o usuário antes de renovar a senha.",409);
   const current=await db.auth.admin.getUserById(uid);
   if(current.error||!current.data.user||current.data.user.app_metadata?.gav_account_kind!=="office")
    deny("Cadastro de autenticação inconsistente.",409);
   const password=generatePassword();
   const changed=await db.auth.admin.updateUserById(uid,{password,
    app_metadata:{...current.data.user.app_metadata,gav_password_change_required:true,gav_password_issued_at:new Date().toISOString()}});
   if(changed.error)deny("Não foi possível renovar o acesso.",502);
   ok(await db.from("gav_office_users").update({password_change_required:true,invite_token_hash:null,invite_expires_at:null,updated_at:new Date().toISOString()}).eq("user_id",uid));
   return send(action==="issueInvite"?await issueInvite(uid,row.email):{ok:true,email:row.email,password,requiresChange:true});
  }
  deny("Ação não permitida.",400);
 }catch(e:any){return send({error:String(e?.message||"Falha de autorização.")},e?.status||500);}
});

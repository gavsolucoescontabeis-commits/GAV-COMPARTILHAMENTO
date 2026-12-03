/* Administração individual dos logins dos escritórios TTM e DS.
   A permissão é validada no banco e no servidor, nunca neste componente. */
export function createOfficeAccess({invoke,esc,refresh,toast,offices}){
 let users=[],loading=false,error="",credential=null;
 const allowed=()=>offices().filter(o=>["TTM","DS CONTÁBIL"].includes(o.code));
 const officeName=id=>offices().find(o=>o.id===id)?.display_name||"Escritório";
 function page(){
  const opts=allowed();
  let out='<div class="gav-office-access"><div class="page-head"><div><div class="eyebrow">ADMINISTRAÇÃO GAV · PERMISSÕES INDIVIDUAIS</div>'+
   '<h1>Usuários dos escritórios</h1><p>Um login pessoal para cada usuário da TTM ou DS Contábil, com acesso somente à própria carteira.</p></div></div>'+
   '<div class="gav-access-note">Acesso por escritório: o usuário autorizado pode consultar as empresas atuais e futuras do seu escritório. Não há acesso aos demais escritórios, ao Processamento ou à administração GAV. Documentos apenas publicados; FS12 é um levantamento preliminar.</div>'+
   '<div class="card card-pad" style="margin:15px 0"><h3 class="block-title">Cadastrar um usuário</h3>'+
   '<form id="gav-office-create"><div class="gav-access-form"><label>Escritório<select class="input" id="gav-office-id" required>'+
    opts.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.display_name)+'</option>').join("")+'</select></label>'+
   '<label>E-mail individual de acesso<input class="input" id="gav-office-email" type="email" maxlength="254" autocomplete="off" required placeholder="usuario@escritorio.com.br"></label></div>'+
   '<div class="gav-access-checks"><label><input type="checkbox" id="gav-office-docs" checked> Central de Documentos</label>'+
   '<label><input type="checkbox" id="gav-office-fs12" checked> Módulo FS12</label></div>'+
   '<div class="gav-access-actions"><button type="submit" class="btn btn-dark" '+(loading?'disabled':'')+'>Cadastrar e gerar convite</button></div></form>'+
   '<p class="subtle">Gere um convite individual de uso único, válido por 7 dias. O usuário cria a própria senha. Envie pelo WhatsApp ou copie a mensagem pronta.</p></div>';
  if(error)out+='<div class="gav-access-error" role="alert">'+esc(error)+'</div>';
  if(credential?.inviteUrl)out+='<div class="gav-access-credential" role="status"><strong>Convite de acesso pronto</strong>'+
   '<p>Usuário: <strong>'+esc(credential.email)+'</strong></p><p><code style="overflow-wrap:anywhere;user-select:all">'+esc(credential.inviteUrl)+'</code></p>'+
   '<p>Válido por 7 dias, de uso único. Envie somente ao titular.</p>'+
   '<div class="gav-access-actions"><button type="button" class="btn btn-dark btn-small" data-access="send-invite">Enviar pelo WhatsApp</button>'+
   '<button type="button" class="btn btn-line btn-small" data-access="copy-invite">Copiar convite</button>'+
   '<button type="button" class="btn btn-line btn-small" data-access="dismiss">Fechar</button></div></div>';
  else if(credential)out+='<div class="gav-access-credential" role="status"><strong>Credencial criada/renovada — exibição única</strong>'+
   '<p>Usuário: <strong>'+esc(credential.email)+'</strong></p>'+
   '<p>Senha provisória: <code>'+esc(credential.password)+'</code></p>'+
   '<p>Na entrada, escolha "Acesso dos escritórios". A senha precisa ser alterada pelo próprio usuário.</p>'+
   '<button type="button" class="btn btn-line btn-small" data-access="dismiss">Ocultar senha</button></div>';
  out+='<div class="card card-pad" style="margin-top:15px"><div class="gav-access-head"><h3 class="block-title">Usuários autorizados</h3>'+
    '<button type="button" data-access="refresh" class="btn btn-line btn-small" '+(loading?'disabled':'')+'>Atualizar lista</button></div>';
  if(loading&&!users.length)out+='<p>Consultando usuários…</p>';
  if(!users.length&&!loading)out+='<p class="subtle">Nenhum login de escritório foi criado ainda.</p>';
  for(const u of users){
   const active=u.active===true;
   out+='<div class="gav-access-user"><div class="gav-access-details"><strong>'+esc(u.email)+'</strong>'+
     '<small>'+esc(officeName(u.office_id))+' · '+(active?(u.password_change_required?'Aguardando ativação':'Ativo'):'Suspenso')+'</small>'+
     '<div class="gav-access-checks"><label><input type="checkbox" data-access-fs12="'+esc(u.user_id)+'" '+
      (u.can_fs12?'checked ':'')+(!active||loading?'disabled ':'')+'> FS12 liberada</label>'+
      '<span>Documentos: '+(u.can_documents?'liberados':'bloqueados')+'</span></div></div>'+
     '<div class="gav-access-actions"><button class="btn btn-line btn-small" type="button" data-access="toggle" data-id="'+esc(u.user_id)+'" '+
     (loading?'disabled':'')+'>'+(active?'Suspender':'Reativar')+'</button>'+
     '<button class="btn btn-line btn-small" type="button" data-access="invite" data-id="'+esc(u.user_id)+'" '+
     (loading||!active?'disabled':'')+'>'+(u.password_change_required?'Gerar convite de acesso':'Renovar acesso por convite')+'</button></div></div>';
  }
  return out+'</div></div>';
 }
 async function run(fn){
  loading=true;error="";refresh();
  try{await fn()}catch(e){error=e?.message||"Não foi possível atualizar o usuário.";toast(error);}
  finally{loading=false;refresh();}
 }
 async function load(){
  // Senhas provisórias existem apenas na tela imediatamente após a criação ou renovação.
  // Ao sair e voltar ao menu, descarta qualquer credencial exibida anteriormente.
  credential=null;
  await run(async()=>{const data=await invoke("gav-office-access","list");users=data.users||[];});
 }
 function attach(root){
  root.querySelector("#gav-office-create")?.addEventListener("submit",e=>{
   e.preventDefault();
   const officeId=root.querySelector("#gav-office-id")?.value||"",
    email=root.querySelector("#gav-office-email")?.value?.trim()||"",
    canDocuments=!!root.querySelector("#gav-office-docs")?.checked,
    canFs12=!!root.querySelector("#gav-office-fs12")?.checked;
   if(!canDocuments){toast("A Central de Documentos deve estar habilitada.");return;}
   credential=null;
   void run(async()=>{
    credential=await invoke("gav-office-access","create",{officeId,email,canDocuments,canFs12});
    const listed=await invoke("gav-office-access","list");users=listed.users||[];
    toast("Acesso criado. Convite pronto para enviar.");
   });
  });
  root.querySelectorAll("[data-access]").forEach(button=>button.addEventListener("click",()=>{
   const action=button.dataset.access,id=button.dataset.id;
   if(action==="dismiss"){credential=null;refresh();return}
   if(action==="refresh"){void load();return}
   if(["send-invite","copy-invite"].includes(action)&&credential?.inviteUrl){
    const msg="*GAV Soluções Contábeis*\n\nSeu acesso individual ao portal do escritório está disponível.\n\n*Ativar meu acesso:*\n"+credential.inviteUrl+"\n\nInforme seu e-mail de acesso e crie sua senha pessoal. Convite individual de uso único, válido por 7 dias.";
    if(action==="send-invite"){window.open("https://wa.me/?text="+encodeURIComponent(msg),"_blank","noopener,noreferrer");return;}
    void navigator.clipboard.writeText(msg).then(()=>toast("Convite copiado."),()=>toast("Não foi possível copiar. Selecione o link exibido."));return;
   }
   const u=users.find(u=>u.user_id===id);
   if(!u)return;
   if(action==="toggle"){
    const next=!u.active;
    if(!window.confirm((next?"Reativar":"Suspender")+" o acesso de "+u.email+"?"))return;
    void run(async()=>{
     await invoke("gav-office-access","setActive",{userId:id,active:next});
     users=(await invoke("gav-office-access","list")).users||[];
    });return;
   }
   if(action==="invite"){
    if(!u.password_change_required&&!window.confirm("Renovar o acesso de "+u.email+"? A senha atual deixará de funcionar e o usuário deverá criar outra pelo convite."))return;
    credential=null;
    void run(async()=>{
     credential=await invoke("gav-office-access","issueInvite",{userId:id});
     toast("Convite pronto para enviar.");
     users=(await invoke("gav-office-access","list")).users||[];
    });
   }
  }));
  root.querySelectorAll("[data-access-fs12]").forEach(box=>box.addEventListener("change",e=>{
   const input=e.currentTarget,id=input.dataset.accessFs12,
    u=users.find(u=>u.user_id===id),old=!!u?.can_fs12;
   if(!u){input.checked=false;return}
   input.disabled=true;
   void run(async()=>{
    await invoke("gav-office-access","setPermissions",{userId:id,canDocuments:true,canFs12:input.checked});
    users=(await invoke("gav-office-access","list")).users||[];
   }).then(()=>{if(error){const same=root.querySelector('[data-access-fs12="'+id+'"]');if(same){same.checked=old;same.disabled=false;}}});
  }));
 }
 return {page,load,attach};
}

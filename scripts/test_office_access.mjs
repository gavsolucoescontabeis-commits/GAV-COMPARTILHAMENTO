import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ui=read("portal-office-access.js");
const portal=read("portal.js");
const api=read("backend/functions/gav-portal-api/index.ts");
const pdf=read("backend/functions/gav-drive-pdf/index.ts");
const fs12=read("backend/functions/gav-fs12/index.ts");
const management=read("backend/functions/gav-office-access/index.ts");
const {createOfficeAccess}=await import("data:text/javascript;charset=utf-8,"+encodeURIComponent(ui));
const offices=[
 {id:"fc028f62-0a92-4e99-a4c9-4253d9438ad2",code:"TTM",display_name:"TTM"},
 {id:"ed334ea6-83b5-454b-a97c-ccf0817f2c80",code:"DS CONTÁBIL",display_name:"DS CONTÁBIL"},
 {id:"2968ecd2-eaa6-4cfa-a2bd-0785e9522890",code:"REL GAV",display_name:"REL GAV"}
];
const model=createOfficeAccess({
 invoke:async(_,action)=>action==="list"?{users:[]}:{ok:true},
 esc:x=>String(x).replace(/&/g,"&amp;").replace(/"/g,"&quot;"),
 refresh:()=>{},toast:()=>{},offices:()=>offices
});
const initial=model.page();
assert.ok(initial.includes("Usuários dos escritórios"));
assert.ok(initial.includes("Central de Documentos"));
assert.ok(initial.includes("Módulo FS12"));
assert.ok(initial.includes("fc028f62-0a92-4e99-a4c9-4253d9438ad2"));
assert.ok(initial.includes("ed334ea6-83b5-454b-a97c-ccf0817f2c80"));
assert.ok(!initial.includes('value="2968ecd2-eaa6-4cfa-a2bd-0785e9522890"'),
 "Cadastro limitado à TTM e DS");
await model.load();
assert.ok(model.page().includes("Nenhum login de escritório"));
assert.ok(portal.includes('role==="office"'),"Novo perfil representado na interface");
assert.ok(portal.includes('id="officeLogin"'),"Login por e-mail para escritório");
assert.ok(portal.includes('if(["admin","office"].includes(role)&&!officeCompanies().some'),
 "Troca de empresa limitada ao escritório no navegador");
assert.ok(portal.includes('api("setClientFs12"'),"FS12 individual por login de cliente");
assert.ok(portal.includes('officeAccess.load()'),"Painel de cadastro carregável");
assert.ok(api.includes('user.app_metadata?.gav_account_kind==="office"'),"Validação de perfil vinculada ao servidor");
assert.ok(api.includes('.eq("office_id",officeMember.office_id)'),"Lista de empresas filtrada no banco");
assert.ok(api.includes('officeCompanyIds.has(companyId)'),"Acesso a documentos limitado ao escritório");
assert.ok(api.includes('q=q.eq("review_status","APROVADO")'),"Perfil de escritório vê apenas documentos publicados");
assert.ok(pdf.includes('.eq("office_id",officeMember.office_id)'),"PDF protegido por escopo de escritório");
assert.ok(pdf.includes('doc.review_status!=="APROVADO"'),"PDF não publicado permanece bloqueado");
assert.ok(fs12.includes('access.companyIds.includes(company.id)'),"FS12 para cliente limitada ao próprio CNPJ autorizado");
assert.ok(fs12.includes('c.office_id===access.officeId'),"FS12 para escritório limitada à própria carteira");
assert.ok(fs12.includes('if(!access.isAdmin)deny("A revisão fiscal'),"Sem aprovação FS12 por usuários externos");
assert.ok(management.includes('db.auth.admin.createUser'),"Cadastro usa autenticação real");
assert.ok(management.includes('if(!admin)deny('),"Somente administrador principal gerencia acesso");
assert.ok(management.includes('if(action==="setActive")'),"Revogação do acesso disponível");
console.log("Acessos: TTM/DS, login pessoal, documentos, PDF, FS12 e revogação - verificações OK.");

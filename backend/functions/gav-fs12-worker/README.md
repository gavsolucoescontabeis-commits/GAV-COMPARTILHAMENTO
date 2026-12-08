# Worker automático do FS12

O agendamento `gav-fs12-worker-1m` utiliza as credenciais já existentes no Vault do Supabase. O endpoint exige JWT e o token interno validado pelo servidor. Não há credenciais no repositório.

Uma competência/grupo por chamada; fila e lease globais mantêm uma empresa por vez. Somente empresas ativas com pasta verificada ou publicação automática são elegíveis. Documentos devem estar publicados, dentro da pasta vinculada e com a mesma revisão indexada. Uma leitura concluída não é repetida se os arquivos não mudarem; falhas transitórias podem ser retomadas. Valores fiscais conferidos em gav_fs12_monthly não são alterados. A origem da extração é AUTOMATICO, sem atribuição a usuário humano.

**Pacote de deploy:** `index.ts` desta pasta, `fs12.js`, `fs12-extract.js`, `fs12-formula.js` da raiz do repositório. Na cópia de fs12.js para o Deno, retirar apenas os parâmetros de cache `?v=...` das importações locais. Usar verify_jwt=true. A função gav-fs12 deve estar na versão correspondente e as migrações da fila e agendamento aplicadas.

Pausa operacional: desativar exclusivamente o job `gav-fs12-worker-1m` no pg_cron, sem desativar a sincronização Drive. Consultar gav_fs12_worker_queue e gav_fs12_worker_lock pelo servidor, nunca expor ao cliente.

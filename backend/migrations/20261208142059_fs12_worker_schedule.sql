
select cron.schedule('gav-fs12-worker-1m','* * * * *',$job$
 select net.http_post(
 url:='https://kiunegfjbfhvvlkxqvos.supabase.co/functions/v1/gav-fs12-worker',
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='gav_drive_autosync_anon_jwt' limit 1),'apikey',(select decrypted_secret from vault.decrypted_secrets where name='gav_drive_autosync_anon_jwt' limit 1),'x-gav-internal-token',(select decrypted_secret from vault.decrypted_secrets where name='gav_drive_autosync_token' limit 1)),
 body:='{"action":"run"}'::jsonb,timeout_milliseconds:=90000
 );
$job$);

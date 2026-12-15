create extension if not exists pg_cron;
select cron.schedule('raffles-reminder-v1','*/5 * * * *',$job$
 delete from raffles.reminder_jobs where expires<now();
 with ticket as (
 insert into raffles.reminder_jobs(id) select gen_random_uuid()
 where exists(select from raffles.reminder_state where state='Abandonado' and due<=now())
 returning id)
 select net.http_post(url:='https://sorteos.impulsasuenos.com/api/internal/raffles/cart-reminders',
 body:=jsonb_build_object('nonce',id),timeout_milliseconds:=45000) from ticket;
$job$);
select cron.schedule('raffles-journey-cleanup-v1','25 7 * * *',$job$
 delete from raffles.journey where touched<now()-interval '31 days';
 delete from raffles.reminder_carts where consent_at<now()-interval '31 days';
$job$);

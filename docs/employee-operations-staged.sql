-- Staged SQL for employee operations. Review/test in isolated database before deployment.
-- Server-only RPCs; never grant employee roles direct update on whatsapp_orders.
begin;
create table if not exists public.employee_order_actions (
 id bigint generated always as identity primary key,
 actor_id uuid not null,
 order_id uuid not null references public.whatsapp_orders(id),
 action text not null check(action in ('PREPARADO','ENTREGADO','COBRO_INFORMADO')),
 amount numeric(14,2),
 payment_method text,
 created_at timestamptz not null default now(),
 unique(order_id,action),
 check((action='COBRO_INFORMADO' and amount>0 and payment_method in ('Efectivo','Transferencia')) or (action<>'COBRO_INFORMADO' and amount is null and payment_method is null))
);
alter table public.employee_order_actions enable row level security;
revoke all on public.employee_order_actions from public,anon,authenticated;
grant select,insert on public.employee_order_actions to service_role;
grant usage,select on sequence public.employee_order_actions_id_seq to service_role;
create or replace function public.record_employee_order_action(p_actor uuid,p_order uuid,p_action text,p_amount numeric default null,p_method text default null)
returns void language plpgsql security invoker set search_path='' as $$
declare v_order public.whatsapp_orders%rowtype;
begin
 if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=p_actor and u.raw_app_meta_data->'loop_employee'='true'::jsonb and p.role::text='PUBLICO') then raise exception 'No autorizado' using errcode='42501'; end if;
 select * into v_order from public.whatsapp_orders where id=p_order and not hidden_by_admin and not hidden_by_customer for update;
 if not found or v_order.estado='CANCELADO' then raise exception 'Pedido no disponible'; end if;
 if p_action='PREPARADO' and v_order.estado='CONFIRMADO' then
  update public.whatsapp_orders set estado='PREPARADO' where id=p_order;
 elsif p_action='ENTREGADO' and v_order.estado='PREPARADO' then
  update public.whatsapp_orders set estado='ENTREGADO' where id=p_order;
 elsif p_action='COBRO_INFORMADO' and v_order.estado in ('CONFIRMADO','PREPARADO','ENTREGADO') and p_amount=v_order.total_estimated and p_amount>0 and p_method in ('Efectivo','Transferencia') then
  null; -- Separate operational report: never books a sale or touches cash/stock.
 else raise exception 'Acción no permitida o estado desactualizado'; end if;
 insert into public.employee_order_actions(actor_id,order_id,action,amount,payment_method)
 values(p_actor,p_order,p_action,p_amount,p_method);
end $$;
revoke all on function public.record_employee_order_action(uuid,uuid,text,numeric,text) from public,anon,authenticated;
grant execute on function public.record_employee_order_action(uuid,uuid,text,numeric,text) to service_role;
commit;
-- Verify auth.users visibility for service_role in a staging database, notification
-- trigger behavior on employee status transitions, and concurrent/repeated actions.

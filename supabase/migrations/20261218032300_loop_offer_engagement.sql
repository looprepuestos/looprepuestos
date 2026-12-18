create table private.loop_offer_opens (
  offer_id uuid references private.loop_offers(id) on delete cascade,
  browser_id uuid not null,
  primary key (offer_id,browser_id)
);
alter table private.loop_offer_opens enable row level security;
revoke all on private.loop_offer_opens from public,anon,authenticated;

create function public.loop_offer_open(offer_ids uuid[], browser_key uuid)
returns void language sql security definer set search_path='' as $$
 insert into private.loop_offer_opens(offer_id,browser_id)
 select distinct on (o.title,o.starts,o.ends) o.id,browser_key
 from private.loop_offers o
 where o.id=any(offer_ids) and o.enabled and browser_key is not null
   and not public.is_admin() and (o.open_to_all or public.is_mayorista_or_admin())
   and (now() at time zone 'America/Argentina/Buenos_Aires')::date between o.starts and o.ends
 order by o.title,o.starts,o.ends,o.id
 on conflict do nothing;
$$;
revoke all on function public.loop_offer_open(uuid[],uuid) from public;
grant execute on function public.loop_offer_open(uuid[],uuid) to authenticated,anon;

-- Estadísticas de campaña para el propietario. Los importes provienen de los pedidos.
create function private.loop_offer_stats(o private.loop_offers)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'visitors',(select count(distinct a.browser_id) from private.loop_offer_opens a
    join private.loop_offers f on a.offer_id=f.id
    where (f.title,f.starts,f.ends)=(o.title,o.starts,o.ends)),
 'views',(select count(*) from public.catalog_activity a where a.event_type='product_view'
    and a.product_sku=o.sku and a.created_at >= (o.starts::timestamp at time zone 'America/Argentina/Buenos_Aires')
    and a.created_at < ((o.ends+1)::timestamp at time zone 'America/Argentina/Buenos_Aires')),
 'ordered',coalesce(sum((line->>'cantidad')::int),0),
 'requested',coalesce(sum((line->>'subtotal')::numeric),0),
 'delivered',coalesce(sum((line->>'cantidad')::int) filter(where w.estado='ENTREGADO'),0),
 'revenue',coalesce(sum((line->>'subtotal')::numeric) filter(where w.estado='ENTREGADO'),0),
 'cost',(select p.precio_costo from public.products p where p.sku=o.sku))
 from public.whatsapp_orders w cross join lateral jsonb_array_elements(w.items) line
 where w.estado<>'CANCELADO' and line->>'loop_offer_id'=o.id::text and line->>'sku'=o.sku
$$;
revoke all on function private.loop_offer_stats(private.loop_offers) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.loop_offers_list(manage boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
 if manage and not public.is_admin() then
   raise insufficient_privilege;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
  'id',o.id,'sku',o.sku,'title',o.title,'price',o.price,'starts',o.starts,'ends',o.ends,
  'remaining',greatest(0,least(o.quota-o.used,p.stock_efectivo)),
  'open_to_all',o.open_to_all,'normal',private.loop_normal(p),'enabled',o.enabled,
  'stats',case when manage then private.loop_offer_stats(o) end,'quota',o.quota,'used',case when manage then o.used end
 ) order by o.starts desc, o.title,p.nombre),'[]'::jsonb)
 from private.loop_offers o left join public.products p on p.sku=o.sku

 where manage or (o.enabled and today between o.starts and o.ends and o.used<o.quota
 and (o.open_to_all or private.loop_eligible(p)) and p.publicado and p.stock_efectivo>0
 and o.price<private.loop_normal(p) and o.price>coalesce(p.precio_costo,0)));
end $function$
;

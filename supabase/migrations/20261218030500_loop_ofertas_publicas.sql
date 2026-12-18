alter table private.loop_offers add column open_to_all boolean not null default false;
update private.loop_offers set open_to_all=true where title='Especial fin de año' and starts='2026-12-18' and ends='2026-12-31' and sku in ('MOD-SAM-A04-SM-OLED-KP','MOD-SAM-A05-SM-PREMIUM','MOD-SAM-A06-SM-OLED','MOD-SAM-A03','MOD-MOT-E13-SM-KP','MOD-MOT-E20-SM-KP','MOD-MOT-E22-SM-KP','MOD-MOT-G20-SM','MOD-MOT-G13-SM-KP');
insert into private.loop_offers(sku,price,title,starts,ends,quota,open_to_all)
select sku,price,'Especial fin de año','2026-12-18','2026-12-31',10,true from
(values ('MOD-SAM-A12UNIVERSAL-SM',15900),('MOD-MOT-G15-SM',17900),('WEB-MOTOROLA-SIN-MARCO-MOTO-E32-G22-SIN-MARCO',16900)) t(sku,price);

create function private.loop_normal(p public.products) returns numeric
language plpgsql stable security definer set search_path='' as $$
begin
 if private.loop_eligible(p) then
   return (select w.precio_mayorista from public.get_wholesale_prices() w where w.sku=p.sku);
 end if;
 return least(p.precio_publico,p.precio_promocional);
end $$;
revoke all on function private.loop_normal(public.products) from public,anon,authenticated;

create or replace function public.loop_offers_list(manage boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
 if manage and not public.is_admin() then
   raise insufficient_privilege;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
  'id',o.id,'sku',o.sku,'title',o.title,'price',o.price,'starts',o.starts,'ends',o.ends,
  'remaining',greatest(0,least(o.quota-o.used,p.stock_efectivo)),
  'open_to_all',o.open_to_all,'normal',private.loop_normal(p),'enabled',o.enabled,
  'quota',case when manage then o.quota end,'used',case when manage then o.used end
 ) order by o.starts desc, o.title,p.nombre),'[]'::jsonb)
 from private.loop_offers o left join public.products p on p.sku=o.sku

 where manage or (o.enabled and today between o.starts and o.ends and o.used<o.quota
 and (o.open_to_all or private.loop_eligible(p)) and p.publicado and p.stock_efectivo>0
 and o.price<private.loop_normal(p) and o.price>coalesce(p.precio_costo,0)));
end $$;

create or replace function public.loop_offer_save(data jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 k text := data->>'sku'; oid uuid := (data->>'id')::uuid;
 a date := (data->>'starts')::date; b date := (data->>'ends')::date;
 cost int := (data->>'price')::int; active boolean := (data->>'enabled')::boolean;
 q int := (data->>'quota')::int;
begin
 if not public.is_admin() then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(k,2345));
 if active and not exists (select 1 from public.products p where p.sku=k and p.publicado

 and cost>coalesce(p.precio_costo,0) and cost<p.precio_mayorista) then
 raise exception 'Elegí un producto con precio superior al costo e inferior al mayorista.';end if;
 if active and exists(select 1 from private.loop_offers o where o.sku=k and o.id is distinct from oid
 and o.enabled and o.ends>=a and o.starts<=b) then raise exception 'Ya hay una oferta para ese modelo en esas fechas.';end if;
 if b<a or q<1 then raise exception 'Revisá las fechas y el cupo.';end if;
 if oid is null then
 insert into private.loop_offers(sku,title,price,starts,ends,quota,enabled,open_to_all)
 values(k,trim(data->>'title'),cost,a,b,q,active,coalesce((data->>'open_to_all')::boolean,false));
 else
 update private.loop_offers set title=trim(data->>'title'),price=cost,starts=a,ends=b,quota=q,enabled=active,open_to_all=coalesce((data->>'open_to_all')::boolean,open_to_all)
 where id=oid and sku=k and used<=q;
 if not found then raise exception 'Revisá el cupo ya utilizado y actualizá la lista.';end if;
 end if;
end $$;
grant execute on function public.loop_offers_list(boolean) to anon;

create or replace function private.loop_order_quota() returns trigger language plpgsql security definer set search_path='' as $$
declare
 d date := (clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date;
 item jsonb; prev jsonb := '[]'; next_items jsonb := '[]'; n int; o private.loop_offers%rowtype;
begin
 if tg_op <> 'INSERT' and old.estado <> 'CANCELADO' then prev:=old.items; end if;
 if tg_op <> 'DELETE' and new.estado <> 'CANCELADO' then next_items:=new.items; end if;
 if prev=next_items then return null; end if;
 if tg_op='INSERT' then
   if exists(select 1 from jsonb_array_elements(next_items) j where j ? 'loop_offer_id') then

     perform 1 from public.products p where p.sku in (select j->>'sku' from jsonb_array_elements(next_items) j where j ? 'loop_offer_id') order by p.sku for update;
     if exists(select 1 from public.products p join jsonb_array_elements(next_items) j on j->>'sku'=p.sku
       group by p.sku,p.stock_efectivo having bool_or(j ? 'loop_offer_id') and sum((j->>'cantidad')::integer)>p.stock_efectivo)
       then raise exception 'Stock insuficiente.' using errcode='PT409';end if;
   end if;
   for item in select value from jsonb_array_elements(next_items) order by value->>'sku' loop
    if not (item ? 'loop_offer_id') then
      if exists(select 1 from private.loop_offers x join public.products p on p.sku=x.sku
        where x.sku=item->>'sku' and (item->>'precio_unitario')::numeric < private.loop_normal(p))
      then raise exception 'Actualizá la oferta.' using errcode='PT409';end if;
      continue;
    end if;
    select * into o from private.loop_offers x where x.id=(item->>'loop_offer_id')::uuid
      and x.sku=item->>'sku' for update;
    if not found then raise exception 'Oferta inválida.' using errcode='PT409';end if;
    n:=(item->>'cantidad')::int;
    if auth.uid() is distinct from new.user_id
      or not o.enabled or d not between o.starts and o.ends or n is null or n<1 or n+o.used>o.quota
      or o.price is distinct from (item->>'precio_unitario')::numeric
      or o.price*n is distinct from (item->>'subtotal')::numeric
      or not exists(select 1 from public.products p
        where p.sku=o.sku and p.publicado and (o.open_to_all or private.loop_eligible(p))
        and o.price<private.loop_normal(p) and o.price>coalesce(p.precio_costo,0) and p.stock_efectivo>=n)
      then raise exception 'Revisá precio y cupo de Loop Ofertas.' using errcode='PT409'; end if;
    update private.loop_offers set used=used+n where id=o.id;
   end loop;
   if exists(select 1 from jsonb_array_elements(next_items) j where j ? 'loop_offer_id') and
     new.total_estimated is distinct from (select sum((j->>'subtotal')::numeric) from jsonb_array_elements(next_items) j)
     then raise exception 'Revisá el total.' using errcode='PT409'; end if;
 else
   for o in select * from private.loop_offers x where x.id::text in (
    select j->>'loop_offer_id' from jsonb_array_elements(prev||next_items) j
   ) order by x.sku for update loop
    select coalesce(sum((j->>'cantidad')::int),0) into n from jsonb_array_elements(next_items) j where j->>'loop_offer_id'=o.id::text;
    n:=n-(select coalesce(sum((j->>'cantidad')::int),0) from jsonb_array_elements(prev) j where j->>'loop_offer_id'=o.id::text);
    if n>0 and (not o.enabled or d not between o.starts and o.ends or o.used+n>o.quota) then
     raise exception 'Oferta agotada o vencida.' using errcode='PT409';end if;
    if n<>0 then update private.loop_offers set used=used+n where id=o.id;end if;
   end loop;
 end if;
 return null;
end $$;
revoke all on function private.loop_order_quota() from public,anon,authenticated;

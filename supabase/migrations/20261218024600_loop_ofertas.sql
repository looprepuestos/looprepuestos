create table private.loop_offers (
 id uuid primary key default gen_random_uuid(),
 sku text not null,
 title text not null check(length(trim(title)) between 1 and 64),
 price int not null check(price > 0),
 starts date not null, ends date not null check(ends >= starts),
 quota int not null check(quota between 1 and 100000),
 used int not null default 0 check(used between 0 and quota),
 enabled boolean not null default true
);
alter table private.loop_offers enable row level security;
revoke all on private.loop_offers from public, anon, authenticated;
create index loop_offer_sku on private.loop_offers(sku);
insert into private.loop_offers(sku,price,title,starts,ends,quota)
select sku,price,'Especial fin de año','2026-12-18','2026-12-31',10
from (values ('MOD-SAM-A04-SM-OLED-KP',13900),
('MOD-SAM-A05-SM-PREMIUM',14900),
('MOD-SAM-A06-SM-OLED',16900),
('MOD-SAM-A03',15900),
('MOD-MOT-E13-SM-KP',15900),
('MOD-MOT-E20-SM-KP',15900),
('MOD-MOT-E22-SM-KP',15900),
('MOD-MOT-G20-SM',14900),
('MOD-MOT-G13-SM-KP',15900)) t(sku,price);

create function private.loop_eligible(p public.products) returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_mayorista_or_admin() and not exists (
 select 1 from public.wholesale_category_exceptions e where e.user_id=auth.uid()
 and e.blocked and (
 (e.category='iphone' and (lower(trim(coalesce(p.marca,'')))='iphone' or lower(coalesce(p.nombre,'')) like '%iphone%' or lower(coalesce(p.nombre,'')) ~ '(^|[^a-z])iph([ .-]|[0-9])'))
 or (e.category='ampsentrix' and lower(trim(coalesce(p.marca,'')))='ampsentrix')
 or (e.category='samsung' and lower(trim(coalesce(p.marca,'')))='samsung')
 or (e.category='motorola' and lower(trim(coalesce(p.marca,'')))='motorola')
 or (e.category='xiaomi' and lower(trim(coalesce(p.marca,'')))='xiaomi')
 or (e.category='herramientas' and lower(coalesce(p.tipo,'')) like '%herramient%')
 or (e.category='otros' and lower(trim(coalesce(p.marca,''))) not in ('iphone','ampsentrix','samsung','motorola','xiaomi') and lower(coalesce(p.tipo,'')) not like '%herramient%')
 ))
$$;
revoke all on function private.loop_eligible(public.products) from public, anon, authenticated;

create function public.loop_offers_list(manage boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
 if not public.is_mayorista_or_admin() or (manage and not public.is_admin()) then
   raise insufficient_privilege;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
  'id',o.id,'sku',o.sku,'title',o.title,'price',o.price,'starts',o.starts,'ends',o.ends,
  'remaining',greatest(0,least(o.quota-o.used,p.stock_efectivo)),
  'normal',w.precio_mayorista,'enabled',o.enabled,
  'quota',case when manage then o.quota end,'used',case when manage then o.used end
 ) order by o.starts desc, o.title,p.nombre),'[]'::jsonb)
 from private.loop_offers o left join public.products p on p.sku=o.sku
 left join public.get_wholesale_prices() w on w.sku=o.sku
 where manage or (o.enabled and today between o.starts and o.ends and o.used<o.quota
 and private.loop_eligible(p) and p.publicado and p.stock_efectivo>0
 and o.price<w.precio_mayorista and o.price>coalesce(p.precio_costo,0)));
end $$;

create function public.loop_offer_save(data jsonb) returns void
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
 insert into private.loop_offers(sku,title,price,starts,ends,quota,enabled)
 values(k,trim(data->>'title'),cost,a,b,q,active);
 else
 update private.loop_offers set title=trim(data->>'title'),price=cost,starts=a,ends=b,quota=q,enabled=active
 where id=oid and sku=k and used<=q;
 if not found then raise exception 'Revisá el cupo ya utilizado y actualizá la lista.';end if;
 end if;
end $$;
revoke all on function public.loop_offers_list(boolean), public.loop_offer_save(jsonb) from public,anon;
grant execute on function public.loop_offers_list(boolean), public.loop_offer_save(jsonb) to authenticated;

-- Los pedidos conservan el precio original. Solo se libera cupo por bajas o cancelaciones.
create function private.loop_order_quota() returns trigger language plpgsql security definer set search_path='' as $$
declare
 d date := (clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date;
 item jsonb; prev jsonb := '[]'; next_items jsonb := '[]'; n int; o private.loop_offers%rowtype;
begin
 if tg_op <> 'INSERT' and old.estado <> 'CANCELADO' then prev:=old.items; end if;
 if tg_op <> 'DELETE' and new.estado <> 'CANCELADO' then next_items:=new.items; end if;
 if prev=next_items then return null; end if;
 if tg_op='INSERT' then
   if exists(select 1 from jsonb_array_elements(next_items) j where j ? 'loop_offer_id') then
     if not public.is_mayorista_or_admin() then raise exception 'Solo mayoristas.' using errcode='PT409';end if;
     perform 1 from public.products p where p.sku in (select j->>'sku' from jsonb_array_elements(next_items) j where j ? 'loop_offer_id') order by p.sku for update;
     if exists(select 1 from public.products p join jsonb_array_elements(next_items) j on j->>'sku'=p.sku
       group by p.sku,p.stock_efectivo having bool_or(j ? 'loop_offer_id') and sum((j->>'cantidad')::integer)>p.stock_efectivo)
       then raise exception 'Stock insuficiente.' using errcode='PT409';end if;
   end if;
   for item in select value from jsonb_array_elements(next_items) order by value->>'sku' loop
    if not (item ? 'loop_offer_id') then
      if exists(select 1 from private.loop_offers x join public.products p on p.sku=x.sku
        where x.sku=item->>'sku' and (item->>'precio_unitario')::numeric < least(p.precio_publico, p.precio_mayorista, p.precio_promocional)
        and (not public.is_mayorista_or_admin() or not exists (
          select 1 from public.get_wholesale_prices() w where w.sku=p.sku and w.precio_mayorista=(item->>'precio_unitario')::numeric)))
      then raise exception 'Actualizá la oferta.' using errcode='PT409';end if;
      continue;
    end if;
    select * into o from private.loop_offers x where x.id=(item->>'loop_offer_id')::uuid
      and x.sku=item->>'sku' for update;
    if not found then raise exception 'Oferta inválida.' using errcode='PT409';end if;
    n:=(item->>'cantidad')::int;
    if auth.uid() is null or auth.uid() is distinct from new.user_id
      or not o.enabled or d not between o.starts and o.ends or n is null or n<1 or n+o.used>o.quota
      or o.price is distinct from (item->>'precio_unitario')::numeric
      or o.price*n is distinct from (item->>'subtotal')::numeric
      or not exists(select 1 from public.products p join public.get_wholesale_prices() w on w.sku=p.sku
        where p.sku=o.sku and p.publicado and private.loop_eligible(p)
        and o.price<w.precio_mayorista and o.price>coalesce(p.precio_costo,0) and p.stock_efectivo>=n)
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
create trigger loop_order_quota after insert or delete or update of items,estado on public.whatsapp_orders
 for each row execute function private.loop_order_quota();
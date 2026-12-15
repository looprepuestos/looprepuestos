"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { formatARS } from "@/lib/format";

type P = { sku: string; name: string; publicPrice: number; wholesale: number | null; cost: number | null; stock: number; price: number | null; active: boolean; published: boolean };

export function AdminOffers({ session }: { session: Session }) {
  const router = useRouter();
  const [products, setProducts] = useState<P[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<P | null>(null);
  const [price, setPrice] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const token = session.access_token;
  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/offers", { headers: { Authorization: "Bearer " + token }, cache: "no-store" })
      .then(async response => { const data = await response.json(); if (!response.ok) throw Error(data.error); if (!cancelled) setProducts(data.products ?? []); })
      .catch(() => { if (!cancelled) setMessage("No se pudo cargar LOOP OFERTAS."); });
    return () => { cancelled = true; };
  }, [token]);
  const matches = useMemo(() => query.trim().length < 2 ? [] : products.filter(p => (p.name + " " + p.sku).toLowerCase().includes(query.trim().toLowerCase())).slice(0, 12), [products, query]);
  function choose(p: P) { setSelected(p); setPrice(p.price === null ? "" : String(p.price)); setQuery(""); setMessage(""); }
  async function save(next: number | null) {
    if (!selected || working) return;
    if (!window.confirm(next === null ? "¿Desactivar esta oferta?" : "¿Guardar y publicar esta oferta?")) return;
    setWorking(true); setMessage("");
    try {
      const res = await fetch("/api/admin/offers", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ sku: selected.sku, price: next }) });
      const data = await res.json();
      if (data.sheetUpdated) {
        const updated = { ...selected, price: next, active: next !== null };
        setProducts(old => old.map(p => p.sku === updated.sku ? updated : p));
        setSelected(updated); setPrice(next === null ? "" : String(next));
      }
      if (!res.ok) { setMessage(data.error ?? "No se pudo guardar."); return; }
      setMessage(next === null ? "Oferta desactivada." : "Oferta guardada y sincronizada.");
      router.refresh();
    } catch { setMessage("No se pudo confirmar el resultado. Revisá la planilla antes de repetir."); }
    finally { setWorking(false); }
  }
  const amount = Number(price);
  const valid = selected && Number.isInteger(amount) && amount > 0 && selected.cost !== null && amount > selected.cost && amount < selected.publicPrice && (selected.wholesale === null || amount <= selected.wholesale) && selected.published && selected.stock > 0;
  return <section className="mb-5 space-y-4 rounded-xl border border-borde p-4">
    <div><h3 className="text-base font-black text-texto">LOOP OFERTAS</h3><p className="mt-1 text-xs text-texto-suave">Activá o desactivá precios especiales sin modificar los precios habituales. Control manual en esta versión.</p></div>
    <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar producto o SKU…" className="h-11 w-full rounded-xl border border-borde-fuerte px-3 text-sm" />
    {matches.map(p => <button type="button" key={p.sku} onClick={() => choose(p)} className="block w-full rounded-lg border border-borde p-2 text-left text-xs font-bold">{p.name} · {p.sku} · Stock {p.stock}</button>)}
    {selected && <div className="space-y-3 rounded-xl border border-acero bg-fondo-2 p-3">
      <p className="text-sm font-black">{selected.name}</p>
      <p className="text-xs text-texto-suave">Stock {selected.stock} · Público {formatARS(selected.publicPrice)} · Mayorista {selected.wholesale === null ? "—" : formatARS(selected.wholesale)} · Costo {selected.cost === null ? "—" : formatARS(selected.cost)}</p>
      <label className="block text-xs font-bold">Precio de oferta<input type="number" min="1" step="1" value={price} onChange={e => setPrice(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-borde-fuerte px-3 text-sm"/></label>
      {selected.cost !== null && amount > 0 && <p className="text-xs">Margen bruto: {((amount-selected.cost)/amount*100).toFixed(1)}%</p>}
      <div className="flex gap-2"><button type="button" disabled={!valid || working} onClick={() => void save(amount)} className="flex-1 rounded-lg bg-texto px-3 py-3 text-xs font-black text-white disabled:opacity-40">Activar oferta</button><button type="button" disabled={!selected.active || working} onClick={() => void save(null)} className="flex-1 rounded-lg border border-borde-fuerte bg-white px-3 py-3 text-xs font-black disabled:opacity-40">Desactivar</button></div>
    </div>}
    {message && <p role="status" className="text-xs font-bold text-texto">{message}</p>}
    <p className="text-xs font-black uppercase text-texto-suave">Ofertas activas</p>
    {products.filter(p => p.active).map(p => <button type="button" key={p.sku} onClick={() => choose(p)} className="flex w-full justify-between gap-2 rounded-lg border border-borde p-3 text-left text-xs font-bold"><span>{p.name}</span><span>{p.price === null ? "—" : formatARS(p.price)}</span></button>)}
  </section>;
}

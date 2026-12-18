"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth/AuthContext";
import type { Offer } from "@/lib/auth/useOffers";
import { shortDate } from "@/lib/auth/useOffers";
import type { PublicProduct } from "@/types/product";
import { OfferPerformance } from "./OfferPerformance";
import { formatARS } from "@/lib/format";

export function OfferManager({
  products,
}: {
  products: ReadonlyArray<PublicProduct>;
}) {
  const { manageOffers, wholesalePrices } = useAuth();
  const [rows, setRows] = useState<Offer[]>([]);
  const [edit, setEdit] = useState<Partial<Offer> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let live = true;
    manageOffers()
      .then((r) => {
        if (live) setRows(r);
      })
      .catch(() => setMsg("No se pudieron leer las ofertas."));
    return () => {
      live = false;
    };
  }, [manageOffers]);
  const choices = products
    .filter((p) => !p.variants.length && wholesalePrices.has(p.sku))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date());
  async function save(o: Partial<Offer>) {
    setBusy(true);
    setMsg("");
    try {
      setRows(await manageOffers(o));
      setEdit(null);
      setMsg("Oferta guardada.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Revisá los datos.");
    } finally {
      setBusy(false);
    }
  }
  const field =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm";
  const btn =
    "rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 font-bold text-orange-900 disabled:opacity-50";
  return (
    <section id="loop-admin-top" className="space-y-3 text-sm text-slate-900">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-black">Loop Ofertas</h3>
        <button
          disabled={busy}
          className={btn}
          onClick={() => {
            setMsg("");
            setEdit({
              starts: today,
              ends: today,
              quota: 10,
              title: "Loop Ofertas",
              enabled: true,
              open_to_all: true,
            });
          }}
        >
          + Crear oferta
        </button>
      </div>
      <p>
        Elegí el público de cada oferta. Fechas inclusive, hora argentina. Cada
        pedido web consume cupo y cada cancelación lo devuelve.
      </p>
      {msg && (
        <p role="status" className="rounded bg-amber-50 p-2">
          {msg}
        </p>
      )}
      {!edit && (
        <OfferPerformance
          rows={rows}
          products={products}
          refresh={async () => {
            try {
              setRows(await manageOffers());
              setMsg("");
            } catch {
              setMsg("No se pudo actualizar el informe.");
            }
          }}
        />
      )}
      {edit && (
        <form
          className="space-y-3 rounded-xl border border-orange-300 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save(edit);
          }}
        >
          <label className="block">
            Campaña
            <input
              required
              maxLength={64}
              className={field}
              value={edit.title}
              onChange={(e) => setEdit({ ...edit, title: e.target.value })}
            />
          </label>
          <label className="block">
            Producto
            <select
              required
              className={field}
              disabled={!!edit.id}
              value={edit.sku ?? ""}
              onChange={(e) => setEdit({ ...edit, sku: e.target.value })}
            >
              <option value="">Elegir producto</option>
              {choices.map((p) => (
                <option key={p.sku} value={p.sku}>
                  {p.nombre} · {p.sku}
                </option>
              ))}
            </select>
          </label>
          {edit.sku && (
            <p>
              Mayorista habitual {formatARS(wholesalePrices.get(edit.sku) ?? 0)}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label>
              Precio de oferta ($)
              <input
                type="number"
                required
                min={1}
                className={field}
                value={edit.price ?? ""}
                onChange={(e) =>
                  setEdit({ ...edit, price: Number(e.target.value) })
                }
              />
            </label>
            <label>
              Cupo total
              <input
                type="number"
                min={Math.max(1, edit.used ?? 0)}
                max={100000}
                required
                className={field}
                value={edit.quota}
                onChange={(e) =>
                  setEdit({ ...edit, quota: Number(e.target.value) })
                }
              />
            </label>
            <label>
              Desde
              <input
                className={field}
                type="date"
                required
                value={edit.starts}
                onChange={(e) => setEdit({ ...edit, starts: e.target.value })}
              />
            </label>
            <label>
              Hasta
              <input
                className={field}
                type="date"
                required
                min={edit.starts}
                value={edit.ends}
                onChange={(e) => setEdit({ ...edit, ends: e.target.value })}
              />
            </label>
          </div>
          <label className="block">
            <input
              type="checkbox"
              checked={edit.enabled}
              onChange={(e) => setEdit({ ...edit, enabled: e.target.checked })}
            />{" "}
            Habilitada
          </label>
          <label className="block">
            <input
              type="checkbox"
              checked={!!edit.open_to_all}
              onChange={(e) =>
                setEdit({ ...edit, open_to_all: e.target.checked })
              }
            />{" "}
            Disponible para todos, incluso sin cuenta
          </label>
          <button disabled={busy} className={btn}>
            Guardar
          </button>{" "}
          <button type="button" onClick={() => setEdit(null)}>
            Cancelar
          </button>
        </form>
      )}
      {rows.map((o) => (
        <article key={o.id} className="rounded-xl border border-slate-200 p-3">
          <p className="font-bold">
            {products.find((p) => p.sku === o.sku)?.nombre ?? o.sku} ·{" "}
            {formatARS(o.price)}
          </p>
          <p>
            {o.title} · {shortDate(o.starts)} al {shortDate(o.ends)} ·{" "}
            {!o.enabled
              ? "Pausada"
              : today < o.starts
                ? "Programada"
                : today > o.ends
                  ? "Finalizada"
                  : o.remaining === 0
                    ? "Agotada"
                    : "Activa"}
          </p>
          <p className="mb-2">
            {o.open_to_all ? "Pública" : "Solo mayoristas"} · Cupo utilizado{" "}
            {o.used} de {o.quota}
          </p>
          <button
            className={btn}
            disabled={busy}
            onClick={() => {
              setEdit(o);
              setMsg("");
              document.getElementById("loop-admin-top")?.scrollIntoView();
            }}
          >
            Editar
          </button>{" "}
          <button
            disabled={busy}
            className={btn}
            onClick={() => void save({ ...o, enabled: !o.enabled })}
          >
            {o.enabled ? "Pausar" : "Activar"}
          </button>
        </article>
      ))}
    </section>
  );
}

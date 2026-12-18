"use client";
import { useState } from "react";
import type { PublicProduct } from "@/types/product";
import type { Offer } from "@/lib/auth/useOffers";
import { formatARS } from "@/lib/format";
import { shortDate } from "@/lib/auth/useOffers";

const campaign = (o: Offer) => JSON.stringify([o.title, o.starts, o.ends]);
export function OfferPerformance({
  rows,
  products,
  refresh,
}: {
  rows: Offer[];
  products: ReadonlyArray<PublicProduct>;
  refresh: () => Promise<void>;
}) {
  const [selection, setSelection] = useState("");
  const [loading, setLoading] = useState(false);
  const campaigns = new Map(rows.map((o) => [campaign(o), o]));
  const first = campaigns.get(selection) ?? rows[0];
  if (!first || !first.stats) return null;
  const group = rows.filter((o) => campaign(o) === campaign(first));
  const sum = (f: (o: Offer) => number) => group.reduce((s, o) => s + f(o), 0);
  const used = sum((o) => o.used),
    quota = sum((o) => o.quota);
  const gross = group.some((o) => o.stats?.delivered && o.stats.cost == null)
    ? null
    : sum(
        (o) =>
          Number(o.stats?.revenue ?? 0) -
          (o.stats?.delivered ?? 0) * Number(o.stats?.cost ?? 0),
      );
  const ranking = [...group].sort(
    (a, b) => (b.stats?.views ?? 0) - (a.stats?.views ?? 0) || b.used - a.used,
  );
  const metrics = [
    ["Visitantes únicos", first.stats.visitors],
    ["Unidades pedidas", sum((o) => o.stats?.ordered ?? 0)],
    ["Importe pedido", formatARS(sum((o) => Number(o.stats?.requested ?? 0)))],
    ["Unidades entregadas", sum((o) => o.stats?.delivered ?? 0)],
    ["Ventas entregadas", formatARS(sum((o) => Number(o.stats?.revenue ?? 0)))],
    [
      "Ganancia bruta estimada",
      gross == null ? "Falta costo" : formatARS(gross),
    ],
  ];
  return (
    <div className="rounded-2xl bg-slate-950 p-4 text-white">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold">Rendimiento de campaña</h4>
        <button
          disabled={loading}
          onClick={async () => {
            setLoading(true);
            try {
              await refresh();
            } finally {
              setLoading(false);
            }
          }}
          className="rounded-lg border border-slate-500 px-2 py-1.5 text-xs"
        >
          {loading ? "Actualizando…" : "Actualizar"}
        </button>
      </div>
      <select
        aria-label="Campaña"
        value={campaign(first)}
        onChange={(e) => setSelection(e.target.value)}
        className="mb-4 w-full rounded-lg bg-slate-800 p-2 text-white"
      >
        {[...campaigns].map(([id, o]) => (
          <option key={id} value={id}>
            {o.title} · {shortDate(o.starts)} al {shortDate(o.ends)}/
            {o.ends.slice(0, 4)}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        {metrics.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-slate-800 p-2.5">
            <span className="block text-xs text-slate-200">{k}</span>
            <strong className="text-base tabular-nums">{v}</strong>
          </div>
        ))}
      </div>
      <p className="mt-4 font-bold">
        Cupo utilizado · {used} de {quota} ({Math.round((100 * used) / quota)}%)
      </p>
      <div className="my-2 h-2 overflow-hidden rounded-full bg-slate-700">
        <div
          className="h-full bg-orange-400"
          style={{ width: (100 * used) / quota + "%" }}
        />
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-300">
        Visitantes por navegador que abrió las ofertas desde que se habilitó la
        medición. Pedidos web sin cancelados. Ganancia sobre entregas con costos
        actuales, antes de gastos.
      </p>
      <details className="mt-3 border-t border-slate-600 pt-3" open>
        <summary className="cursor-pointer font-bold">
          Visitas a fichas por modelo
        </summary>
        <p className="my-2 text-xs text-slate-300">
          Desde todo el catálogo durante las fechas de la campaña.
        </p>
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              <th>Modelo</th>
              <th className="text-right">Visitas</th>
              <th className="text-right">Uds. pedidas</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((o) => (
              <tr key={o.id} className="border-t border-slate-700">
                <td className="py-2 pr-1">
                  {products.find((p) => p.sku === o.sku)?.nombre ?? o.sku}
                </td>
                <td className="text-right text-orange-200">
                  {o.stats?.views ?? 0}
                </td>
                <td className="text-right">{o.stats?.ordered ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

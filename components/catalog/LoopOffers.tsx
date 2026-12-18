"use client";
import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/lib/auth/AuthContext";
import { shortDate } from "@/lib/auth/useOffers";
import type { PublicProduct } from "@/types/product";
import { ProductCard } from "./ProductCard";
export function OfferSection({
  products,
  grid,
  display,
}: {
  products: ReadonlyArray<PublicProduct>;
  grid: string;
  display: "tiles" | "list";
}) {
  const { offers, profile, accountOpen } = useAuth();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = products.filter((p) => p.enStock && offers.has(p.sku));
  const first = active[0] && offers.get(active[0].sku);
  const key = first
    ? "loop-offer:" + profile?.id + ":" + first.title + ":" + first.starts
    : "";
  useEffect(() => {
    if (!key || accountOpen || profile?.role === "ADMIN") return;
    const timer = setTimeout(() => {
      try {
        if (
          !sessionStorage.getItem(key) &&
          dialog.current &&
          !document.querySelector("dialog[open],[role=dialog]")
        ) {
          dialog.current.showModal();
          sessionStorage.setItem(key, "1");
        }
      } catch {
        /* El acceso desde el catálogo sigue disponible. */
      }
    }, 850);
    return () => clearTimeout(timer);
  }, [key, accountOpen, profile?.role]);
  if (!first) return null;
  const same = active.every(
    (p) =>
      offers.get(p.sku)?.title === first.title &&
      offers.get(p.sku)?.ends === first.ends,
  );
  const subtitle = same
    ? first.title + " · Hasta el " + shortDate(first.ends)
    : "Precios especiales por tiempo limitado";
  return (
    <div
      id="loop-ofertas"
      className="mb-3 scroll-mt-28 overflow-hidden rounded-2xl border border-orange-300 bg-orange-50"
    >
      <button
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-2 bg-gradient-to-r from-orange-700 to-red-700 px-4 py-4 text-left text-white"
      >
        <span>
          <span className="block text-lg font-black tracking-wide">
            🔥 LOOP OFERTAS
          </span>
          <span className="text-sm">{subtitle}</span>
        </span>
        <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-orange-900">
          {active.length} {open ? "−" : "+"}
        </span>
      </button>
      {open && (
        <div className="p-3">
          <p className="mb-3 text-sm font-semibold text-orange-950">
            Desde una unidad hasta agotar el cupo de cada modelo. El excedente
            se cobra al precio habitual.
          </p>
          <div className={grid}>
            {active.map((product) => (
              <ProductCard
                key={product.sku}
                product={product}
                display={display}
              />
            ))}
          </div>
        </div>
      )}
      <dialog
        ref={dialog}
        aria-label="Loop Ofertas"
        className="fixed inset-0 m-auto w-[90%] max-w-sm rounded-2xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-black/60"
      >
        <p className="text-xs font-black tracking-widest text-orange-700">
          {first.open_to_all ? "ESPECIAL PARA TODOS" : "EXCLUSIVO MAYORISTAS"}
        </p>
        <h2 className="my-2 text-2xl font-black">🔥 Loop Ofertas</h2>
        <p className="font-semibold">{subtitle}</p>
        <p className="my-3 text-sm">
          {active.length} productos con descuento desde una unidad. Cupos
          limitados por modelo.
        </p>
        <button
          className="w-full rounded-xl bg-orange-700 p-3 font-bold text-white"
          onClick={() => {
            dialog.current?.close();
            setOpen(true);
            document
              .getElementById("loop-ofertas")
              ?.scrollIntoView({ behavior: "smooth" });
          }}
        >
          Ver ofertas
        </button>
        <button
          className="mt-2 w-full p-2"
          onClick={() => dialog.current?.close()}
        >
          Seguir en el catálogo
        </button>
      </dialog>
    </div>
  );
}

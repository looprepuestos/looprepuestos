"use client";
import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/lib/auth/AuthContext";
import { shortDate } from "@/lib/auth/useOffers";
import type { PublicProduct } from "@/types/product";
import { useCart } from "@/lib/cart/CartContext";
import { formatARS } from "@/lib/format";
import { ProductCard } from "./ProductCard";
export function OfferSection({
  products,
  grid,
  display,
  searching = false,
  clearSearch,
}: {
  searching?: boolean;
  clearSearch?: () => void;
  products: ReadonlyArray<PublicProduct>;
  grid: string;
  display: "tiles" | "list";
}) {
  const { totalItems, cartOpen } = useCart();
  const { offers, profile, accountOpen, trackOfferOpen } = useAuth();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = products.filter((p) => p.enStock && offers.has(p.sku));
  const first = active[0] && offers.get(active[0].sku);
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date());
  const storageKey = "loop-welcome-day";
  const key = first?.id;
  const section = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const interacted = useRef(false);
  useEffect(() => {
    if (
      !key ||
      searching ||
      !section.current ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(!!entry?.isIntersecting),
    );
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [key, searching]);
  useEffect(() => {
    if (
      !key ||
      accountOpen ||
      cartOpen ||
      searching ||
      profile?.role === "ADMIN" ||
      interacted.current
    )
      return;
    const timer = setTimeout(() => {
      try {
        if (
          localStorage.getItem(storageKey) !== day &&
          !interacted.current &&
          !document.hidden &&
          dialog.current &&
          !document.querySelector("dialog[open],[role=dialog]")
        ) {
          dialog.current.showModal();
          localStorage.setItem(storageKey, day);
        }
      } catch {
        /* Si el navegador bloquea almacenamiento, sigue disponible el botón. */
      }
    }, 850);
    return () => clearTimeout(timer);
  }, [key, accountOpen, cartOpen, searching, day, profile?.role]);
  if (!first) return null;
  const minPrice = Math.min(...active.map((p) => offers.get(p.sku)!.price));
  const reveal = () => {
    interacted.current = true;
    dialog.current?.close();
    if (searching) clearSearch?.();
    setOpen(true);
    if (profile?.role !== "ADMIN")
      void trackOfferOpen(active.map((p) => offers.get(p.sku)!.id));
    requestAnimationFrame(() => {
      section.current?.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      });
      section.current?.querySelector("button")?.focus({ preventScroll: true });
    });
  };
  const same = active.every(
    (p) =>
      offers.get(p.sku)?.title === first.title &&
      offers.get(p.sku)?.ends === first.ends,
  );
  const subtitle = same
    ? first.title + " · Hasta el " + shortDate(first.ends)
    : "Precios especiales por tiempo limitado";
  return (
    <>
      {(!visible || searching) && !accountOpen && !cartOpen && (
        <button
          onClick={reveal}
          aria-label="Abrir Loop Ofertas"
          className={`fixed right-3 z-30 flex items-center gap-2 rounded-full border border-orange-200 bg-orange-700 px-4 py-3 text-sm font-extrabold text-white shadow-lg motion-safe:transition-transform hover:scale-105 active:scale-95 ${totalItems ? "bottom-[calc(6rem+env(safe-area-inset-bottom))]" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]"}`}
        >
          <span aria-hidden="true" className="relative flex h-2 w-2">
            <span className="absolute h-full w-full rounded-full bg-amber-200 motion-safe:animate-ping" />
            <span className="relative h-2 w-2 rounded-full bg-amber-100" />
          </span>
          🔥 Ofertas
        </button>
      )}
      <div
        ref={section}
        hidden={searching}
        id="loop-ofertas"
        className="mb-3 scroll-mt-28 overflow-hidden rounded-2xl border border-orange-300 bg-orange-50"
      >
        <button
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : reveal())}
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
          className="fixed inset-0 m-auto w-[90%] max-w-sm overflow-y-auto rounded-3xl bg-white p-0 text-slate-950 shadow-2xl backdrop:bg-slate-950/70"
        >
          <div className="relative overflow-hidden bg-gradient-to-br from-orange-600 via-orange-700 to-red-800 p-6 text-white">
            <button
              type="button"
              aria-label="Cerrar ofertas"
              onClick={() => dialog.current?.close()}
              className="absolute right-3 top-3 h-10 w-10 rounded-full bg-black/20 text-2xl"
            >
              ×
            </button>
            <div className="pr-10 text-xs font-black uppercase tracking-widest text-orange-100">
              {same ? first.title : "Precios especiales"}
            </div>
            <h2 className="mt-4 text-3xl font-black tracking-tight">
              🔥 LOOP OFERTAS
            </h2>
            <p className="mt-5 text-sm font-medium">
              {active.every((p) => p.tipo === "Módulo")
                ? "Módulos"
                : "Productos"}{" "}
              desde
            </p>
            <p className="text-5xl font-black tracking-tight">
              {formatARS(minPrice)}
            </p>
          </div>
          <div className="px-6 pb-4 pt-5">
            <p className="font-bold">
              {active.length}{" "}
              {active.length === 1
                ? "modelo seleccionado"
                : "modelos seleccionados"}{" "}
              · Desde 1 unidad
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {same
                ? "Hasta el " +
                  shortDate(first.ends) +
                  " o agotar el cupo de cada modelo."
                : "Cupos y fechas según el modelo."}
            </p>
            <button
              className="mt-5 w-full rounded-xl bg-orange-700 p-3.5 font-extrabold text-white hover:bg-orange-800"
              onClick={reveal}
            >
              Ver ofertas<span aria-hidden="true"> →</span>
            </button>
            <button
              className="mt-1 w-full p-3 text-sm font-semibold text-slate-600"
              onClick={() => dialog.current?.close()}
            >
              Seguir en el catálogo
            </button>
          </div>
        </dialog>
      </div>
    </>
  );
}

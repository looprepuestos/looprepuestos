"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PublicProduct } from "@/types/product";
import { useAuth } from "@/lib/auth/AuthContext";
import { recordActivity } from "@/lib/activity";

interface CartLine {
  sku: string;
  qty: number;
}

export interface CartDetailLine extends CartLine {
  product: PublicProduct;
  deal?: {id:string;normal:number;qty:number};
  unitPrice: number;
  lineTotal: number;
}

interface CartContextValue {
  lines: ReadonlyArray<CartLine>;
  detailedLines: ReadonlyArray<CartDetailLine>;
  qtyOf: (sku: string) => number;
  add: (sku: string, qty?: number) => void;
  setQty: (sku: string, qty: number) => void;
  clear: () => void;
  totalItems: number;
  totalPrice: number;
  cartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "loop-cart-v1";

export function CartProvider({
  products,
  children,
}: {
  products: ReadonlyArray<PublicProduct>;
  children: React.ReactNode;
}) {
  const [linesBySku, setLinesBySku] = useState<Record<string, number>>({});
  const [hydrated, setHydrated] = useState(false);
  const hydrationStarted = useRef(false);
  const [cartOpen, setCartOpen] = useState(false);
  const { offers, priceFor, session, profile } = useAuth();

  const productIndex = useMemo(() => {
    const map = new Map<string, PublicProduct>();
    for (const product of products) {
      map.set(product.sku, product);
      for (const variant of product.variants) {
        map.set(variant.sku, {
          ...product,
          sku: variant.sku,
          nombre: variant.nombre,
          imagenUrl: variant.imagenUrl ?? product.imagenUrl,
          enStock: variant.enStock,
          variants: [],
          parentSku: product.sku,
          selectedColor: variant.color,
        });
      }
    }
    return map;
  }, [products]);

  useEffect(() => {
    // Recuperar el carrito una sola vez. Las actualizaciones del catálogo
    // deben conservar las cantidades que el cliente ya está editando.
    if (hydrationStarted.current) return;
    hydrationStarted.current = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const safe: Record<string, number> = {};
        for (const [sku, qty] of Object.entries(parsed)) {
          const product = productIndex.get(sku);
          if (
            product?.enStock &&
            Number.isInteger(qty) &&
            (qty as number) > 0
          ) {
            safe[sku] = Math.min(qty as number, 99);
          }
        }
        setLinesBySku(safe);
      }
    } catch {
      // Si localStorage está corrupto, arrancamos con carrito vacío.
    } finally {
      setHydrated(true);
    }
  }, [productIndex]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(linesBySku));
  }, [hydrated, linesBySku]);

  const setQty = useCallback((sku: string, qty: number) => {
    setLinesBySku((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[sku];
      else next[sku] = Math.min(Math.floor(qty), 99);
      return next;
    });
  }, []);

  const add = useCallback((sku: string, qty = 1) => {
    const product = productIndex.get(sku);
    if (product && profile?.role !== "ADMIN") recordActivity(session, { type: "cart_add", sku, name: product.nombre });
    setLinesBySku((prev) => {
      const current = prev[sku] ?? 0;
      return { ...prev, [sku]: Math.min(current + qty, 99) };
    });
  }, [productIndex, profile?.role, session]);

  const clear = useCallback(() => {
    // Persistir antes de salir de la página hacia WhatsApp.
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // El carrito en memoria también se vacía si el navegador bloquea el almacenamiento.
    }
    setLinesBySku({});
  }, []);
  const openCart = useCallback(() => setCartOpen(true), []);
  const closeCart = useCallback(() => setCartOpen(false), []);

  const value = useMemo<CartContextValue>(() => {
    const lines: CartLine[] = Object.entries(linesBySku).map(([sku, qty]) => ({ sku, qty }));
    const detailedLines: CartDetailLine[] = lines.flatMap((line) => {
      const product = productIndex.get(line.sku);
      if (!product) return [];
      const price = priceFor(product);
      const offer=offers.get(line.sku);
      const deal=offer?{id:offer.id,normal:offer.normal,qty:Math.min(line.qty,offer.remaining)}:undefined;
      const lineTotal=deal?deal.qty*price+(line.qty-deal.qty)*deal.normal:price*line.qty;
      return [{ ...line, product, deal, unitPrice: price, lineTotal }];
    });
    return {
      lines,
      detailedLines,
      qtyOf: (sku: string) => linesBySku[sku] ?? 0,
      add,
      setQty,
      clear,
      totalItems: detailedLines.reduce((acc, line) => acc + line.qty, 0),
      totalPrice: detailedLines.reduce((acc, line) => acc + line.lineTotal, 0),
      cartOpen,
      openCart,
      closeCart,
    };
  }, [linesBySku, productIndex, add, setQty, clear, cartOpen, openCart, closeCart, priceFor,offers]);

  return <CartContext value={value}>{children}</CartContext>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (ctx === null) throw new Error("useCart debe usarse dentro de <CartProvider>");
  return ctx;
}

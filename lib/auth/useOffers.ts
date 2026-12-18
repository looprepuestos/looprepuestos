"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Offer = {
  id: string;
  sku: string;
  title: string;
  starts: string;
  ends: string;
  price: number;
  normal: number;
  enabled: boolean;
  open_to_all: boolean;
  remaining: number;
  stats?: {
    visitors: number;
    views: number;
    ordered: number;
    requested: number;
    delivered: number;
    revenue: number;
    cost: number | null;
  };
  quota: number;
  used: number;
};
export const shortDate = (iso: string) =>
  iso.split("-").reverse().slice(0, 2).join("/");
export function useOffers(
  client: SupabaseClient | null,
  user: string | undefined,
) {
  const [state, setState] = useState<{ user: string; rows: Offer[] }>({
    user: "",
    rows: [],
  });
  const sequence = useRef(0);
  const refreshOffers = useCallback(async () => {
    if (!client || !user) return;
    const token = ++sequence.current;
    const { data, error } = await client.rpc("loop_offers_list");
    if (token === sequence.current)
      setState({ user, rows: error ? [] : (data ?? []) });
  }, [client, user]);
  useEffect(() => {
    if (!user) return;
    const refresh = () => {
      if (!document.hidden) void refreshOffers();
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      sequence.current++;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshOffers, user]);
  const offers = useMemo(
    () =>
      new Map<string, Offer>(
        state.user === user ? state.rows.map((o) => [o.sku, o]) : [],
      ),
    [state, user],
  );
  const manageOffers = useCallback(
    async (data?: Partial<Offer>) => {
      if (!client) throw new Error("Iniciá sesión.");
      if (data) {
        const result = await client.rpc("loop_offer_save", { data });
        if (result.error) throw new Error(result.error.message);
        await refreshOffers();
      }
      const list = await client.rpc("loop_offers_list", { manage: true });
      if (list.error) throw new Error("No se pudo leer Loop Ofertas.");
      return list.data as Offer[];
    },
    [client, refreshOffers],
  );
  const trackOfferOpen = useCallback(
    async (ids: string[]) => {
      if (!client || !ids.length) return;
      try {
        const key = "loop-offer-browser";
        let id = localStorage.getItem(key);
        if (!id) {
          id = crypto.randomUUID();
          localStorage.setItem(key, id);
        }
        await client.rpc("loop_offer_open", {
          offer_ids: ids,
          browser_key: id,
        });
      } catch {
        /* La navegación no depende de las estadísticas. */
      }
    },
    [client],
  );
  return { offers, manageOffers, refreshOffers, trackOfferOpen };
}

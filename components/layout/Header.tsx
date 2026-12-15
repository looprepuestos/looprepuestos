"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart/CartContext";
import { Logo } from "./Logo";
import { useAuth } from "@/lib/auth/AuthContext";
import { UserAvatar } from "@/components/account/UserAvatar";

/** Header funcional del MVP: identidad LOOP + acceso directo al pedido. */
export function Header({ hasOffers = false }: { hasOffers?: boolean }) {
  const { totalItems, openCart } = useCart();
  const { session, profile, openAccount, unreadNotifications } = useAuth();
  const accountName = profile?.nombre || session?.user.user_metadata.full_name || "Cliente LOOP";
  const avatarUrl = session?.user.user_metadata.avatar_url ?? session?.user.user_metadata.picture;

  return (
    <header className="sticky top-0 z-30 border-b border-borde bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Volver al inicio de LOOP Repuestos"
          onClick={(event) => {
            if (window.location.pathname === "/") {
              event.preventDefault();
              window.location.reload();
            }
          }}
          className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acero focus-visible:ring-offset-2"
        >
          <Logo size={38} />
          <div className="min-w-0 leading-tight">
            <p className="text-sm font-black tracking-[-0.02em] text-texto sm:text-base">
              LOOP <span className="text-plata">REPUESTOS</span>
            </p>
            <p className="truncate text-[10px] font-semibold tracking-[0.035em] text-titanio sm:text-xs">
              Repuestos e insumos para celulares
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-2">
        {hasOffers && <a href="/?ofertas=1#loop-ofertas" className="hidden h-10 shrink-0 items-center rounded-lg border border-acero bg-acero-tenue px-3 text-xs font-black text-acero-fuerte md:flex">LOOP OFERTAS</a>}
        <Link
          href="/terminos"
          className="hidden h-10 shrink-0 items-center rounded-lg border border-borde bg-white px-3 text-xs font-bold text-texto-suave transition-colors hover:border-borde-fuerte hover:text-texto md:flex"
        >
          Términos y condiciones
        </Link>
        {session && <button type="button" onClick={openAccount} aria-label={`Notificaciones, ${unreadNotifications} sin leer`} className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-borde bg-fondo-2 text-texto-suave">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"/><path d="M10 21h4"/></svg>
          {unreadNotifications > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>}
        </button>}
        <button type="button" onClick={openAccount} className="flex h-10 shrink-0 items-center gap-2 rounded-lg border border-borde bg-fondo-2 px-3 text-xs font-bold text-texto-suave transition-colors hover:border-borde-fuerte hover:text-texto" aria-label="Abrir mi cuenta">
          {session ? (
            <UserAvatar name={accountName} imageUrl={avatarUrl} />
          ) : (
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
          )}
          <span className="hidden sm:inline">{session ? (profile?.role === "MAYORISTA" || profile?.role === "ADMIN" ? "Mayorista" : "Mi cuenta") : "Ingresar"}</span>
        </button>
        <button
          type="button"
          aria-label={totalItems > 0 ? `Ver pedido, ${totalItems} productos` : "Carrito vacío"}
          onClick={openCart}
          disabled={totalItems === 0}
          className="relative flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-borde bg-fondo-2 px-3 text-texto-suave transition-colors hover:border-borde-fuerte hover:text-texto disabled:cursor-default disabled:opacity-40"
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <circle cx="9" cy="21" r="1" />
            <circle cx="20" cy="21" r="1" />
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
          </svg>
          <span className="hidden text-xs font-bold sm:inline">Mi pedido</span>
          {totalItems > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-acero px-1 text-[9px] font-extrabold leading-none text-fondo">
              {totalItems > 99 ? "99+" : totalItems}
            </span>
          )}
        </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-4 border-t border-borde px-4 py-2 md:hidden">
        {hasOffers && <a href="/?ofertas=1#loop-ofertas" className="text-xs font-black text-acero-fuerte underline underline-offset-4">LOOP OFERTAS</a>}
        <Link
          href="/terminos"
          className="text-xs font-bold text-texto-suave underline decoration-borde-fuerte underline-offset-4"
        >
          Términos y condiciones
        </Link>
      </div>
    </header>
  );
}

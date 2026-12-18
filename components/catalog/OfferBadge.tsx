import { shortDate, type Offer } from "@/lib/auth/useOffers";

export function OfferBadge({ offer }: { offer: Offer }) {
  const { remaining, price, normal, ends } = offer;
  if (remaining < 1) return null;
  const [status, color] = remaining <= 2
    ? ["¡Últimas oportunidades!", "text-red-800"]
    : remaining <= 5
      ? ["Últimas unidades", "text-orange-800"]
      : ["Oferta disponible", "text-green-800"];
  return (
    <span className="mb-1 block text-xs leading-4">
      <span className={`block font-bold ${color}`} data-offer-status={remaining <= 2 ? "low" : remaining <= 5 ? "medium" : "high"}>
        <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full bg-current" />
        {status} · −{Math.round(100 * (1 - price / normal))}%
      </span>
      <span className="block font-semibold text-texto">
        {remaining === 1 ? "Queda 1 unidad" : `Quedan ${remaining} unidades`} en promoción
      </span>
      <span className="block text-[11px] text-texto-suave">
        Hasta el {shortDate(ends)} o agotar cupo
      </span>
    </span>
  );
}
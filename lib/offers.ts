import type { PublicProduct } from "@/types/product";

export function activeOfferPrice(product: PublicProduct): number | null {
  const price = product.precioPromocional;
  return product.esPromocion && price !== null && Number.isFinite(price) && price > 0 && price < product.precioPublico ? price : null;
}

export function catalogPrice(product: PublicProduct, wholesale?: number): number {
  const offer = activeOfferPrice(product);
  // Never remove a previously lower wholesale tariff.
  if (offer !== null) return wholesale === undefined ? offer : Math.min(offer, wholesale);
  return wholesale ?? product.precioPublico;
}

export function availableOffer(product: PublicProduct): boolean {
  return product.enStock && activeOfferPrice(product) !== null;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import type { FacetOption, PublicProduct } from "@/types/product";
import type { PublicHighlight } from "@/types/database";
import { SearchBar } from "@/components/search/SearchBar";
import { HomeAnnouncementTicker } from "./HomeAnnouncementTicker";
import { ProductCard } from "./ProductCard";
import { availableOffer } from "@/lib/offers";
import { EmptyState } from "./EmptyState";
import { CommercialHighlights } from "./CommercialHighlights";
import { CatalogHero } from "./CatalogHero";
import { LoopStory } from "./LoopStory";
import { useAuth } from "@/lib/auth/AuthContext";
import { recordActivity } from "@/lib/activity";

function normalize(input: string) {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const SEARCH_ALIASES: Array<[RegExp, string]> = [
  [/\bpantalla\b|\bdisplay\b/g, "modulo"],
  [/\bbateria\b|\bpila\b/g, "bateria"],
  [/\bpin de carga\b|\bcentro de carga\b|\bpin\b/g, "placa de carga"],
  [/\bflex carga\b/g, "flex de carga"],
  [/\bsam\b/g, "samsung"],
  [/\bmoto\b/g, "motorola"],
  [/\bapple\b/g, "iphone"],
  [/\bredmi\b|\bpoco\b/g, "xiaomi"],
];

function normalizedQuery(query: string) {
  let q = normalize(query);
  for (const [pattern, replacement] of SEARCH_ALIASES) q = q.replace(pattern, replacement);
  return q.replace(/\s+/g, " ").trim();
}

type ViewMode = "list" | "tiles";

function ViewToggle({ mode, onChange }: { mode: ViewMode; onChange: (mode: ViewMode) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-borde-fuerte bg-white p-0.5" aria-label="Forma de mostrar los productos">
      <button type="button" onClick={() => onChange("list")} aria-pressed={mode === "list"} className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold transition ${mode === "list" ? "bg-acero-tenue text-acero-fuerte" : "text-titanio hover:text-texto"}`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></svg>
        Lista
      </button>
      <button type="button" onClick={() => onChange("tiles")} aria-pressed={mode === "tiles"} className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold transition ${mode === "tiles" ? "bg-acero-tenue text-acero-fuerte" : "text-titanio hover:text-texto"}`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
        Miniaturas
      </button>
    </div>
  );
}

const CATALOG_CATEGORIES = [
  { id: "samsung", label: "SAMSUNG" },
  { id: "motorola", label: "MOTOROLA" },
  { id: "iphone", label: "IPHONE" },
  { id: "tcl", label: "TCL" },
  { id: "tecno", label: "TECNO" },
  { id: "infinix", label: "INFINIX" },
  { id: "zte", label: "ZTE" },
  { id: "xiaomi", label: "XIAOMI" },
  { id: "camaras", label: "CÁMARAS" },
  { id: "lentes-de-camara", label: "LENTES DE CÁMARA" },
  { id: "flex-sensor-proximidad", label: "FLEX SENSOR / PROXIMIDAD" },
  { id: "flex-power-volumen", label: "FLEX POWER / VOLUMEN" },
  { id: "altavoz-buzzer", label: "ALTAVOZ / BUZZER" },
  { id: "tapa-trasera", label: "TAPA TRASERA" },
  { id: "flex-de-carga", label: "FLEX DE CARGA" },
  { id: "placas-de-carga", label: "PLACAS DE CARGA" },
  { id: "tag-on-baterias", label: "TAG ON BATERÍAS" },
  { id: "baterias", label: "BATERÍAS" },
  { id: "herramienta-insumos", label: "HERRAMIENTAS / INSUMOS" },
] as const;

function catalogCategory(product: PublicProduct) {
  const type = normalize(product.tipo);
  const brand = normalize(product.marca);
  const quality = normalize(product.calidad);

  if (type === "lentes de camara" || type === "lentes de camaras") return "lentes-de-camara";
  if (type === "camara" || type === "camaras") return "camaras";
  if (type === "sensor proximidad" || type === "flex sensor proximidad") return "flex-sensor-proximidad";
  if (type === "flex power" || type === "flex power volumen") return "flex-power-volumen";
  if (type === "buzzer altavoz" || type === "altavoz buzzer") return "altavoz-buzzer";
  if (quality.includes("tag on") || quality.includes("ampsentrix")) return "tag-on-baterias";
  if (type === "modulo" && ["samsung", "motorola", "iphone", "tcl", "tecno", "infinix", "zte", "xiaomi"].includes(brand)) return brand;
  // La planilla usa tanto "Tapa" como "Tapa trasera" (y las variantes
  // por color usan "Tapa color"). Todas pertenecen a la misma categoría
  // pública; si exigimos una coincidencia exacta, terminan cayendo en el
  // grupo residual de Herramientas / Insumos.
  if (type.startsWith("tapa")) return "tapa-trasera";
  if (type === "flex de carga") return "flex-de-carga";
  if (type === "placa de carga") return "placas-de-carga";
  if (type === "bateria") return "baterias";
  return "herramienta-insumos";
}

function iphoneBatteryBrand(product: PublicProduct) {
  const quality = normalize(product.calidad);
  const description = normalize([product.nombre, product.sku, product.modelo, product.calidad].join(" "));
  if (quality.includes("foxconn") && description.includes("diagnost")) return "FOXCONN DIAGNÓSTICO";
  if (quality.includes("foxconn")) return "FOXCONN";
  if (quality.includes("jcid")) {
    if (/\b(core|sin flex|s\/flex)\b/.test(description)) return "JCID CORE SIN FLEX";
    if (/\bcon flex\b/.test(description)) return "JCID CON FLEX";
    if (/autoprogramable|diagnost/.test(description)) return "JCID DIAGNÓSTICO";
    return "JCID OTRAS";
  }
  return "OTRAS CALIDADES";
}

function samsungMotorolaBatteryTier(product: PublicProduct) {
  const quality = normalize(product.calidad);
  return quality.includes("original") || quality.includes("service pack")
    ? "ORIGINALES"
    : "ALTERNATIVAS";
}

function rearCoverModelLabel(model: string) {
  return model
    .replace(/^iphone\s+/i, "")
    .replace(/^tapa\s+/i, "")
    .replace(/\s+completa$/i, "")
    .trim() || "Otros modelos";
}

function rearCoverModelOrder(model: string) {
  // Orden comercial de generaciones y versiones, independiente del alfabeto.
  const value = normalize(rearCoverModelLabel(model));
  const legacyOrder: Record<string, number> = {
    x: 0,
    xr: 1,
    xs: 2,
    "xs max": 3,
  };
  const legacyRank = legacyOrder[value];
  if (legacyRank !== undefined) return legacyRank;

  const match = value.match(/^(\d+)(?:\s+(pro max|mini|plus|pro|max))?$/);
  if (!match) return Number.MAX_SAFE_INTEGER;

  const generation = Number(match[1]);
  const version = match[2] ?? "";
  const versionOrder: Record<string, number> = {
    "": 0,
    mini: 1,
    plus: 2,
    pro: 3,
    "pro max": 4,
    max: 4,
  };

  return 100 + generation * 10 + (versionOrder[version] ?? 9);
}

const MODEL_COLLATOR = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

function chargingFlexModelOrder(model: string) {
  const value = normalize(model).replace(/^flex (?:de )?carga /, "").replace(/^iphone /, "");
  const legacy = value.match(/^(x|xr|xs)(?: (max))?\b/);
  if (legacy) return 100 + (legacy[1] === "xr" ? 1 : legacy[1] === "xs" ? 2 : 0) + (legacy[2] ? 1 : 0);
  const match = value.match(/^(\d+)(?:g)?(?: (pro max|mini|plus|pro|max))?\b/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  const versionOrder: Record<string, number> = { "": 0, mini: 1, plus: 2, pro: 3, "pro max": 4, max: 4 };
  return Number(match[1]) * 10 + (versionOrder[match[2] ?? ""] ?? 0);
}

function iphoneBatteryModelRank(product: PublicProduct) {
  const model = normalize(product.modelo);
  const name = normalize(product.nombre);
  const match = (model.match(/(?:iphone )?(\d{1,2})(?: (pro max|pro|plus|mini))?/) || name.match(/iphone (\d{1,2})(?: (pro max|pro|plus|mini))?/));
  if (match) {
    const versions: Record<string, number> = { "": 0, mini: 1, plus: 2, pro: 3, "pro max": 4 };
    return Number(match[1]) * 10 + (versions[match[2] ?? ""] ?? 5);
  }
  const legacy = model.match(/\b(xr|xs max|xs|x|8 plus|8|7 plus|7)\b/) || name.match(/iphone (xr|xs max|xs|x|8 plus|8|7 plus|7)\b/);
  const ranks: Record<string, number> = { "7": 70, "7 plus": 71, "8": 80, "8 plus": 81, x: 90, xr: 91, xs: 92, "xs max": 93 };
  return legacy?.[1] ? (ranks[legacy[1]] ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
}

function compareProductsByModel(a: PublicProduct, b: PublicProduct) {
  // Los flex de iPhone siguen la generación: X/XR/XS antes de 11, 12, etc.
  if (catalogCategory(a) === "flex-de-carga" && catalogCategory(b) === "flex-de-carga") {
    const brandOrder = MODEL_COLLATOR.compare(a.marca, b.marca);
    if (brandOrder) return brandOrder;
    if (normalize(a.marca) === "iphone") {
      const generationOrder = chargingFlexModelOrder(a.modelo) - chargingFlexModelOrder(b.modelo);
      if (generationOrder) return generationOrder;
    }
  }
  return MODEL_COLLATOR.compare(normalize(a.modelo), normalize(b.modelo))
    || MODEL_COLLATOR.compare(normalize(a.nombre), normalize(b.nombre));
}

function catalogSubcategory(product: PublicProduct, categoryId: string) {
  if (categoryId === "camaras" || categoryId === "lentes-de-camara") {
    const description = normalize([product.marca, product.nombre, product.modelo, product.sku].join(" "));
    if (/\b(iphone|iph|apple)\b/.test(description)) return "iPhone";
    if (/\b(motorola|moto)\b/.test(description)) return "Motorola";
    if (/\b(samsung|sam)\b/.test(description)) return "Samsung";
    return product.marca && normalize(product.marca) !== "general" ? product.marca : "Otras marcas";
  }
  if (categoryId === "tapa-trasera") {
    return rearCoverModelLabel(product.modelo);
  }
  if (["flex-sensor-proximidad", "flex-power-volumen", "altavoz-buzzer", "flex-de-carga", "placas-de-carga", "tag-on-baterias", "baterias"].includes(categoryId)) {
    return product.marca || "General";
  }
  if (categoryId === "herramienta-insumos") return product.tipo || "Otros";

  if (categoryId === "iphone" && /\bgx\b/.test(normalize([product.calidad, product.nombre, product.sku].join(" ")))) return "OLED GX";
  if (categoryId === "iphone" && /\bdd\b/.test(normalize([product.calidad, product.nombre, product.sku].join(" ")))) return "DD";

  const details = [product.calidad, product.marco !== "N/A" ? product.marco : ""].filter(Boolean);
  return details.length > 0 ? details.join(" · ") : "Otros";
}

export function CatalogShell({
  products,
  highlights,
}: {
  products: ReadonlyArray<PublicProduct>;
  highlights: ReadonlyArray<PublicHighlight>;
  marcas: FacetOption[];
  tipos: FacetOption[];
  modelos: FacetOption[];
  calidades: FacetOption[];
  marcos: FacetOption[];
}) {
  const [query, setQuery] = useState("");
  const [selectedSku, setSelectedSku] = useState<string | null>(null);
  useEffect(() => {
    const sharedQuery = new URLSearchParams(window.location.search).get("buscar");
    if (sharedQuery) {
      setQuery(sharedQuery);
      window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    }
  }, []);
  const [typedQuery, setTypedQuery] = useState("");
  const { session, profile, loading: authLoading } = useAuth();
  const [marcas, setMarcas] = useState<ReadonlySet<string>>(new Set());
  const [tipos, setTipos] = useState<ReadonlySet<string>>(new Set());
  const [modelos, setModelos] = useState<ReadonlySet<string>>(new Set());
  const [calidades, setCalidades] = useState<ReadonlySet<string>>(new Set());
  const [marcos, setMarcos] = useState<ReadonlySet<string>>(new Set());
  const [expandedCategories, setExpandedCategories] = useState<ReadonlySet<string>>(new Set());
  const [expandedSubcategories, setExpandedSubcategories] = useState<ReadonlySet<string>>(new Set());
  const [expandedVariants, setExpandedVariants] = useState<ReadonlySet<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>("tiles");

  useEffect(() => {
    const saved = window.localStorage.getItem("loop-catalog-view");
    if (saved === "list" || saved === "tiles") setViewMode(saved);
  }, []);

  const changeViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    window.localStorage.setItem("loop-catalog-view", mode);
  };
  const productGridClass = viewMode === "list" ? "grid grid-cols-1 gap-2" : "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3";

  const activeFilters = marcas.size + tipos.size + modelos.size + calidades.size + marcos.size;
  const isSearching = selectedSku !== null || query.trim().length > 0 || activeFilters > 0;

  const clearAll = () => {
    setSelectedSku(null);
    setQuery("");
    setTypedQuery("");
    setMarcas(new Set());
    setTipos(new Set());
    setModelos(new Set());
    setCalidades(new Set());
    setMarcos(new Set());
  };

  const openHighlightProduct = (sku: string | null) => {
    const product = sku ? products.find((item) => item.sku === sku) : null;
    if (!product) {
      document.getElementById("catalogo-loop")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    setSelectedSku(product.sku);
    setQuery(product.nombre);
    setTypedQuery("");
    setMarcas(new Set());
    setTipos(new Set());
    setModelos(new Set());
    setCalidades(new Set());
    setMarcos(new Set());
  };

  const results = useMemo(() => {
    const q = normalizedQuery(query);
    const tokens = q.split(" ").filter(Boolean);
    const exact = normalize(query);
    const literalTokens = exact.split(" ").filter(Boolean);

    // Announcements and highlights target an exact SKU, never a text search.
    if (selectedSku !== null) return products.filter((product) => product.sku === selectedSku);

    return products
      .filter((product) => {
        const haystack = normalize([product.nombre, product.marca, product.modelo, product.tipo, product.calidad, product.marco, product.compatibilidad].join(" "));
        // Keep literal matches (e.g. adhesivo de pantalla) as well as synonyms.
        const matchQuery = literalTokens.every((token) => haystack.includes(token)) ||
          tokens.every((token) => haystack.includes(token)) ||
          (exact !== "" && normalize(product.sku) === exact);
        return matchQuery &&
          (marcas.size === 0 || marcas.has(product.marca)) &&
          (tipos.size === 0 || tipos.has(product.tipo)) &&
          (modelos.size === 0 || modelos.has(product.modelo)) &&
          (calidades.size === 0 || calidades.has(product.calidad)) &&
          (marcos.size === 0 || marcos.has(product.marco));
      })
      .sort((a, b) => {
        if (exact) {
          const aModel = normalize(a.modelo) === exact ? 1 : 0;
          const bModel = normalize(b.modelo) === exact ? 1 : 0;
          if (aModel !== bModel) return bModel - aModel;
        }
        if (a.enStock !== b.enStock) return a.enStock ? -1 : 1;
        return a.nombre.localeCompare(b.nombre, "es", { numeric: true });
      });
  }, [products, selectedSku, query, marcas, tipos, modelos, calidades, marcos]);

  useEffect(() => {
    const term = typedQuery.trim();
    if (authLoading || profile?.role === "ADMIN" || term.length < 2 || term !== query.trim()) return;
    const timer = window.setTimeout(() => recordActivity(session, { type: "search", term, results: results.length }), 1000);
    return () => window.clearTimeout(timer);
  }, [typedQuery, query, results.length, session, profile?.role, authLoading]);

  const categoryGroups = useMemo(() => CATALOG_CATEGORIES.map((category) => {
    const categoryProducts = products
      .filter((product) => catalogCategory(product) === category.id)
      .sort(compareProductsByModel);
    const subcategoryMap = new Map<string, PublicProduct[]>();
    for (const product of categoryProducts) {
      const label = catalogSubcategory(product, category.id);
      const current = subcategoryMap.get(label) ?? [];
      current.push(product);
      subcategoryMap.set(label, current);
    }
    const subcategories = [...subcategoryMap.entries()]
      .map(([label, subProducts]) => {
        const variantMap = new Map<string, PublicProduct[]>();
        if (category.id === "camaras") {
          for (const product of subProducts) {
            const description = normalize([product.nombre, product.modelo].join(" "));
            const variantLabel = /\b(delantera|frontal)\b/.test(description) ? "Frontales" : "Traseras";
            const current = variantMap.get(variantLabel) ?? [];
            current.push(product);
            variantMap.set(variantLabel, current);
          }
        } else if (category.id === "baterias" && normalize(label) === "iphone") {
          for (const product of subProducts) {
            const variantLabel = iphoneBatteryBrand(product);
            const current = variantMap.get(variantLabel) ?? [];
            current.push(product);
            variantMap.set(variantLabel, current);
          }
        } else if (category.id === "baterias" && ["samsung", "motorola"].includes(normalize(label))) {
          for (const product of subProducts) {
            const variantLabel = samsungMotorolaBatteryTier(product);
            const current = variantMap.get(variantLabel) ?? [];
            current.push(product);
            variantMap.set(variantLabel, current);
          }
        }
        const variants = [...variantMap.entries()]
          .map(([variantLabel, variantProducts]) => ({
            id: `${category.id}::${normalize(label)}::${normalize(variantLabel)}`,
            label: variantLabel,
            products: category.id === "baterias" && normalize(label) === "iphone"
              ? [...variantProducts].sort((a, b) => iphoneBatteryModelRank(a) - iphoneBatteryModelRank(b) || MODEL_COLLATOR.compare(a.nombre, b.nombre))
              : variantProducts,
          }))
          .sort((a, b) => a.label.localeCompare(b.label, "es"));
        return { id: `${category.id}::${normalize(label)}`, label, products: subProducts, variants };
      })
      .sort((a, b) => category.id === "tapa-trasera"
        ? rearCoverModelOrder(a.label) - rearCoverModelOrder(b.label) || a.label.localeCompare(b.label, "es", { numeric: true })
        : a.label.localeCompare(b.label, "es"));
    return { ...category, products: categoryProducts, subcategories };
  }), [products]);

  const toggleCategory = (id: string) => setExpandedCategories((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleSubcategory = (id: string) => setExpandedSubcategories((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleVariant = (id: string) => setExpandedVariants((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return (
    <div className="space-y-7">
      <SearchBar value={query} onChange={(value) => { setSelectedSku(null); setQuery(value); setTypedQuery(value); }} />

      {!isSearching && (
        <>
          <CatalogHero />
          <HomeAnnouncementTicker products={products} onOpenProduct={openHighlightProduct} />
          <LoopStory />
          <CommercialHighlights highlights={highlights} onOpenProduct={openHighlightProduct} />
          {products.some(availableOffer) && (
            <section id="loop-ofertas" aria-label="LOOP OFERTAS" className="scroll-mt-32 rounded-2xl border border-borde bg-fondo-2 p-3 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-acero-fuerte">LOOP REPUESTOS</p>
                  <h2 className="text-xl font-black tracking-tight text-texto">LOOP OFERTAS</h2>
                  <p className="mt-1 text-xs text-texto-suave">Precios especiales para tu servicio técnico · Stock disponible</p>
                </div>
                <ViewToggle mode={viewMode} onChange={changeViewMode} />
              </div>
              <div className={productGridClass}>
                {products.filter(availableOffer).map((product) => <ProductCard key={product.sku} product={product} display={viewMode} />)}
              </div>
            </section>
          )}
        </>
      )}

      {isSearching ? (
        <section aria-label="Resultados">
          <div className="mb-2.5 flex items-center justify-between gap-3 px-0.5">
            <div>
              <p className="text-xs font-medium text-texto-suave">{results.length} {results.length === 1 ? "resultado" : "resultados"}{activeFilters > 0 ? ` · ${activeFilters} filtros` : ""}</p>
            </div>
            <div className="flex items-center gap-2"><ViewToggle mode={viewMode} onChange={changeViewMode} /><button type="button" onClick={clearAll} className="text-xs font-semibold text-acero-fuerte">{selectedSku !== null ? "Volver al catálogo" : "Limpiar"}</button></div>
          </div>
          {results.length > 0 ? <div className={productGridClass}>{results.map((product) => <ProductCard key={product.sku} product={product} display={viewMode} />)}</div> : <EmptyState query={query} />}
        </section>
      ) : (
        <section id="catalogo-loop" aria-label="Catálogo" className="scroll-mt-28">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-0.5">
            <span className="text-sm font-bold text-texto-suave">{products.length} productos</span>
            <div className="flex flex-wrap items-center justify-end gap-2 text-xs font-bold">
              <ViewToggle mode={viewMode} onChange={changeViewMode} />
              <button type="button" onClick={() => {
                setExpandedCategories(new Set(categoryGroups.map((group) => group.id)));
                setExpandedSubcategories(new Set(categoryGroups.flatMap((group) => group.subcategories.map((subcategory) => subcategory.id))));
                setExpandedVariants(new Set(categoryGroups.flatMap((group) => group.subcategories.flatMap((subcategory) => subcategory.variants.map((variant) => variant.id)))));
              }} className="text-texto-suave hover:text-acero-fuerte">Expandir todo</button>
              <span className="text-borde-fuerte">·</span>
              <button type="button" onClick={() => { setExpandedCategories(new Set()); setExpandedSubcategories(new Set()); setExpandedVariants(new Set()); }} className="text-texto-suave hover:text-acero-fuerte">Colapsar todo</button>
            </div>
          </div>
          <div className="space-y-2.5">
            {categoryGroups.map((group) => {
              const expanded = expandedCategories.has(group.id);
              return (
                <section key={group.id} className="overflow-hidden rounded-xl border border-borde bg-white shadow-sm">
                  <button type="button" onClick={() => toggleCategory(group.id)} aria-expanded={expanded} className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-fondo-2">
                    <span aria-hidden className="h-6 w-1 shrink-0 rounded-full bg-acero" />
                    <span className="min-w-0 flex-1 text-sm font-black uppercase tracking-[0.025em] text-texto">{group.label}</span>
                    <span className="rounded-full bg-fondo-2 px-2.5 py-1 text-xs font-bold tabular-nums text-texto-suave">{group.products.length}</span>
                    <svg aria-hidden className={`h-4 w-4 shrink-0 text-titanio transition-transform ${expanded ? "rotate-90" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                  </button>
                  {expanded && (
                    <div className="space-y-2 border-t border-borde bg-fondo-2/60 p-3">
                      {group.subcategories.length === 0 ? (
                        <p className="px-3 py-5 text-center text-sm font-medium text-texto-suave">Próximamente</p>
                      ) : group.subcategories.map((subcategory) => {
                        const subcategoryExpanded = expandedSubcategories.has(subcategory.id);
                        return (
                          <section key={subcategory.id} className="overflow-hidden rounded-lg border border-borde bg-white">
                            <button type="button" onClick={() => toggleSubcategory(subcategory.id)} aria-expanded={subcategoryExpanded} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-fondo-2">
                              <span className="min-w-0 flex-1 text-sm font-bold text-texto">
                                {group.id === "tapa-trasera" ? `iPhone ${subcategory.label}` : subcategory.label}
                              </span>
                              <span className="rounded-full bg-fondo-2 px-2.5 py-1 text-xs font-bold tabular-nums text-texto-suave">{subcategory.products.length}</span>
                              <svg aria-hidden className={`h-4 w-4 shrink-0 text-titanio transition-transform ${subcategoryExpanded ? "rotate-90" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                            </button>
                            {subcategoryExpanded && (
                              subcategory.variants.length > 0 ? (
                                <div className="space-y-2 border-t border-borde bg-fondo-2/60 p-3">
                                  {subcategory.variants.map((variant) => {
                                    const variantExpanded = expandedVariants.has(variant.id);
                                    return (
                                      <section key={variant.id} className="overflow-hidden rounded-lg border border-borde bg-white">
                                        <button type="button" onClick={() => toggleVariant(variant.id)} aria-expanded={variantExpanded} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-fondo-2">
                                          <span className="min-w-0 flex-1 text-xs font-black uppercase tracking-wide text-texto">{variant.label}</span>
                                          <span className="rounded-full bg-fondo-2 px-2.5 py-1 text-xs font-bold tabular-nums text-texto-suave">{variant.products.length}</span>
                                          <svg aria-hidden className={`h-4 w-4 shrink-0 text-titanio transition-transform ${variantExpanded ? "rotate-90" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                                        </button>
                                        {variantExpanded && (
                                          <div className={`${productGridClass} border-t border-borde bg-fondo-2/60 p-3`}>
                                            {variant.products.map((product) => <ProductCard key={product.sku} product={product} display={viewMode} />)}
                                          </div>
                                        )}
                                      </section>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className={`${productGridClass} border-t border-borde bg-fondo-2/60 p-3`}>
                                  {subcategory.products.map((product) => <ProductCard key={product.sku} product={product} display={viewMode} />)}
                                </div>
                              )
                            )}
                          </section>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </section>
      )}
      {!isSearching && (
        <footer className="border-t border-borde pt-5 text-center">
          <a href="https://www.instagram.com/looprepuestos/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-bold text-texto-suave underline-offset-4 hover:text-acero-fuerte hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acero">
            Instagram · @looprepuestos <span aria-hidden>↗</span>
          </a>
        </footer>
      )}
    </div>
  );
}

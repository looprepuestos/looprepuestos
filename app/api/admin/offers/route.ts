import { NextResponse } from "next/server";
import { JWT } from "google-auth-library";
import { requireAdmin } from "@/lib/admin-auth";
import { runSheetSync } from "@/lib/sync/run-sync";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Product = { sku: string; name: string; publicPrice: number; wholesale: number | null; cost: number | null; stock: number; price: number | null; active: boolean; published: boolean; row: number };
const asPrice = (v: unknown): number | null => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
const flag = (v: unknown) => v === true || String(v).toLowerCase() === "true";

async function sheetAccess() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  if (!email || !key || !id) throw new Error("Falta configurar la conexión con Google Sheets.");
  const jwt = new JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  const { token } = await jwt.getAccessToken();
  if (!token) throw new Error("No se pudo autenticar la planilla.");
  const base = "https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(id);
  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const response = await fetch(base + "/values/" + encodeURIComponent("Catalogo!A:T") + "?valueRenderOption=UNFORMATTED_VALUE", { headers, cache: "no-store" });
  if (!response.ok) throw new Error("No se pudo leer Catalogo.");
  const payload = await response.json() as { values?: unknown[][] };
  const [header, ...rows] = payload.values ?? [];
  const expected = { 0: "sku", 1: "nombre", 9: "precio_publico", 10: "precio_mayorista", 11: "precio_promocional", 12: "costo", 13: "stock", 14: "publicado", 17: "promocion" };
  if (!header || Object.entries(expected).some(([i, value]) => header[Number(i)] !== value)) throw new Error("Cambió la estructura de Catalogo. No se escribió nada.");
  const products: Product[] = rows.flatMap((r, i) => typeof r[0] === "string" && r[0].trim() && asPrice(r[9]) !== null ? [{
    sku: r[0].trim(), name: String(r[1] ?? ""), publicPrice: asPrice(r[9])!, wholesale: asPrice(r[10]), cost: asPrice(r[12]), stock: asPrice(r[13]) ?? 0, price: asPrice(r[11]), active: flag(r[17]), published: flag(r[14]), row: i+2
  }] : []);
  return { products, base, headers };
}

export async function GET(request: Request) {
  try {
    if (!await requireAdmin(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    const { products } = await sheetAccess();
    return NextResponse.json({ products: products.filter(p => p.published || p.active).map(({ row, ...p }) => p) });
  } catch (e) {
    console.error("[offers] read", e instanceof Error ? e.message : "error");
    return NextResponse.json({ error: "No se pudo leer la configuración de ofertas." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let sheetUpdated = false;
  try {
    if (!await requireAdmin(request)) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || !("sku" in body) || !("price" in body) || typeof body.sku !== "string" ||
      (body.price !== null && (typeof body.price !== "number" || !Number.isFinite(body.price) || body.price <= 0 || !Number.isInteger(body.price)))) {
      return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
    }
    const { products, base, headers } = await sheetAccess();
    const matches = products.filter(p => p.sku === body.sku);
    if (matches.length !== 1) return NextResponse.json({ error: "SKU ausente o duplicado." }, { status: 409 });
    const p = matches[0];
    if (!p) return NextResponse.json({ error: "SKU no encontrado." }, { status: 404 });
    const price = body.price as number | null;
    if (price !== null && (!p.published || p.stock <= 0 || p.cost === null || price <= p.cost || price >= p.publicPrice || (p.wholesale !== null && price > p.wholesale))) {
      return NextResponse.json({ error: "La oferta necesita stock y un precio superior al costo, inferior al público y no mayor al mayorista." }, { status: 400 });
    }
    const write = await fetch(base + "/values:batchUpdate", {
      method: "POST", headers, body: JSON.stringify({ valueInputOption: "RAW", data: [
        { range: "Catalogo!L" + p.row, values: [[price ?? ""]] },
        { range: "Catalogo!R" + p.row, values: [[price !== null]] },
      ] })
    });
    if (!write.ok) throw new Error("No se pudo guardar la oferta.");
    sheetUpdated = true;
    const log = await runSheetSync({ fuente: "admin-ofertas" });
    if (log.estado !== "ok") throw new Error("Sincronización no completada.");
    revalidatePath("/");
    return NextResponse.json({ sheetUpdated, synced: true });
  } catch (e) {
    console.error("[offers] write", e instanceof Error ? e.message : "error");
    return NextResponse.json({ sheetUpdated, synced: false, error: sheetUpdated ? "Guardado en la planilla. Falta sincronizar y verificar la web." : "No se pudo guardar la oferta." }, { status: 500 });
  }
}

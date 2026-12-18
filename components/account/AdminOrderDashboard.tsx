"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { AdminOrderMessage } from "./AdminOrderMessage";
import { formatARS } from "@/lib/format";
import type { WhatsAppOrderItem, WhatsAppOrderRow } from "@/types/database";
type OrderStatus = WhatsAppOrderRow["estado"];
interface AdminOrder extends WhatsAppOrderRow { employee_actions?: string[]; email: string | null; role: string | null; service_local: string | null; whatsapp: string | null; customer_type: "INVITADO" | "TECNICO" | "MAYORISTA"; }
const statuses: ReadonlyArray<{ value: OrderStatus; label: string }> = [{ value: "NUEVO", label: "Nuevo" }, { value: "CONFIRMADO", label: "Confirmado" }, { value: "PREPARADO", label: "Preparado" }, { value: "ENTREGADO", label: "Entregado" }, { value: "CANCELADO", label: "Cancelado" }];
const statusClasses: Record<OrderStatus, string> = { NUEVO: "border-blue-200 bg-blue-50 text-blue-700", CONFIRMADO: "border-amber-200 bg-amber-50 text-amber-800", PREPARADO: "border-violet-200 bg-violet-50 text-violet-700", ENTREGADO: "border-green-200 bg-green-50 text-green-700", CANCELADO: "border-red-200 bg-red-50 text-red-700" };
function itemCount(items: WhatsAppOrderItem[]) { return items.reduce((total, item) => total + item.cantidad, 0); }

type TicketCopy = "both" | "customer" | "loop";
function orderReference(id: string) { return id.replace(/-/g, "").slice(0, 8).toUpperCase(); }
function printOrder(order: AdminOrder, copy: TicketCopy) {
 const popup = window.open("", "_blank", "width=440,height=780");
 if (!popup) throw new Error("Permití las ventanas emergentes para imprimir el pedido.");
 popup.opener = null;
 const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));
 const logo = new URL("/logo-loop.png", window.location.origin).href;
 const customer = order.service_local || order.customer_name;
 const date = new Date(order.created_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
 const ticket = (internal: boolean) => `<section class="ticket"><header><img src="${esc(logo)}" alt="LOOP REPUESTOS"><h1>LOOP REPUESTOS</h1><div>Gualeguay, Entre Ríos</div><h2>${internal ? "COPIA LOOP · PREPARACIÓN" : "COPIA CLIENTE"}</h2></header><div class="reference">Pedido #${esc(orderReference(order.id))}</div><div>Fecha: ${esc(date)}</div><div>Cliente: ${esc(customer)}</div><div>Localidad: ${esc(order.locality)}</div><div>Entrega: ${esc(order.delivery)}</div><div>Forma de pago prevista: ${esc(order.payment_method || "A coordinar")}</div>${internal ? `<div>Estado: ${esc(statuses.find((s) => s.value === order.estado)?.label || order.estado)}</div>` : ""}<hr><div class="items">${order.items.map((item) => `<div class="item">${internal ? '<span class="check"></span>' : ""}<div class="desc"><b><span class="qty">${esc(item.cantidad)}×</span> ${esc(item.nombre)}</b>${item.loop_offer_id?"<small>LOOP OFERTAS</small>":""}${internal ? `<small>SKU: ${esc(item.sku)}</small>` : ""}<small>${esc(formatARS(Number(item.subtotal) / (Number(item.cantidad) || 1)))} c/u</small></div><strong>${esc(formatARS(Number(item.subtotal)))}</strong></div>`).join("")}</div><hr><div>Unidades: ${esc(itemCount(order.items))}</div><div class="total">TOTAL: ${esc(formatARS(Number(order.total_estimated)))}</div>${internal ? `<hr><div class="checks">□ Preparado &nbsp; □ Cobrado &nbsp; □ Entregado</div><p>Preparado por: __________________</p><p>Controlado por: _________________</p>${order.notes ? `<p>Obs.: ${esc(order.notes)}</p>` : ""}` : '<p class="center">¡Gracias por elegir Loop!<br>looprepuestos.com.ar</p>'}<hr><div class="center">Documento no fiscal · Total estimado</div></section>`;
 const copies = copy === "both" ? [ticket(true), ticket(false)] : [ticket(copy === "loop")];
 popup.document.open();
 popup.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pedido LOOP</title><style>@page{margin:0}*{box-sizing:border-box}body{margin:0;background:#eee;color:#000;font:12px/1.35 Arial,sans-serif}.ticket{width:72mm;margin:12px auto;background:#fff;padding:3mm 2mm;overflow-wrap:anywhere}header,.center{text-align:center}header img{display:none;width:24mm;height:24mm;object-fit:contain;margin:0 auto 1mm;background:#fff}header img.ready{display:block}h1{font-size:14px;margin:1px 0}h2{font-size:13px;border-top:1px dashed #000;border-bottom:1px dashed #000;padding:4px 0;margin:5px 0}.reference{font-weight:800;font-size:14px;margin:2px 0}.qty{font-size:16px;font-weight:900;white-space:nowrap}hr{border:0;border-top:1px dashed #000;margin:7px 0}.item{display:flex;align-items:flex-start;gap:5px;margin:5px 0;break-inside:avoid}.desc{flex:1;min-width:0}.item strong{white-space:nowrap}.check{border:1px solid #000;width:14px;height:14px;flex:none;margin-top:3px}small{display:block;font-size:10px}.total{font-size:17px;font-weight:800}.checks{margin:8px 0}.toolbar{text-align:center;padding:12px}.toolbar button{font:inherit;padding:10px 18px;cursor:pointer}@media print{body{background:#fff}.toolbar{display:none}.ticket{margin:0 auto;page-break-after:always;break-after:page}.ticket:last-child{page-break-after:auto;break-after:auto}}</style></head><body><div class="toolbar"><button id="print-ticket" disabled>Imprimir / guardar PDF</button><p>Seleccioná papel de 80 mm, escala 100% y desactivá encabezados y pies del navegador.</p></div>${copies.join("")}</body></html>`);
 popup.document.close();
 const printButton = popup.document.getElementById("print-ticket") as HTMLButtonElement | null;
 printButton?.addEventListener("click", () => popup.print());
 // Convert the official image only for thermal tickets; leave the website asset untouched.
 const images = Array.from(popup.document.querySelectorAll<HTMLImageElement>("header img"));
 const original = new Image();
 const finish = () => { if (printButton) printButton.disabled = false; };
 const fallback = () => { for (const img of images) img.remove(); finish(); };
 original.onload = () => {
  try {
   const canvas = document.createElement("canvas");
   canvas.width = 256; canvas.height = 256;
   const ctx = canvas.getContext("2d", { willReadFrequently: true });
   if (!ctx) { fallback(); return; }
   ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 256, 256);
   const scale = Math.min(256 / original.naturalWidth, 256 / original.naturalHeight);
   const w = original.naturalWidth * scale, h = original.naturalHeight * scale;
   ctx.drawImage(original, (256-w)/2, (256-h)/2, w, h);
   const bitmap = ctx.getImageData(0, 0, 256, 256), pixels = bitmap.data;
   const gray = new Float32Array(256*256);
   const integral = new Float64Array(257*257);
   for (let y=0; y<256; y++) {
    let row=0;
    for (let x=0; x<256; x++) {
     const n=y*256+x, i=n*4;
     gray[n]=0.299*pixels[i]!+0.587*pixels[i+1]!+0.114*pixels[i+2]!;
     row+=gray[n]!; integral[(y+1)*257+x+1]=integral[y*257+x+1]!+row;
    }
   }
   for (let y=0; y<256; y++) for (let x=0; x<256; x++) {
    const x0=Math.max(0,x-12), x1=Math.min(256,x+13), y0=Math.max(0,y-12), y1=Math.min(256,y+13);
    const mean=(integral[y1*257+x1]!-integral[y0*257+x1]!-integral[y1*257+x0]!+integral[y0*257+x0]!)/((x1-x0)*(y1-y0));
    const n=y*256+x, i=n*4;
    const value=gray[n]!<90 || gray[n]!<Math.min(150,mean-17)?0:255;
    pixels[i]=pixels[i+1]=pixels[i+2]=value; pixels[i+3]=255;
   }
   ctx.putImageData(bitmap,0,0);
   const src=canvas.toDataURL("image/png");
   void Promise.all(images.map(async img => { img.src=src; await img.decode(); img.classList.add("ready"); })).then(finish,fallback);
  } catch { fallback(); }
 };
 original.onerror = fallback;
 original.src = logo;
}

export function AdminOrderDashboard({ session, employee = false }: { session: Session; employee?: boolean }) {
 const [orders, setOrders] = useState<AdminOrder[]>([]);
 const [filter, setFilter] = useState<"TODOS" | OrderStatus>("TODOS");
 const [loading, setLoading] = useState(true);
 const [updatingId, setUpdatingId] = useState("");
 const [error, setError] = useState("");
 const loadOrders = useCallback(async () => { setLoading(true); setError(""); try { const response = await fetch(employee ? "/api/employee/orders" : "/api/admin/orders", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" }); const payload = await response.json() as { orders?: AdminOrder[]; error?: string }; if (!response.ok) throw new Error(payload.error || "No se pudieron cargar los pedidos."); setOrders(payload.orders ?? []); } catch (e) { setError(e instanceof Error ? e.message : "No se pudieron cargar los pedidos."); } finally { setLoading(false); } }, [session.access_token, employee]);
 useEffect(() => { const frame = window.requestAnimationFrame(() => void loadOrders()); return () => window.cancelAnimationFrame(frame); }, [loadOrders]);
 const visibleOrders = useMemo(() => filter === "TODOS" ? orders : orders.filter((order) => order.estado === filter), [filter, orders]);
 const newCount = orders.filter((order) => order.estado === "NUEVO").length;
 const activeCount = orders.filter((order) => order.estado === "CONFIRMADO" || order.estado === "PREPARADO").length;
 const estimatedTotal = orders.filter((order) => order.estado !== "CANCELADO").reduce((total, order) => total + Number(order.total_estimated), 0);
 async function updateStatus(orderId: string, estado: OrderStatus) { setUpdatingId(orderId); setError(""); try { const response = await fetch("/api/admin/orders", { method: "POST", headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ orderId, estado }) }); const payload = await response.json() as { order?: WhatsAppOrderRow; error?: string }; if (!response.ok || !payload.order) throw new Error(payload.error || "No se pudo actualizar el pedido."); setOrders((current) => current.map((order) => order.id === orderId ? { ...order, ...payload.order } : order)); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo actualizar el pedido."); } finally { setUpdatingId(""); } }
 async function employeeAction(order: AdminOrder, action: "PREPARADO"|"ENTREGADO"|"COBRO_INFORMADO") {
  if(!employee || process.env.NEXT_PUBLIC_EMPLOYEE_OPERATIONS_ENABLED==="false")return;
  const method=action==="COBRO_INFORMADO"?window.prompt("Forma de pago efectivamente recibida: Efectivo o Transferencia",order.payment_method||""):null;
  if(action==="COBRO_INFORMADO"&&method!=="Efectivo"&&method!=="Transferencia")return;
  if(!window.confirm(action==="COBRO_INFORMADO"?"¿Informar el cobro total de "+formatARS(Number(order.total_estimated))+"? El dueño debe conciliarlo con caja.":"¿Informar esta operación al dueño?"))return;
  setUpdatingId(order.id);setError("");
  try{const r=await fetch("/api/employee/orders",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({orderId:order.id,action,method,amount:Number(order.total_estimated)})});const d=await r.json();if(!r.ok)throw Error(d.error);window.alert(action==="COBRO_INFORMADO"?"Cobro informado; pendiente de conciliación.":"Operación informada; pendiente de confirmación del dueño.");await loadOrders();}catch(e){setError(e instanceof Error?e.message:"No se pudo registrar.");}finally{setUpdatingId("");}
 }
 async function removeDuplicate(order: AdminOrder) {
  if (!window.confirm(`¿Quitar del panel el pedido de ${order.service_local || order.customer_name} del ${new Date(order.created_at).toLocaleString("es-AR")}?\n\nSolo hacelo si es un duplicado. El registro se conservará y no se modificará el stock.`)) return;
  setUpdatingId(order.id); setError("");
  try {
   const response = await fetch("/api/admin/orders", { method: "DELETE", headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.id }) });
   const payload = await response.json() as { ok?: boolean; error?: string };
   if (!response.ok || !payload.ok) throw new Error(payload.error || "No se pudo quitar el duplicado.");
   setOrders((current) => current.filter((item) => item.id !== order.id));
  } catch (e) { setError(e instanceof Error ? e.message : "No se pudo quitar el duplicado."); }
  finally { setUpdatingId(""); }
 }
 return <section className="mb-6 border-b border-borde pb-6"><div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="text-sm font-black text-texto">Pedidos registrados {newCount > 0 ? `· ${newCount} nuevos` : ""}</h3><p className="mt-1 text-[11px] text-texto-suave">{employee ? "Pedidos activos · Preparación e impresión. No modifica stock ni cobros." : "Mayoristas, técnicos con cuenta e invitados. No descuentan stock."}</p></div><button type="button" onClick={() => void loadOrders()} disabled={loading} className="rounded-lg border border-borde-fuerte px-3 py-2 text-xs font-bold text-texto">Actualizar</button></div>
 <div className="mb-3 grid grid-cols-3 gap-2"><div className="rounded-xl border border-blue-100 bg-blue-50 p-3"><p className="text-xs">Nuevos</p><p className="text-xl font-black">{newCount}</p></div><div className="rounded-xl border border-amber-100 bg-amber-50 p-3"><p className="text-xs">En curso</p><p className="text-xl font-black">{activeCount}</p></div>{!employee && <div className="rounded-xl border border-green-100 bg-green-50 p-3"><p className="text-xs">Estimado</p><p className="text-sm font-black">{formatARS(estimatedTotal)}</p></div>}</div>
 <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1"><button type="button" onClick={() => setFilter("TODOS")} className="rounded-full border px-3 py-1.5 text-xs">Todos</button>{statuses.filter(s => !employee || ["NUEVO","CONFIRMADO","PREPARADO"].includes(s.value)).map((s) => <button key={s.value} type="button" onClick={() => setFilter(s.value)} className={`rounded-full border px-3 py-1.5 text-xs ${filter === s.value ? statusClasses[s.value] : ""}`}>{s.label}</button>)}</div>
 {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}{loading ? <p>Cargando pedidos…</p> : visibleOrders.length === 0 ? <p>No hay pedidos en este estado.</p> : <div className="max-h-[34rem] space-y-3 overflow-y-auto">{visibleOrders.map((order) => <article key={order.id} className="rounded-xl border border-borde bg-white p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-black text-texto">{order.service_local || order.customer_name}</p>{order.service_local && order.service_local !== order.customer_name && <p className="text-xs">{order.customer_name}</p>}{!employee && <span className="inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold">{order.customer_type === "MAYORISTA" ? "Mayorista" : order.customer_type === "INVITADO" || !order.user_id ? "Invitado" : "Técnico con cuenta"}</span>}<p className="text-[11px] text-titanio">{new Date(order.created_at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}</p><p className="text-[11px] font-bold text-texto-suave" title={order.id}>Pedido #{orderReference(order.id)}</p></div><p className="shrink-0 text-sm font-black">{formatARS(Number(order.total_estimated))}</p></div>
 <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><p><strong>Entrega:</strong> {order.delivery}</p><p><strong>Pago:</strong> {order.payment_method || "A coordinar"}</p><p><strong>Localidad:</strong> {order.locality}</p><p><strong>Unidades:</strong> {itemCount(order.items)}</p></div><div className="mt-3 flex flex-wrap gap-2">{([{ value: "both", label: "Imprimir doble ticket" }, { value: "customer", label: "Copia cliente" }, { value: "loop", label: "Copia Loop" }] as const).map((option) => <button key={option.value} type="button" onClick={() => { try { setError(""); printOrder(order, option.value); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo abrir el ticket."); } }} className="rounded-lg border border-borde-fuerte px-3 py-2 text-xs font-bold text-texto">{option.label}</button>)}</div><details className="mt-3 border-t border-borde pt-3"><summary className="cursor-pointer text-xs font-bold text-acero-fuerte">Ver productos y contacto</summary><div className="mt-2 space-y-2">{order.items.map((item, index) => <p key={`${order.id}-${item.sku}-${index}`} className="text-xs">{item.cantidad}× {item.nombre}{item.loop_offer_id?" · Oferta":""} · {formatARS(item.subtotal)}</p>)}{order.email && <p className="text-xs">{order.email}</p>}{order.whatsapp && <p className="text-xs">Teléfono: <a href={`https://wa.me/${order.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="underline">{order.whatsapp}</a></p>}{order.notes && <p className="text-xs">Obs.: {order.notes}</p>}</div></details><div className="mt-3 flex items-center gap-2"><span className={`rounded-full border px-2 py-1 text-[10px] font-bold ${statusClasses[order.estado]}`}>{statuses.find((s) => s.value === order.estado)?.label}</span>{employee && !!order.employee_actions?.length && <p className="text-xs text-green-700">Informado: {order.employee_actions.map(a=>a==="PREPARADO"?"Preparado":a==="ENTREGADO"?"Entregado":"Cobro").join(" · ")}</p>}{employee && process.env.NEXT_PUBLIC_EMPLOYEE_OPERATIONS_ENABLED!=="false" && <div className="flex flex-wrap gap-2">{order.estado==="CONFIRMADO"&&!order.employee_actions?.includes("PREPARADO")&&<button type="button" disabled={!!updatingId} onClick={()=>void employeeAction(order,"PREPARADO")} className="rounded-lg border p-2 text-xs font-bold">Informar preparado</button>}{order.estado==="PREPARADO"&&!order.employee_actions?.includes("ENTREGADO")&&<button type="button" disabled={!!updatingId} onClick={()=>void employeeAction(order,"ENTREGADO")} className="rounded-lg border p-2 text-xs font-bold">Informar entregado</button>}{["CONFIRMADO","PREPARADO"].includes(order.estado)&&!order.employee_actions?.includes("COBRO_INFORMADO")&&<button type="button" disabled={!!updatingId} onClick={()=>void employeeAction(order,"COBRO_INFORMADO")} className="rounded-lg border p-2 text-xs font-bold">Informar cobro</button>}</div>}{!employee && <><button type="button" onClick={() => void removeDuplicate(order)} disabled={updatingId !== ""} className="ml-auto rounded-lg border border-red-200 px-2 py-2 text-xs font-bold text-red-700 disabled:opacity-50" aria-label={`Quitar pedido duplicado de ${order.customer_name}`}>Quitar duplicado</button><select value={order.estado} onChange={(e) => void updateStatus(order.id, e.target.value as OrderStatus)} disabled={updatingId !== ""} className="rounded-lg border p-2 text-xs" aria-label={`Estado del pedido de ${order.customer_name}`}>{statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></>}</div>{!employee && order.user_id && <AdminOrderMessage key={`${order.id}-${order.customer_message ?? ""}`} orderId={order.id} session={session} initialMessage={order.customer_message} />}</article>)}</div>}
 </section>;
}

import { NextResponse } from "next/server";
import { requireEmployee } from "@/lib/employee-auth";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Only a server-managed app_metadata flag grants operational access.
// Never accept a role or user ID supplied by the browser.
export async function GET(request: Request) {
 const access=await requireEmployee(request);
 if(!access)return NextResponse.json({error:"No autorizado."},{status:403});
 const {db}=access;
 const {data:orders,error:ordersError} = await db.from("whatsapp_orders")
  .select("id,user_id,customer_name,locality,delivery,payment_method,items,total_estimated,estado,created_at,updated_at")
  .eq("hidden_by_admin",false).in("estado",["NUEVO","CONFIRMADO","PREPARADO"])
  .order("created_at",{ascending:false}).limit(100);
 if (ordersError) return NextResponse.json({error:"No se pudieron cargar los pedidos."},{status:500});
 const ids = [...new Set((orders ?? []).map(o=>o.user_id).filter((id):id is string=>typeof id==="string" && id.length>0))];
 const names = new Map<string,string>();
 if (ids.length) {
  const {data:accounts,error:accountsError}=await db.from("account_requests").select("user_id,service_local,created_at").in("user_id",ids).order("created_at",{ascending:false});
  if(accountsError) return NextResponse.json({error:"No se pudieron cargar los clientes."},{status:500});
  for(const account of accounts ?? []) if(account.service_local && !names.has(account.user_id)) names.set(account.user_id,account.service_local);
 }
 const safeOrders=(orders??[]).map(o=>({id:o.id,user_id:null,customer_name:o.customer_name,locality:o.locality,delivery:o.delivery,payment_method:o.payment_method,items:Array.isArray(o.items)?o.items.map((item:{sku:string;nombre:string;cantidad:number;precio_unitario:number;subtotal:number})=>({sku:item.sku,nombre:item.nombre,cantidad:item.cantidad,precio_unitario:item.precio_unitario,subtotal:item.subtotal})):[],total_estimated:o.total_estimated,estado:o.estado,created_at:o.created_at,updated_at:o.updated_at,notes:null,email:null,role:null,whatsapp:null,service_local:names.get(o.user_id)??null,customer_type:o.user_id?"TECNICO":"INVITADO"}));
 return NextResponse.json({orders:safeOrders},{headers:{"Cache-Control":"private, no-store"}});
}

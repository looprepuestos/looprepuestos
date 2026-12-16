import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Only a server-managed app_metadata flag grants operational access.
// Never accept a role or user ID supplied by the browser.
export async function GET(request: Request) {
 const token = request.headers.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
 if (!token) return NextResponse.json({error:"No autorizado."},{status:401});
 const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
 const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
 if (!url || !anon || !secret) return NextResponse.json({error:"Servicio no disponible."},{status:503});
 const auth = createClient(url, anon, {auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error} = await auth.auth.getUser(token);
 if (error || !data.user || data.user.app_metadata?.loop_employee !== true) return NextResponse.json({error:"No autorizado."},{status:403});
 // Privileged client remains server-only; use narrow read queries and explicit DTOs.
 const db = createClient(url, secret,{auth:{persistSession:false,autoRefreshToken:false}});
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

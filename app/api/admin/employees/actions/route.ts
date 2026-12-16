import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { employeeService } from "@/lib/employee-auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  const admin=await requireAdmin(request);
  if(!admin)return NextResponse.json({error:"No autorizado."},{status:403});
  const db=employeeService();
  const {data,error}=await db.from("employee_order_actions").select("id,actor_id,order_id,action,amount,payment_method,created_at").order("created_at",{ascending:false}).limit(100);
  if(error)throw error;
  const actorIds=[...new Set((data??[]).map(a=>a.actor_id))],orderIds=[...new Set((data??[]).map(a=>a.order_id))];
  const names=new Map<string,string>(),orders=new Map<string,{customer:string;estado:string}>();
  if(actorIds.length){const r=await db.from("profiles").select("id,nombre,email").in("id",actorIds);if(r.error)throw r.error;for(const p of r.data??[])names.set(p.id,p.nombre||p.email);}
  if(orderIds.length){const r=await db.from("whatsapp_orders").select("id,customer_name,estado").in("id",orderIds);if(r.error)throw r.error;for(const o of r.data??[])orders.set(o.id,{customer:o.customer_name,estado:o.estado});}
  return NextResponse.json({actions:(data??[]).map(a=>({...a,actor:names.get(a.actor_id)??"Empleado",customer:orders.get(a.order_id)?.customer??"Pedido",estado:orders.get(a.order_id)?.estado??""}))},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"No se pudo cargar el historial."},{status:500});}
}

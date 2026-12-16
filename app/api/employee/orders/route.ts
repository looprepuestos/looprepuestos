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
  .eq("hidden_by_admin",false).eq("hidden_by_customer",false).in("estado",["NUEVO","CONFIRMADO","PREPARADO"])
  .order("created_at",{ascending:false}).limit(100);
 if (ordersError) return NextResponse.json({error:"No se pudieron cargar los pedidos."},{status:500});
 const ids = [...new Set((orders ?? []).map(o=>o.user_id).filter((id):id is string=>typeof id==="string" && id.length>0))];
 const names = new Map<string,string>();
 if (ids.length) {
  const {data:accounts,error:accountsError}=await db.from("account_requests").select("user_id,service_local,created_at").in("user_id",ids).order("created_at",{ascending:false});
  if(accountsError) return NextResponse.json({error:"No se pudieron cargar los clientes."},{status:500});
  for(const account of accounts ?? []) if(account.service_local && !names.has(account.user_id)) names.set(account.user_id,account.service_local);
 }
 const actionMap=new Map<string,string[]>();
 const orderIds=(orders??[]).map(o=>o.id);
 if(orderIds.length){
  const {data:actions,error:actionsError}=await db.from("employee_order_actions").select("order_id,action").in("order_id",orderIds);
  if(actionsError)return NextResponse.json({error:"No se pudo verificar el historial."},{status:500});
  for(const a of actions??[])actionMap.set(a.order_id,[...(actionMap.get(a.order_id)??[]),a.action]);
 }
 const safeOrders=(orders??[]).map(o=>({id:o.id,employee_actions:actionMap.get(o.id)??[],user_id:null,customer_name:o.customer_name,locality:o.locality,delivery:o.delivery,payment_method:o.payment_method,items:Array.isArray(o.items)?o.items.map((item:{sku:string;nombre:string;cantidad:number;precio_unitario:number;subtotal:number})=>({sku:item.sku,nombre:item.nombre,cantidad:item.cantidad,precio_unitario:item.precio_unitario,subtotal:item.subtotal})):[],total_estimated:o.total_estimated,estado:o.estado,created_at:o.created_at,updated_at:o.updated_at,notes:null,email:null,role:null,whatsapp:null,service_local:names.get(o.user_id)??null,customer_type:o.user_id?"TECNICO":"INVITADO"}));
 return NextResponse.json({orders:safeOrders},{headers:{"Cache-Control":"private, no-store"}});
}

export async function POST(request:Request){
 if(process.env.NEXT_PUBLIC_EMPLOYEE_OPERATIONS_ENABLED==="false")return NextResponse.json({error:"Módulo aún no habilitado."},{status:503});
 try{
  const access=await requireEmployee(request);
  if(!access)return NextResponse.json({error:"No autorizado."},{status:403});
  const body=await request.json();
  if(!body||typeof body.orderId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.orderId)||!["PREPARADO","ENTREGADO","COBRO_INFORMADO"].includes(body.action))return NextResponse.json({error:"Operación inválida."},{status:400});
  const payment=body.action==="COBRO_INFORMADO";
  if(payment&&(!Number.isFinite(body.amount)||body.amount<=0||!["Efectivo","Transferencia"].includes(body.method)))return NextResponse.json({error:"Cobro inválido."},{status:400});
  const {error}=await access.db.rpc("record_employee_order_action",{p_actor:access.actorId,p_order:body.orderId,p_action:body.action,p_amount:payment?body.amount:null,p_method:payment?body.method:null});
  if(error)return NextResponse.json({error:"Operación no registrada: verificá el estado del pedido y la habilitación del módulo."},{status:409});
  return NextResponse.json({ok:true},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"No se pudo registrar la operación."},{status:500});}
}

import { NextResponse } from "next/server";
import { requireEmployee } from "@/lib/employee-auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  const access=await requireEmployee(request);
  if(!access)return NextResponse.json({error:"No autorizado."},{status:403});
  const q=(new URL(request.url).searchParams.get("q")??"").trim().slice(0,80);
  if(q.length<2)return NextResponse.json({products:[]});
  const safe=q.replace(/[%_\\]/g," ");
  const {data,error}=await access.db.from("products").select("sku,nombre,stock_efectivo").eq("publicado",true).ilike("nombre","%"+safe+"%").order("nombre").limit(60);
  if(error)throw error;
  return NextResponse.json({products:(data??[]).map(p=>({sku:p.sku,nombre:p.nombre,stock:Number(p.stock_efectivo)}))},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"No se pudo consultar stock."},{status:500});}
}

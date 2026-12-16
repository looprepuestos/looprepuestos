import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { employeeService } from "@/lib/employee-auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  const admin=await requireAdmin(request);
  if(!admin)return NextResponse.json({error:"No autorizado."},{status:403});
  const body=await request.json();
  const email=typeof body?.email==="string"?body.email.trim().toLowerCase():"";
  if(!/^[^\s@%_\\]+@[^\s@%_\\]+\.[^\s@%_\\]+$/.test(email)||email.length>254||!["lookup","activate","revoke"].includes(body?.action))return NextResponse.json({error:"Datos inválidos."},{status:400});
  const db=employeeService();
  const {data:profile,error}=await db.from("profiles").select("id,email,nombre,role").ilike("email",email).maybeSingle();
  if(error||!profile||profile.id===admin.adminId||profile.role!=="PUBLICO")return NextResponse.json({error:"La cuenta debe existir y ser una cuenta pública exclusiva del empleado."},{status:400});
  const current=await db.auth.admin.getUserById(profile.id);
  if(current.error||!current.data.user||current.data.user.email?.toLowerCase()!==email||!current.data.user.email_confirmed_at)return NextResponse.json({error:"No se pudo verificar la cuenta."},{status:400});
  let active=current.data.user.app_metadata?.loop_employee===true;
  if(body.action!=="lookup"){
   active=body.action==="activate";
   const result=await db.auth.admin.updateUserById(profile.id,{app_metadata:{loop_employee:active}});
   if(result.error||result.data.user?.app_metadata?.loop_employee!==active)throw Error("No se pudo actualizar el acceso.");
   console.info("[employee-access]",{actor:admin.adminId,target:profile.id,active});
  }
  return NextResponse.json({employee:{email:profile.email,name:profile.nombre,active}},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"No se pudo gestionar el acceso."},{status:500});}
}

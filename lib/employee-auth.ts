import "server-only";
import { createClient } from "@supabase/supabase-js";
export function employeeService() {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key) throw new Error("Servicio no configurado.");
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
export async function requireEmployee(request:Request) {
 const token=request.headers.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
 if(!token)return null;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key)throw new Error("Servicio no configurado.");
 const auth=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await auth.auth.getUser(token);
 if(error||!data.user)return null;
 const db=employeeService();
 // Fetch fresh server-managed metadata even for an existing session.
 const current=await db.auth.admin.getUserById(data.user.id);
 if(current.error||current.data.user?.app_metadata?.loop_employee!==true)return null;
 const profile=await db.from("profiles").select("role").eq("id",data.user.id).maybeSingle();
 if(profile.error||profile.data?.role!=="PUBLICO")return null;
 return {db,actorId:data.user.id};
}

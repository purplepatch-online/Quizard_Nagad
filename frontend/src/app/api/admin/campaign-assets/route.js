import { cookies } from 'next/headers'
export const runtime='nodejs'
export const maxDuration=120
export async function POST(request){
 const token=(await cookies()).get('quizard_admin_token')?.value
 if(!token)return Response.json({error:'Admin login required.'},{status:401})
 if(Number(request.headers.get('content-length')||0)>51*1024*1024)return Response.json({error:'Upload limit is 50 MB.'},{status:413})
 try{
  const response=await fetch(`${process.env.NEXT_PUBLIC_BASE_URL||'http://localhost:5001'}/api/admin/campaigns/assets`,{
   method:'POST',headers:{Authorization:`Token ${token}`},body:await request.formData()})
  return Response.json(await response.json(),{status:response.status})
 }catch{return Response.json({error:'Upload failed. Please try again.'},{status:502})}
}

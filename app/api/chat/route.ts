import { randomUUID } from "node:crypto";
import { runRoom, type ReasoningLevel, type RoomAttachment } from "@/lib/ai-room-orchestrator";
import { consumeRoomRateLimit, ensureRoomSession, loadRoomHistory, saveAgentRuns, saveRoomMessage } from "@/lib/ai-room-memory";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;

function json(data:unknown,status=200) {
  return Response.json(data,{status,headers:{"Cache-Control":"no-store, max-age=0"}});
}
function isUuid(value:string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
async function getAuthContext() {
  const supabase=await getSupabaseServerClient();
  const {data,error}=await supabase.auth.getUser();
  if(error) {
    const status=(error as {status?:number}).status;
    if(status && status<500) return null;
    throw new Error("Supabase Auth doğrulama hizmeti yanıt vermedi.");
  }
  return !data.user?null:{supabase,user:data.user};
}
async function readAttachments(files:File[]):Promise<RoomAttachment[]> {
  if(files.length>5) throw new Error("Bir mesaja en fazla 5 dosya ekleyebilirsin.");
  if(files.reduce((total,file)=>total+file.size,0)>3*1024*1024) throw new Error("Eklerin toplam boyutu 3 MB sınırını aşamaz.");
  const attachments:RoomAttachment[]=[];
  for(const file of files) {
    if(file.size>2*1024*1024) throw new Error(`${file.name}: dosya 2 MB sınırını aşamaz.`);
    const ext=file.name.toLowerCase().split(".").pop()||"";
    const textLike=file.type.startsWith("text/")||["txt","md","json","csv","js","jsx","ts","tsx","py","html","css","sql","xml","yaml","yml","log","sh"].includes(ext);
    if(textLike) attachments.push({name:file.name,mimeType:file.type||"text/plain",kind:"text",text:(await file.text()).slice(0,24000)});
    else if(file.type.startsWith("image/")&&["image/png","image/jpeg","image/webp","image/gif"].includes(file.type))
      attachments.push({name:file.name,mimeType:file.type,kind:"image",data:Buffer.from(await file.arrayBuffer()).toString("base64")});
    else if(file.type==="application/pdf"||ext==="pdf")
      attachments.push({name:file.name,mimeType:"application/pdf",kind:"pdf",data:Buffer.from(await file.arrayBuffer()).toString("base64")});
    else throw new Error(`${file.name}: PNG/JPG/WebP/GIF, PDF, metin veya kod dosyası ekle.`);
  }
  return attachments;
}

export async function GET(request:Request) {
  let auth: Awaited<ReturnType<typeof getAuthContext>>;
  try { auth=await getAuthContext(); }
  catch { return json({error:"Oturum doğrulanırken sunucu hatası oluştu. Biraz sonra tekrar dene."},503); }
  if(!auth) return json({error:"Sohbet geçmişi için giriş yapmalısın."},401);
  const sessionId=new URL(request.url).searchParams.get("sessionId")||"";
  if(!isUuid(sessionId)) return json({error:"Geçersiz sohbet oturumu."},400);
  try {
    return json({messages:await loadRoomHistory(auth.supabase,sessionId,auth.user.id)});
  } catch(error) {
    return json({error:error instanceof Error?error.message:"Sohbet geçmişi yüklenemedi."},403);
  }
}

export async function POST(request:Request) {
  const origin=request.headers.get("origin");
  if(origin) {
    try {if(new URL(origin).origin!==new URL(request.url).origin)return json({error:"Bu isteğe izin verilmiyor."},403);}
    catch {return json({error:"Geçersiz istek kaynağı."},400);}
  }
  let auth: Awaited<ReturnType<typeof getAuthContext>>;
  try { auth=await getAuthContext(); }
  catch { return json({error:"Oturum doğrulanırken sunucu hatası oluştu. Biraz sonra tekrar dene."},503); }
  if(!auth) return json({error:"Mesaj göndermek için hesabına giriş yapmalısın."},401);

  const contentType=request.headers.get("content-type")||"";
  let rawMessage:unknown="";
  let rawSessionId:unknown="";
  let rawReasoning:unknown="medium";
  let uploadedFiles:File[]=[];

  try {
    if(contentType.includes("application/json")) {
      const body=await request.json() as Record<string,unknown>;
      rawMessage=body.message;
      rawSessionId=body.sessionId;
      rawReasoning=body.reasoning??"medium";
    } else {
      const form=await request.formData();
      rawMessage=form.get("message");
      rawSessionId=form.get("sessionId");
      rawReasoning=form.get("reasoning")??"medium";
      uploadedFiles=form.getAll("files").filter((entry):entry is File=>entry instanceof File&&entry.size>0);
    }
  } catch {
    return json({error:"İstek gövdesi okunamadı. Sayfayı yenileyip tekrar dene."},400);
  }

  const typedMessage=typeof rawMessage==="string"?rawMessage.trim():"";
  const sessionId=typeof rawSessionId==="string"?rawSessionId:"";
  const rawReasoningValue=typeof rawReasoning==="string"?rawReasoning:"medium";
  const reasoning:ReasoningLevel=["low","medium","high","very-high"].includes(rawReasoningValue)?rawReasoningValue as ReasoningLevel:"medium";

  if(typedMessage.length>4000) {
    return json({error:`Mesajın ${typedMessage.length} karakter. Sınır 4.000 karakter; mesajı kısaltıp yeniden gönder.`},413);
  }
  if(!typedMessage && uploadedFiles.length===0) {
    return json({error:"Mesaj içeriği sunucuya boş ulaştı. Metni yeniden yazıp gönder veya bir dosya ekle."},400);
  }
  const message=typedMessage||"Ekli dosyaları incele.";

  let attachments:RoomAttachment[];
  try {attachments=await readAttachments(uploadedFiles);}
  catch(error){return json({error:error instanceof Error?error.message:"Dosya okunamadı."},400);}
  if(!isUuid(sessionId))return json({error:"Geçersiz sohbet oturumu. Sayfayı yenileyip yeni sohbet aç."},400);

  let history:Array<{role:"user"|"assistant";text:string}>=[];
  try {
    const allowed=await consumeRoomRateLimit(auth.supabase);
    if(!allowed)return json({error:"İstek sınırına ulaşıldı. Bir dakika sonra tekrar dene."},429);
    await ensureRoomSession(auth.supabase,sessionId,auth.user.id);
    history=await loadRoomHistory(auth.supabase,sessionId,auth.user.id);
    const summary=attachments.length?"\n\n[Ekler: "+attachments.map(item=>item.name).join(", ")+"]":"";
    await saveRoomMessage(auth.supabase,sessionId,auth.user.id,"user",message+summary);
  } catch(error) {
    return json({error:error instanceof Error?error.message:"Ortak hafızaya erişilemedi."},503);
  }

  const requestId=randomUUID();
  const encoder=new TextEncoder();
  const stream=new ReadableStream<Uint8Array>({
    start(controller) {
      const send=(payload:unknown)=>{try{controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));}catch{}};
      void (async()=>{
        try {
          send({type:"phase",phase:"İstek ULTRON'a iletildi",requestId,startedAt:Date.now()});
          const result=await runRoom(message,history,reasoning,attachments,send);
          let memorySaved=true;
          try {
            await saveAgentRuns(auth.supabase,sessionId,auth.user.id,requestId,result.agentOutputs);
            await saveRoomMessage(auth.supabase,sessionId,auth.user.id,"assistant",result.reply);
          } catch {memorySaved=false;}
          send({type:"complete",...result,requestId,memorySaved,finishedAt:Date.now()});
        } catch(error) {
          send({type:"error",message:error instanceof Error?error.message:"ULTRON işlemi tamamlayamadı.",requestId});
        } finally {try {controller.close();} catch { /* Client may have closed the stream. */ }}
      })();
    }
  });
  return new Response(stream,{headers:{
    "Content-Type":"text/event-stream; charset=utf-8",
    "Cache-Control":"no-cache, no-transform",
    Connection:"keep-alive",
    "X-Accel-Buffering":"no"
  }});
}

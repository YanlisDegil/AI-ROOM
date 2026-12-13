import { randomUUID } from "node:crypto";
import { runRoom, type ReasoningLevel, type RoomAttachment } from "@/lib/ai-room-orchestrator";
import { consumeRoomRateLimit, ensureRoomSession, loadRoomHistory, saveAgentRuns, saveRoomMessage } from "@/lib/ai-room-memory";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSameOriginMutation } from "@/lib/http-security";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;

const MAX_REQUEST_BYTES = 4.5 * 1024 * 1024;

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
async function readBoundedRequest(request:Request,maxBytes:number):Promise<Request|null> {
  const reader=request.body?.getReader();
  if(!reader) return new Request(request.url,{method:"POST",headers:request.headers,body:new Blob([])});
  const chunks:Uint8Array[]=[];
  let total=0;
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      total+=value.byteLength;
      if(total>maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bodyBuffer=new ArrayBuffer(total);
  const bodyView=new Uint8Array(bodyBuffer);
  let offset=0;
  for(const chunk of chunks) {
    bodyView.set(chunk,offset);
    offset+=chunk.byteLength;
  }
  return new Request(request.url,{method:"POST",headers:request.headers,body:new Blob([bodyBuffer])});
}

async function readAttachments(files:File[]):Promise<RoomAttachment[]> {
  if(files.length>5) throw new Error("Bir mesaja en fazla 5 dosya ekleyebilirsin.");
  if(files.reduce((total,file)=>total+file.size,0)>3*1024*1024) throw new Error("Eklerin toplam boyutu 3 MB sınırını aşamaz.");
  const attachments:RoomAttachment[]=[];
  for(const file of files) {
    if(file.size>2*1024*1024) throw new Error(`${file.name}: dosya 2 MB sınırını aşamaz.`);
    const ext=file.name.toLowerCase().split(".").pop()||"";
    const safeName=file.name.replace(/[\u0000-\u001f\u007f<>\[\]]/g,"_").slice(0,120);
    const textLike=file.type.startsWith("text/")||["txt","md","json","csv","js","jsx","ts","tsx","py","html","css","sql","xml","yaml","yml","log","sh"].includes(ext);
    if(textLike) {
      attachments.push({name:safeName,mimeType:file.type||"text/plain",kind:"text",text:(await file.text()).slice(0,24000)});
    } else if(file.type.startsWith("image/")&&["image/png","image/jpeg","image/webp","image/gif"].includes(file.type)) {
      const bytes=new Uint8Array(await file.arrayBuffer());
      const isPng=bytes.length>=8&&[137,80,78,71,13,10,26,10].every((value,index)=>bytes[index]===value);
      const isJpeg=bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
      const isGif=bytes.length>=6&&new TextDecoder().decode(bytes.slice(0,6)).match(/^GIF8[79]a$/);
      const isWebp=bytes.length>=12&&new TextDecoder().decode(bytes.slice(0,4))==="RIFF"&&new TextDecoder().decode(bytes.slice(8,12))==="WEBP";
      const valid=(file.type==="image/png"&&isPng)||(file.type==="image/jpeg"&&isJpeg)||(file.type==="image/gif"&&isGif)||(file.type==="image/webp"&&isWebp);
      if(!valid) throw new Error(`${safeName}: dosya içeriği seçilen görsel türüyle eşleşmiyor.`);
      attachments.push({name:safeName,mimeType:file.type,kind:"image",data:Buffer.from(bytes).toString("base64")});
    } else if(file.type==="application/pdf"||ext==="pdf") {
      const bytes=new Uint8Array(await file.arrayBuffer());
      if(bytes.length<5||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")
        throw new Error(`${safeName}: geçerli PDF imzası bulunamadı.`);
      attachments.push({name:safeName,mimeType:"application/pdf",kind:"pdf",data:Buffer.from(bytes).toString("base64")});
    } else throw new Error(`${safeName}: PNG/JPG/WebP/GIF, PDF, metin veya kod dosyası ekle.`);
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
  if(!isSameOriginMutation(request)) return json({error:"Bu istek güvenilir bir aynı-kaynak tarayıcı bağlamından gelmeli."},403);
  const contentLength=Number(request.headers.get("content-length")||0);
  if(contentLength>MAX_REQUEST_BYTES) return json({error:"İstek gövdesi 4,5 MB sınırını aşıyor."},413);
  let auth: Awaited<ReturnType<typeof getAuthContext>>;
  try { auth=await getAuthContext(); }
  catch { return json({error:"Oturum doğrulanırken sunucu hatası oluştu. Biraz sonra tekrar dene."},503); }
  if(!auth) return json({error:"Mesaj göndermek için hesabına giriş yapmalısın."},401);
  try {
    const allowed=await consumeRoomRateLimit(auth.supabase);
    if(!allowed)return json({error:"İstek sınırına ulaşıldı. Bir dakika sonra tekrar dene."},429);
  } catch(error) {
    return json({error:error instanceof Error?error.message:"İstek limiti kontrol edilemedi."},503);
  }

  const contentType=request.headers.get("content-type")||"";
  if(!contentType.includes("application/json")&&!contentType.includes("multipart/form-data"))
    return json({error:"Desteklenmeyen içerik türü."},415);
  let rawMessage:unknown="";
  let rawSessionId:unknown="";
  let rawReasoning:unknown="medium";
  let uploadedFiles:File[]=[];

  let boundedRequest:Request|null;
  try { boundedRequest=await readBoundedRequest(request,MAX_REQUEST_BYTES); }
  catch { return json({error:"İstek gövdesi okunamadı."},400); }
  if(!boundedRequest) return json({error:"İstek gövdesi 4,5 MB sınırını aşıyor."},413);

  try {
    if(contentType.includes("application/json")) {
      const body=await boundedRequest.json() as Record<string,unknown>;
      rawMessage=body.message;
      rawSessionId=body.sessionId;
      rawReasoning=body.reasoning??"medium";
    } else {
      const form=await boundedRequest.formData();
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
    await ensureRoomSession(auth.supabase,sessionId,auth.user.id);
    history=await loadRoomHistory(auth.supabase,sessionId,auth.user.id);
    const summary=attachments.length?"\n\n[Ekler: "+attachments.map(item=>item.name).join(", ")+"]":"";
    await saveRoomMessage(auth.supabase,sessionId,auth.user.id,"user",message+summary);
  } catch(error) {
    return json({error:error instanceof Error?error.message:"Ortak hafızaya erişilemedi."},503);
  }

  const requestId=randomUUID();
  const encoder=new TextEncoder();
  const abortController=new AbortController();
  const abortFromRequest=()=>abortController.abort(request.signal.reason);
  if(request.signal.aborted) abortFromRequest();
  else request.signal.addEventListener("abort",abortFromRequest,{once:true});
  const stream=new ReadableStream<Uint8Array>({
    start(controller) {
      const send=(payload:unknown)=>{try{controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));}catch{}};
      void (async()=>{
        try {
          send({type:"phase",phase:"İstek ULTRON'a iletildi",requestId,startedAt:Date.now()});
          const result=await runRoom(message,history,reasoning,attachments,send,abortController.signal);
          if(abortController.signal.aborted) return;
          let memorySaved=true;
          try {
            await saveAgentRuns(auth.supabase,sessionId,auth.user.id,requestId,result.agentOutputs);
            if(!abortController.signal.aborted) await saveRoomMessage(auth.supabase,sessionId,auth.user.id,"assistant",result.reply);
          } catch {memorySaved=false;}
          if(!abortController.signal.aborted) send({type:"complete",...result,requestId,memorySaved,finishedAt:Date.now()});
        } catch(error) {
          if(!abortController.signal.aborted) send({type:"error",message:error instanceof Error?error.message:"ULTRON işlemi tamamlayamadı.",requestId});
        } finally {
          request.signal.removeEventListener("abort",abortFromRequest);
          if(!abortController.signal.aborted) { try { controller.close(); } catch { /* Stream already closed. */ } }
        }
      })();
    },
    cancel() {
      abortController.abort(new DOMException("İstemci akışı kapattı.","AbortError"));
    }
  });
  return new Response(stream,{headers:{
    "Content-Type":"text/event-stream; charset=utf-8",
    "Cache-Control":"no-cache, no-transform",
    Connection:"keep-alive",
    "X-Accel-Buffering":"no"
  }});
}

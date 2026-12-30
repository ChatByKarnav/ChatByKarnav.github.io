const APPWRITE_ENDPOINT='https://nyc.cloud.appwrite.io/v1';
const APPWRITE_PROJECT='6af69d7f00178e3e64c2';
const ALLOWED_ORIGIN='https://chatbykarnav.github.io';

const json=(payload,status=200)=>new Response(JSON.stringify(payload),{
  status,
  headers:{
    'Content-Type':'application/json',
    'Access-Control-Allow-Origin':ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type, X-Appwrite-JWT',
    'Vary':'Origin'
  }
});
const b64u=value=>btoa(String.fromCharCode(...new Uint8Array(value))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const unb64=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));

async function identify(req){
  const jwt=req.headers.get('X-Appwrite-JWT');
  if(!jwt||jwt.length>8192)throw Error('unauthorized');
  const response=await fetch(`${APPWRITE_ENDPOINT}/account`,{headers:{'X-Appwrite-Project':APPWRITE_PROJECT,'X-Appwrite-JWT':jwt}});
  if(!response.ok)throw Error('unauthorized');
  const user=await response.json();
  if(!user.$id)throw Error('unauthorized');
  return user;
}
async function hkdf(ikm,salt,info,length){
  const key=await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},key,length*8));
}
async function encryptSubscription(subscription,payload){
  const receiverBytes=unb64(subscription.keys.p256dh);
  const auth=unb64(subscription.keys.auth);
  const receiver=await crypto.subtle.importKey('raw',receiverBytes,{name:'ECDH',namedCurve:'P-256'},false,[]);
  const sender=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:receiver},sender.privateKey,256));
  const senderPublic=new Uint8Array(await crypto.subtle.exportKey('raw',sender.publicKey));
  const info=new Uint8Array([...new TextEncoder().encode('WebPush: info\0'),...receiverBytes,...senderPublic]);
  const ikm=await hkdf(shared,auth,info,32);
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const key=await hkdf(ikm,salt,new TextEncoder().encode('Content-Encoding: aes128gcm\0'),16);
  const nonce=await hkdf(ikm,salt,new TextEncoder().encode('Content-Encoding: nonce\0'),12);
  const aesKey=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);
  const plaintext=new Uint8Array([...new TextEncoder().encode(JSON.stringify(payload)),2]);
  const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},aesKey,plaintext));
  const output=new Uint8Array(21+senderPublic.length+ciphertext.length);
  output.set(salt);
  output.set([0,0,16,0],16);
  output[20]=senderPublic.length;
  output.set(senderPublic,21);
  output.set(ciphertext,21+senderPublic.length);
  return output;
}
async function sendPush(subscription,env){
  const endpoint=new URL(subscription.endpoint);
  const privateKey=await crypto.subtle.importKey('jwk',{
    kty:'EC',crv:'P-256',x:env.VAPID_PUBLIC_X,y:env.VAPID_PUBLIC_Y,d:env.VAPID_PRIVATE_KEY,ext:true
  },{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const encode=value=>b64u(new TextEncoder().encode(value));
  const header=encode(JSON.stringify({typ:'JWT',alg:'ES256'}));
  const claims=encode(JSON.stringify({aud:endpoint.origin,exp:Math.floor(Date.now()/1000)+3600,sub:'mailto:karnavgandhi21@gmail.com'}));
  const unsigned=`${header}.${claims}`;
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,new TextEncoder().encode(unsigned));
  const token=`${unsigned}.${b64u(signature)}`;
  const body=await encryptSubscription(subscription,{
    title:'ChatByKarnav',
    body:'You have a new notification.',
    url:'/'
  });
  return fetch(subscription.endpoint,{
    method:'POST',
    headers:{
      Authorization:`vapid t=${token}, k=${env.VAPID_PUBLIC_KEY}`,
      'Content-Encoding':'aes128gcm',
      'Content-Type':'application/octet-stream',
      TTL:'60',
      Urgency:'normal'
    },
    body
  });
}
function validSubscription(subscription){
  return !!subscription&&typeof subscription.endpoint==='string'&&subscription.endpoint.startsWith('https://')&&
    subscription.endpoint.length<=2048&&typeof subscription.keys?.p256dh==='string'&&
    typeof subscription.keys?.auth==='string';
}
async function readSubscriptions(kv,uid){
  const raw=await kv.get(`user:${uid}`);
  if(!raw)return [];
  try{
    const parsed=JSON.parse(raw);
    if(Array.isArray(parsed))return parsed.filter(validSubscription);
    return validSubscription(parsed)?[parsed]:[];
  }catch(_){return [];}
}
async function writeSubscriptions(kv,uid,subscriptions){
  if(!subscriptions.length)await kv.delete(`user:${uid}`);
  else await kv.put(`user:${uid}`,JSON.stringify(subscriptions),{expirationTtl:15552000});
}

export default{async fetch(req,env){
  const url=new URL(req.url),path=url.pathname,origin=req.headers.get('Origin')||'';
  if(req.method==='OPTIONS')return new Response(null,{headers:{
    'Access-Control-Allow-Origin':ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type, X-Appwrite-JWT'
  }});
  if(path!=='/send'&&origin!==ALLOWED_ORIGIN)return json({ok:false,error:'origin_not_allowed'},403);
  if(req.method!=='POST')return json({ok:false,error:'method_not_allowed'},405);
  let body;
  try{body=await req.json();}catch(_){return json({ok:false,error:'invalid_json'},400);}
  try{
    if(path==='subscribe'||path==='/subscribe'||path==='unsubscribe'||path==='/unsubscribe'){
      const normalized=path.replace(/^\//,'');
      const user=await identify(req);
      const incoming=body.subscription;
      if(!validSubscription(incoming))return json({ok:false,error:'invalid_subscription'},400);
      const existing=await readSubscriptions(env.PUSH_SUBSCRIPTIONS,user.$id);
      const remaining=existing.filter(item=>item.endpoint!==incoming.endpoint);
      if(normalized==='subscribe')remaining.push(incoming);
      await writeSubscriptions(env.PUSH_SUBSCRIPTIONS,user.$id,remaining);
      return json({ok:true});
    }
    if(path==='send'||path==='/send'){
      if(!env.INTERNAL_SECRET||req.headers.get('X-CBK-Internal-Secret')!==env.INTERNAL_SECRET)return json({ok:false,error:'unauthorized'},401);
      const uid=typeof body.targetUid==='string'?body.targetUid:'';
      if(!uid||uid.length>64)return json({ok:false,error:'invalid_target'},400);
      const subscriptions=await readSubscriptions(env.PUSH_SUBSCRIPTIONS,uid);
      if(!subscriptions.length)return json({ok:true,skipped:true});
      let sent=0;
      const retained=[];
      for(const subscription of subscriptions){
        const response=await sendPush(subscription,env);
        if(response.status===404||response.status===410)continue;
        retained.push(subscription);
        if(response.ok)sent++;
      }
      await writeSubscriptions(env.PUSH_SUBSCRIPTIONS,uid,retained);
      return json({ok:true,sent,status:sent>0?200:202});
    }
    return json({ok:false,error:'not_found'},404);
  }catch(error){
    const unauthorized=error.message==='unauthorized';
    return json({ok:false,error:unauthorized?'unauthorized':'request_failed'},unauthorized?401:500);
  }
}};

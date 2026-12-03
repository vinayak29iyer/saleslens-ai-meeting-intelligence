import crypto from 'node:crypto';
export const weights = {interest:30,intent:25,budget:20,followUp:15,objections:10};
export function equal(a,b){const digest=x=>crypto.createHash('sha256').update(String(x)).digest();return crypto.timingSafeEqual(digest(a),digest(b));}
export function signToken(user,secret,now=Math.floor(Date.now()/1000)){
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const data=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user,iat:now,exp:now+3600});
  return data+'.'+crypto.createHmac('sha256',secret).update(data).digest('base64url');
}
export function verifyToken(token,secret,user,now=Math.floor(Date.now()/1000)){
  try {const parts=token.split('.');if(parts.length!==3)return false;const [h,p,s]=parts;
    const head=JSON.parse(Buffer.from(h,'base64url'));const claims=JSON.parse(Buffer.from(p,'base64url'));
    return head.alg==='HS256'&&head.typ==='JWT'&&equal(s,crypto.createHmac('sha256',secret).update(h+'.'+p).digest('base64url'))&&claims.sub===user&&Number.isInteger(claims.exp)&&claims.exp>now;
  } catch{return false;}
}
function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x);}
export function webhookValid(body,signature,secret){return !!signature&&!!secret&&equal(signature,crypto.createHmac('sha256',Buffer.from(secret,'base64')).update(canonical(body)).digest('base64'));}
export function validMeet(url){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='meet.google.com'&&!u.username&&!u.password&&!u.port&&/^\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?$/.test(u.pathname);}catch{return false;}}
export function mapState(bot){if(bot.state==='fatal_error'||bot.state==='data_deleted')return 'FAILED';if(bot.state==='ended')return bot.transcription_state==='complete'?'READY':bot.transcription_state==='failed'?'FAILED':'TRANSCRIBING';if(['post_processing','leaving'].includes(bot.state))return 'TRANSCRIBING';if(['joined_recording','joined_not_recording','joined_recording_paused'].includes(bot.state))return 'IN_PROGRESS';return 'JOINING';}
export function formatTranscript(rows){if(!Array.isArray(rows))throw Error('Unexpected transcript format');const text=rows.slice().sort((a,b)=>(a.timestamp_ms||0)-(b.timestamp_ms||0)).filter(r=>typeof r.transcription?.transcript==='string'&&r.transcription.transcript.trim()).map(r=>`${r.speaker_name||'Unknown speaker'}: ${r.transcription.transcript.trim()}`).join('\n');const truncated=text.length>50000;return {text:truncated?text.slice(0,25000)+'\n[Middle omitted: transcript exceeds demo limit]\n'+text.slice(-24000):text,truncated};}
export function normalizeAnalysis(raw){const text=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';const list=a=>Array.isArray(a)?a.map(x=>text(x,300)).filter(Boolean).slice(0,6):[];const sentiments=['POSITIVE','NEGATIVE','NEUTRAL','MIXED','UNKNOWN'];const qualities=['STRONG','MODERATE','WEAK','UNKNOWN'];if(!sentiments.includes(raw.sentiment)||!qualities.includes(raw.prospectQuality)||!text(raw.reason,500))throw Error('Invalid model response');const factors={};for(const k of Object.keys(weights)){const v=raw.factors?.[k];factors[k]=typeof v==='number'&&Number.isFinite(v)?Math.min(100,Math.max(0,v)):null;}const known=Object.keys(weights).filter(k=>factors[k]!==null);const score=known.length===5?Math.round(known.reduce((sum,k)=>sum+factors[k]*weights[k],0)/100):null;return {sentiment:raw.sentiment,prospectQuality:raw.prospectQuality,score,factors,reason:text(raw.reason,500),buyingSignals:list(raw.buyingSignals),concerns:list(raw.concerns),nextAction:text(raw.nextAction,400)};}

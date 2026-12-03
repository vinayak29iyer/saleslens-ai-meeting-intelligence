import {webhookValid,mapState} from './core.mjs';
import {get,setStatus,enqueue} from './services.mjs';
export async function handler(e){try{let payload;try{payload=JSON.parse(e.isBase64Encoded?Buffer.from(e.body,'base64').toString():e.body||'{}');}catch{return {statusCode:400,body:'Invalid JSON'};}if(!webhookValid(payload,e.headers?.['x-webhook-signature']||e.headers?.['X-Webhook-Signature'],process.env.WEBHOOK_SECRET))return {statusCode:401,body:'Invalid signature'};
if(payload.trigger!=='bot.state_change'||!/^bot_[A-Za-z0-9_-]+$/.test(payload.bot_id||''))return {statusCode:200,body:'Ignored'};
const id=payload.bot_id;const item=await get(id);if(!item||item.status==='COMPLETED')return {statusCode:200,body:'Ignored'};
if(payload.data?.event_type==='post_processing_completed'||payload.data?.new_state==='ended'){await enqueue(id);}else if(payload.data?.new_state){const status=mapState({state:payload.data.new_state}); // Avoid stale early events regressing a later state.
 const ranks={JOINING:0,IN_PROGRESS:1,TRANSCRIBING:2,READY:3,ANALYSING:4,FAILED:5,COMPLETED:6};if(ranks[status]>=ranks[item.status])await setStatus(id,status,status==='FAILED'?'Attendee bot failed.':'');}
return {statusCode:200,body:'Accepted'};}catch(err){console.error('Webhook error',err.name);return {statusCode:503,body:'Retry later'};}}

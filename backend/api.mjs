import {signToken,verifyToken,equal,validMeet,mapState} from './core.mjs';
import {get,put,history,attendee,setStatus,enqueue} from './services.mjs';
const response=(statusCode,data)=>({statusCode,headers:{'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(data)});
const body=e=>JSON.parse(e.isBase64Encoded?Buffer.from(e.body,'base64').toString():e.body||'{}');
export async function handler(e){try{const route=e.routeKey;
  if(route==='POST /login'){let b;try{b=body(e);}catch{return response(400,{message:'Invalid JSON'});}if(typeof b.username!=='string'||typeof b.password!=='string'||b.username.length>256||b.password.length>256||!equal(b.username,process.env.USER_NAME)||!equal(b.password,process.env.PASSWORD))return response(401,{message:'Invalid username or password'});return response(200,{token:signToken(process.env.USER_NAME,process.env.JWT_SECRET),expiresIn:3600});}
  const auth=e.headers?.authorization||e.headers?.Authorization||'';if(!auth.startsWith('Bearer ')||!verifyToken(auth.slice(7),process.env.JWT_SECRET,process.env.USER_NAME))return response(401,{message:'Please log in again'});
  if(route==='GET /meetings')return response(200,{meetings:await history()});
  if(route==='POST /meetings'){let b;try{b=body(e);}catch{return response(400,{message:'Invalid JSON'});}if(!validMeet(b.meetingUrl)||typeof b.title!=='string'||!b.title.trim()||b.title.length>120||b.consent!==true)return response(400,{message:'Enter a title, valid Google Meet URL and confirm participant consent.'});
    const url=`https://${e.requestContext.apiId}.execute-api.${process.env.AWS_REGION}.amazonaws.com/webhooks/attendee`;
    const bot=await attendee('',{meeting_url:b.meetingUrl,bot_name:'AI Sales Analyst (transcription)',transcription_settings:{meeting_closed_captions:{}},webhooks:[{url,triggers:['bot.state_change']}]});if(!bot.id)throw Error('Missing bot ID');const item={botId:bot.id,title:b.title.trim(),meetingUrl:b.meetingUrl,status:mapState(bot),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};await put(item);return response(201,item);}
  if(route==='GET /meetings/{id}'||route==='POST /meetings/{id}/refresh'){const id=e.pathParameters?.id;if(!id||!/^bot_[A-Za-z0-9_-]+$/.test(id))return response(400,{message:'Invalid bot ID'});let item=await get(id);if(!item)return response(404,{message:'Meeting not found'});
    if(route.startsWith('POST')&&item.status!=='COMPLETED'&&!(item.status==='ANALYSING'&&item.leaseUntil>=Math.floor(Date.now()/1000))){const bot=await attendee('/'+id);const status=mapState(bot);if(status==='READY'){await enqueue(id);item=await get(id);if(item.status!=='COMPLETED'&&item.status!=='ANALYSING')item={...item,status:'READY'};}else {item=await setStatus(id,status,status==='FAILED'?'Attendee could not complete this meeting.':'')||await get(id);}}
    const {leaseOwner,leaseUntil,...safe}=item;return response(200,safe);}
  return response(404,{message:'Not found'});
}catch(e){console.error('API error',e.name,e.message?.startsWith('Attendee API')?e.message:'Request failed');return response(502,{message:e.message?.startsWith('Attendee API')?e.message:'Request failed. Check CloudWatch logs.'});}}

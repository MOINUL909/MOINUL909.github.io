import { createHash } from 'node:crypto';

const TZ='Asia/Dhaka';
const DEDUP_SECONDS=172800;
const RECORD_SCRIPT=`
if redis.call('SET',KEYS[1],'1','NX','EX',ARGV[1]) then
  redis.call('INCR',KEYS[2])
  redis.call('HINCRBY',KEYS[3],ARGV[2],1)
  redis.call('HINCRBY',KEYS[4],ARGV[3],1)
  redis.call('HINCRBY',KEYS[5],ARGV[3],1)
  return 1
end
return 0`;

export function dhakaDate(date=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  return ['year','month','day'].map(t=>parts.find(p=>p.type===t).value).join('-');
}
export function dayKeys(today,count=30){
  const base=new Date(today+'T12:00:00Z');
  return Array.from({length:count},(_,i)=>new Date(base.getTime()-(count-1-i)*86400000).toISOString().slice(0,10));
}
const num=v=>Math.max(0,Number(v)||0);
const countryCode=v=>typeof v==='string'&&/^[A-Z]{2}$/.test(v)?v:'ZZ';
const header=(req,name)=>{const v=req.headers?.[name];return Array.isArray(v)?v[0]:v};
const parseHash=raw=>{
  const obj=Array.isArray(raw)?Object.fromEntries(raw.reduce((a,x,i)=>{if(i%2===0)a.push([x,raw[i+1]]);return a},[])):raw||{};
  return Object.entries(obj).filter(([code,n])=>/^[A-Z]{2}$/.test(code)&&num(n)>0).map(([country,count])=>({country,count:num(count)})).sort((a,b)=>b.count-a.count||a.country.localeCompare(b.country));
};
export function normalizeSummary(today,raw,selectedDate=today){
  const dates=dayKeys(today),[total,counts,todayCountries,allCountries,selectedCountries]=raw;
  const all=parseHash(allCountries);
  const daily=dates.map((date,i)=>({date,count:num(counts?.[i])}));
  return {total:num(total),today:daily.at(-1).count,countries:all.filter(x=>x.country!=='ZZ').length,daily,locations:{today:parseHash(todayCountries),all,selected:parseHash(selectedDate===today?todayCountries:selectedCountries),selectedDate},timezone:TZ};
}
function getConfig(){
  const url=process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/,'');
  const token=process.env.UPSTASH_REDIS_REST_TOKEN;
  const prefix=process.env.ANALYTICS_NAMESPACE||'moinul-portfolio-v1';
  if(!url||!token||!/^https:\/\//.test(url)||!/^[-_a-zA-Z0-9:]{1,80}$/.test(prefix))return null;
  return {url,token,prefix};
}
async function redis(config,commands,pipeline=false){
  const response=await fetch(config.url+(pipeline?'/pipeline':''),{
    method:'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},
    body:JSON.stringify(commands),signal:AbortSignal.timeout(6000)
  });
  if(!response.ok)throw new Error('Redis request failed');
  const raw=await response.json();
  if(pipeline){if(!Array.isArray(raw)||raw.some(x=>x.error))throw new Error('Redis pipeline failed');return raw.map(x=>x.result)}
  if(raw.error)throw new Error('Redis command failed');
  return raw.result;
}
export async function recordVisit(config,date,country,session){
  const p=config.prefix;
  const hash=createHash('sha256').update(session).digest('hex');
  return redis(config,['EVAL',RECORD_SCRIPT,5,
    p+':seen:'+date+':'+hash,p+':total',p+':daily',p+':countries',p+':countries:'+date,
    DEDUP_SECONDS,date,country]);
}
export async function readSummary(config,date,selectedDate=date){
  const p=config.prefix;
  const raw=await redis(config,[
    ['GET',p+':total'],['HMGET',p+':daily',...dayKeys(date)],['HGETALL',p+':countries:'+date],['HGETALL',p+':countries'],...(selectedDate!==date?[['HGETALL',p+':countries:'+selectedDate]]:[])
  ],true);
  return normalizeSummary(date,raw,selectedDate);
}
function originAllowed(req,origin){
  if(!origin)return true;
  const allow=(process.env.ANALYTICS_ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
  try{return new URL(origin).host===header(req,'host')||allow.includes(origin)}catch{return false}
}
export default async function handler(req,res){
  const origin=header(req,'origin');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Vary','Origin');
  if(!originAllowed(req,origin))return res.status(403).json({error:'Origin not allowed'});
  if(origin){
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
  }
  if(req.method==='OPTIONS')return res.status(204).end();
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST, OPTIONS');return res.status(405).json({error:'Method not allowed'})}
  const config=getConfig();
  if(!config)return res.status(503).json({error:'Analytics is not configured'});
  try{
    const day=dhakaDate();
    const requested=new URL(req.url||"/api/analytics","https://local.invalid").searchParams.get("date");
    const selectedDate=requested&&dayKeys(day).includes(requested)?requested:day;
    if(req.method==='POST'){
      let body=req.body;
      if(typeof body==='string'){try{body=JSON.parse(body)}catch{return res.status(400).json({error:'Invalid JSON'})}}
      if(!body||typeof body.session!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.session))return res.status(400).json({error:'Invalid visit session'});
      const agent=header(req,'user-agent')||'';
      if(agent&&!/bot|crawler|spider|headless|preview|curl|wget/i.test(agent)&&header(req,'dnt')!=='1'&&header(req,'sec-gpc')!=='1'){
        const country=process.env.VERCEL?countryCode(header(req,'x-vercel-ip-country')):'ZZ';
        await recordVisit(config,day,country,body.session);
      }
    }
    return res.status(200).json(await readSummary(config,day,selectedDate));
  }catch(error){
    console.error('Analytics storage unavailable:',error.message);
    return res.status(503).json({error:'Analytics temporarily unavailable'});
  }
}

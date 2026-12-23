import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
const script=fs.readFileSync(new URL('../website/site-extras.js',import.meta.url),'utf8');
class Element{
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.style={};this.handlers={};this.attributes={};this.textContent='';this.disabled=false;this.hidden=false;}
 append(...x){this.children.push(...x)}
 replaceChildren(...x){this.children=x;this.textContent=''}
 addEventListener(type,fn){this.handlers[type]=fn}
 setAttribute(k,v){this.attributes[k]=v}
 removeAttribute(k){delete this.attributes[k]}
 reportValidity(){return true}
 reset(){this.wasReset=true}
}
const fakeStorage=()=>{const map=new Map();return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)}};
const daily=Array.from({length:30},(_,i)=>({date:new Date(Date.UTC(2026,11,i+1)).toISOString().slice(0,10),count:i===29?4:0}));
const summary={total:12,today:4,countries:2,daily,locations:{all:[{country:'BD',count:9},{country:'US',count:3}],today:[{country:'BD',count:4}],selected:[{country:'BD',count:4}],selectedDate:daily.at(-1).date}};
function setup({configured=true,mode='success',doNotTrack='0'}={}){
 const ids=new Map();const get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id)};
 const switches=[new Element('button'),new Element('button')];switches[0].dataset.visitDays='7';switches[1].dataset.visitDays='30';
 const countries=[new Element('button'),new Element('button')];countries[0].dataset.countryPeriod='daily';countries[1].dataset.countryPeriod='all';
 const calls=[];
 const config={analyticsEndpoint:configured?'https://moinulislam-bice.vercel.app/api/analytics':'',contactFormEndpoint:configured?'https://formspree.io/f/abcdefgh':'',contactRecipient:'islam2205101592@diu.edu.bd'};
 const run={window:{PORTFOLIO_CONFIG:config,localStorage:fakeStorage(),sessionStorage:fakeStorage()},document:{getElementById:get,createElement:t=>new Element(t),createTextNode:x=>x,querySelectorAll:s=>s==='[data-visit-days]'?switches:countries},location:{href:'https://moinul909.github.io/'},navigator:{doNotTrack},crypto:{randomUUID},URL,Intl,Date,Number,AbortSignal,FormData:class{constructor(form){this.form=form}},
 fetch:async(url,options)=>{calls.push({url:String(url),options});if(String(url).includes('formspree.io'))return {ok:mode==='success',json:async()=>({ok:mode==='success'})};return {ok:mode==='success',json:async()=>summary}}};
 vm.runInNewContext(script,run);return {get,calls,switches,countries};
}
const flush=()=>new Promise(r=>setImmediate(r));
test('unconfigured services do not send requests or display false counts',async()=>{const x=setup({configured:false});await flush();assert.equal(x.calls.length,0);assert.equal(x.get('contactFields').disabled,true);assert.match(x.get('contactFormNotice').textContent,/not yet connected/);assert.match(x.get('visitorStatus').textContent,/not yet connected/)});
test('analytics registers a browser session and renders counts, dates and countries',async()=>{const x=setup();await flush();assert.equal(x.calls[0].options.method,'POST');assert.match(JSON.parse(x.calls[0].options.body).session,/^[a-f0-9-]{36}$/);assert.equal(x.get('visitorTotal').textContent,'12');assert.equal(x.get('visitorToday').textContent,'4');assert.equal(x.get('visitorCountries').textContent,'2');assert.equal(x.get('visitorChart').children[0].children.length,7);x.switches[1].handlers.click();assert.equal(x.get('visitorChart').children[0].children.length,30);assert.equal(x.get('visitorCountryList').children.length,2);x.countries[0].handlers.click();assert.equal(x.get('visitorCountryList').children.length,1);assert.equal(x.get('visitorDateControl').hidden,false);x.get('visitorRefresh').handlers.click();await flush();assert.equal(x.calls.at(-1).options.method,'GET')});
test('browser privacy signals disable recording',async()=>{const x=setup({doNotTrack:'1'});await flush();assert.equal(x.calls[0].options.method,'GET');assert.equal(x.get('visitorOptOut').disabled,true)});
test('successful form submission uses service, resets fields and reports success',async()=>{const x=setup();await flush();assert.equal(x.get('contactFields').disabled,false);await x.get('portfolioContactForm').handlers.submit({preventDefault(){}});assert.equal(x.calls.at(-1).url,'https://formspree.io/f/abcdefgh');assert.equal(x.calls.at(-1).options.method,'POST');assert.equal(x.get('portfolioContactForm').wasReset,true);assert.equal(x.get('contactFormNotice').dataset.type,'success')});
test('failed form submission does not clear user input',async()=>{const x=setup({mode:'failure'});await flush();await x.get('portfolioContactForm').handlers.submit({preventDefault(){}});assert.equal(x.get('portfolioContactForm').wasReset,undefined);assert.equal(x.get('contactFormNotice').dataset.type,'error');assert.match(x.get('visitorStatus').textContent,/unavailable/)});

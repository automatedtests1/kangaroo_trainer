const {JSDOM}=require('jsdom');
const fs=require('fs'),path=require('path');
const PAGES={en:{file:'index.html',key:'kg1'},uk:{file:'index.uk.html',key:'kgua1'}};
/** Load a trainer page in jsdom. opts.fetch = fake fetch, opts.online = navigator.onLine, opts.storage = initial localStorage */
function load(lang,opts={}){
  const p=PAGES[lang];
  const html=fs.readFileSync(path.join(__dirname,'..',p.file),'utf8');
  const errors=[];
  const dom=new JSDOM(html,{
    runScripts:'dangerously',pretendToBeVisual:true,url:'https://kangaroo-trainer.web.app/',
    beforeParse(w){
      w.NETWAIT=0;                                   // no real backoff delays in tests
      w.fetch=opts.fetch||(()=>Promise.reject(new Error('network down')));
      if(opts.online===false)Object.defineProperty(w.navigator,'onLine',{get:()=>false,configurable:true});
      if(opts.storage)for(const [k,v] of Object.entries(opts.storage))w.localStorage.setItem(k,typeof v=='string'?v:JSON.stringify(v));
      w.addEventListener('error',e=>errors.push(e.message));
    }});
  const w=dom.window;
  return {dom,w,errors,key:p.key,
    ev:code=>{const r=w.eval(code);return r&&typeof r=='object'&&typeof r.then!='function'?JSON.parse(JSON.stringify(r)):r},                           // read/modify top-level let/const state
    app:()=>w.document.querySelector('#app'),
    click:sel=>w.document.querySelector(sel).click(),
    close:()=>w.close()};
}
const resp=(status,body)=>Promise.resolve({ok:status>=200&&status<300,status,json:async()=>body});
module.exports={load,resp,PAGES};

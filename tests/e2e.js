const {chromium}=require('playwright');
const pages={EN:require('path').join(__dirname,'..','index.html'),UA:require('path').join(__dirname,'..','index.uk.html')};
(async()=>{
 const b=await chromium.launch();let fails=0;
 const ok=(c,m)=>{if(!c){fails++;console.log('  FAIL',m)}else console.log('  ok  ',m)};
 for(const [name,f] of Object.entries(pages)){
  for(const vp of [{width:1100,height:800},{width:375,height:700}]){
   console.log('==',name,vp.width);
   const ctx=await b.newContext({viewport:vp});const p=await ctx.newPage();
   const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()=='error'&&!/firestore|Failed to load resource|ERR_/.test(m.text()))errs.push(m.text())});
   await p.route('**/firestore.googleapis.com/**',r=>r.fulfill({status:200,contentType:'application/json',body:r.request().method()=='POST'?'[{"readTime":"x"}]':'{}'}));
   await p.goto('file://'+f);
   // horizontal overflow
   const ov=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok(ov<=2,'no horizontal overflow home ('+ov+')');
   // every tab
   const tabs=await p.$$eval('#nav button',bs=>bs.map(x=>x.dataset.v));
   for(const t of tabs){await p.click('#nav button[data-v="'+t+'"]');const len=await p.evaluate(()=>app.innerText.length);ok(len>20,'tab '+t+' renders');
     const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(o>2)ok(false,'overflow on '+t+' '+o)}
   // practice: each level + each mode
   for(const lv of ['E','B','A']){
    await p.click('#nav button[data-v="practice"]');
    const gb=await p.$$('[data-grade]');
    for(const g of gb){if((await g.getAttribute('data-grade'))==lv){await g.click();break}}
    await p.click('[data-mode="mixed"]');
    const hasQ=await p.$('[data-ans]');ok(!!hasQ,'level '+lv+': start shows question');
    // answer 10 questions mix of right/wrong
    let n=0;while(n<12&&await p.$('[data-ans]')){
      const btns=await p.$$('[data-ans]');await btns[n%btns.length].click();n++;
      const nx=await p.$('[data-act="next"]');if(nx)await nx.click();else break}
    ok(n>0&&n<=10,'level '+lv+': answered '+n+' (<=10)');
   }
   // topic/warm/hard modes
   for(const m of ['warm','hard']){await p.click('#nav button[data-v="practice"]');const e=await p.$('[data-mode="'+m+'"]');if(e){await e.click();ok(!!(await p.$('[data-ans]')),'mode '+m+' starts')}}
   const tp=await p.$('[data-topic]');if(tp){await p.click('#nav button[data-v="practice"]');await (await p.$('[data-topic]')).click();ok(!!(await p.$('[data-ans]')),'topic starts')}
   // mistakes tab
   await p.click('#nav button[data-v="review"]');ok((await p.evaluate(()=>app.innerText.length))>10,'review renders');
   // mock
   await p.click('#nav button[data-v="mock"]');await p.click('[data-act="mock12"]');
   ok(!!(await p.$('[data-mans]')),'mock starts');
   for(let i=0;i<11;i++){const a=await p.$$('[data-mans]');if(a.length)await a[i%a.length].click();const nx=await p.$('[data-act="mnext"]');if(nx)await nx.click()}
   await p.click('[data-act="mfinish"]');
   const a2=await p.$('[data-act="mfinish2"]');if(a2)await a2.click();
   await p.waitForTimeout(200);
   const txt=await p.evaluate(()=>app.innerText);ok(/\d+(\.\d+)?\s*\/\s*\d+/.test(txt),'mock result score shown');
   // champions
   await p.click('#nav button[data-v="champ"]');await p.fill('#pname','Тест');await p.waitForTimeout(100);
   await p.click('#pshare');await p.waitForTimeout(800);ok(await p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>/^kg(ua)?1$/.test(k)))).share===true),'share opt-in saved')
   ok((await p.evaluate(()=>app.innerText)).length>50,'champions renders');
   // persistence
   await p.reload();await p.click('#nav button[data-v="champ"]');
   ok((await p.inputValue('#pname'))=='Тест','name persists after reload');
   const xp=await p.evaluate(()=>document.body.innerText.match(/XP/)!=null);ok(xp,'XP shown in header');
   ok(errs.length==0,'no js errors '+JSON.stringify(errs.slice(0,3)));
   await ctx.close();
  }}
 console.log('FAILS',fails);await b.close()})();

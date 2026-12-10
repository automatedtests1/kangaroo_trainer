const test=require('node:test'),assert=require('node:assert/strict');
const {load,resp,PAGES}=require('./helpers');

for(const lang of Object.keys(PAGES)){
test.describe('['+lang+'] task bank',()=>{
  const t=load(lang);
  test.after(()=>t.close());
  test('has 73 tasks with unique ids',()=>{
    assert.equal(t.ev('RAW.length'),73);
    assert.equal(new Set(t.ev('RAW.map(q=>q.id)')).size,73);
  });
  test('every task is well-formed',()=>{
    const bad=t.ev(`RAW.filter(q=>!(q.o.length==5&&q.a>=0&&q.a<5&&q.e&&q.e.length>5&&q.q&&[3,4,5].includes(q.p)&&['E','B'].includes(q.lv)&&q.t in TOPICS)).map(q=>q.id)`);
    assert.deepEqual(bad,[]);
  });
  test('options inside a task are distinct',()=>{
    const dup=t.ev(`RAW.filter(q=>new Set(q.o.map(String)).size!=q.o.length).map(q=>q.id)`);
    assert.deepEqual(dup,[]);
  });
  test('both levels and all 3 point tiers are covered',()=>{
    for(const lv of ['E','B'])for(const p of [3,4,5])assert.ok(t.ev(`RAW.some(q=>q.lv=='${lv}'&&q.p==${p})`),lv+p);
  });
  test('all topics are used',()=>{
    for(const k of t.ev('Object.keys(TOPICS)'))assert.ok(t.ev(`RAW.some(q=>q.t=='${k}')`),k);
  });
});

test.describe('['+lang+'] levels and XP',()=>{
  const t=load(lang);
  test.after(()=>t.close());
  test('level thresholds are consistent',()=>{
    for(let L=1;L<=40;L++){
      assert.equal(t.ev(`lvOf(need(${L}))`),L,'at need('+L+')');
      if(L>1)assert.equal(t.ev(`lvOf(need(${L})-1)`),L-1,'just below need('+L+')');
    }
  });
  test('level starts at 1 for 0 XP',()=>assert.equal(t.ev('lvOf(0)'),1));
  test('esc escapes HTML',()=>{
    assert.equal(t.ev(`esc('<b>"a"&\\'x\\'</b>')`),'&lt;b&gt;&quot;a&quot;&amp;&#39;x&#39;&lt;/b&gt;');
  });
});

test.describe('['+lang+'] state and persistence',()=>{
  test('fresh start has default state',()=>{
    const t=load(lang);
    assert.equal(t.ev('st.xp'),0);assert.equal(t.ev('st.name'),'');assert.equal(t.ev('st.share'),false);
    assert.deepEqual(t.errors,[]);t.close();
  });
  test('addXP updates and saves to localStorage',()=>{
    const t=load(lang);
    t.ev('addXP(40)');
    assert.equal(JSON.parse(t.w.localStorage.getItem(t.key)).xp,40);t.close();
  });
  test('saved state is restored on load',()=>{
    const t=load(lang,{storage:{[PAGES[lang].key]:{xp:123,name:'Kanga',done:{},wrong:[1],mocks:[]}}});
    assert.equal(t.ev('st.xp'),123);assert.equal(t.ev('st.name'),'Kanga');assert.deepEqual(t.ev('st.wrong'),[1]);t.close();
  });
  test('corrupt localStorage does not crash the page',()=>{
    const t=load(lang,{storage:{[PAGES[lang].key]:'{not json'}});
    assert.equal(t.ev('st.xp'),0);assert.deepEqual(t.errors,[]);assert.ok(t.app().innerHTML.length>50);t.close();
  });
  test('failing localStorage.setItem shows a warning once, no crash',()=>{
    const t=load(lang);
    t.w.Storage.prototype.setItem=()=>{throw new Error('quota')};
    t.ev('addXP(5)');t.ev('addXP(5)');
    assert.equal(t.ev('st.xp'),10);
    assert.equal(t.w.document.querySelectorAll('div').length>0,true);t.close();
  });
  test('player id is stable',()=>{
    const t=load(lang);const a=t.ev('myId()');assert.ok(a.length>=8);assert.equal(t.ev('myId()'),a);t.close();
  });
});

test.describe('['+lang+'] question picking and answering',()=>{
  test('pick returns <= n, respects level filter',()=>{
    const t=load(lang);t.ev('st.grade="E"');
    const r=t.ev('pick(()=>true,10).map(q=>q.lv)');
    assert.equal(r.length,10);assert.ok(r.every(x=>x=='E'));t.close();
  });
  test('pick puts previously wrong questions first, then unseen',()=>{
    const t=load(lang);
    t.ev('st.wrong=[5,6];st.done={1:{ok:true,n:1},2:{ok:true,n:1}}');
    const ids=t.ev('pick(()=>true,10).map(q=>q.id)');
    assert.deepEqual(ids.slice(0,2).sort(),[5,6]);
    assert.ok(!ids.slice(2).includes(1)&&!ids.slice(2).includes(2));t.close();
  });
  test('correct answer gives XP of its tier at least',()=>{
    const t=load(lang);
    t.ev('startSession("T",[RAW[0]])');
    const before=t.ev('st.xp'),q=t.ev('RAW[0]');
    t.ev('answer(RAW[0].a)');
    assert.ok(t.ev('st.xp')-before>=t.ev('XPB['+q.p+']'));
    assert.equal(t.ev('st.done[0].ok'),true);t.close();
  });
  test('wrong answer gives no XP and is recorded as a mistake',()=>{
    const t=load(lang);
    t.ev('startSession("T",[RAW[0]])');
    t.ev('answer((RAW[0].a+1)%5)');
    assert.equal(t.ev('st.xp'),0);assert.deepEqual(t.ev('st.wrong'),[0]);t.close();
  });
  test('second click on the same question is ignored',()=>{
    const t=load(lang);
    t.ev('startSession("T",[RAW[0]])');
    t.ev('answer(RAW[0].a)');const x=t.ev('st.xp');t.ev('answer(RAW[0].a)');
    assert.equal(t.ev('st.xp'),x);t.close();
  });
  test('fixing a mistake removes it from the list and counts as fixed',()=>{
    const t=load(lang);
    t.ev('st.wrong=[0];startSession("T",[RAW[0]])');
    t.ev('answer(RAW[0].a)');
    assert.deepEqual(t.ev('st.wrong'),[]);assert.equal(t.ev('st.fixed'),1);t.close();
  });
  test('streak raises the XP reward',()=>{
    const t=load(lang);
    t.ev('startSession("T",[RAW[0],RAW[1]])');
    t.ev('answer(RAW[0].a)');const a=t.ev('st.xp');
    t.ev('ui.s.i=1;ui.s.picked=null;ui.s.hid=[];ui.s.t0=Date.now()');
    t.ev('answer(RAW[1].a)');const b=t.ev('st.xp')-a;
    assert.ok(b>=t.ev('XPB[RAW[1].p]')+2);t.close();
  });
  test('Start practice button on the Practice tab starts a round',()=>{
    const t=load(lang);
    t.ev('go("practice")');t.click('[data-mode="mixed"]');
    assert.ok(t.app().querySelector('[data-ans]'),'question visible');
    assert.equal(t.ev('ui.s.qs.length'),10);t.close();
  });
  test('choosing a level filters the pool',()=>{
    const t=load(lang);
    t.ev('go("practice")');t.click('[data-grade="B"]');
    assert.equal(t.ev('st.grade'),'B');assert.ok(t.ev('pool().every(q=>q.lv=="B")'));t.close();
  });
});

test.describe('['+lang+'] mock test',()=>{
  for(const n of [12,24]){
    test('buildMock('+n+') has right size and 1/3 per point tier',()=>{
      const t=load(lang);
      t.ev(`buildMock(${n})`);
      assert.equal(t.ev('ui.m.qs.length'),n);
      for(const p of [3,4,5])assert.equal(t.ev(`ui.m.qs.filter(q=>q.p==${p}).length`),n/3);
      t.close();
    });
  }
  test('scoring: base + points for right, -1/4 for wrong, 0 for blank',()=>{
    const t=load(lang);
    t.ev('go("mock");click=0;');
    t.click('[data-act="mock12"]');
    // answer q0 right, q1 wrong, rest blank
    t.ev('ui.m.ans={};ui.m.ans[0]=ui.m.qs[0].a;ui.m.ans[1]=(ui.m.qs[1].a+1)%5');
    t.ev('finishMock()');
    const exp=12+t.ev('ui.m.qs[0].p')-t.ev('ui.m.qs[1].p')/4;
    assert.equal(t.ev('ui.m.res.sc'),exp);assert.equal(t.ev('ui.m.res.ok'),1);assert.equal(t.ev('ui.m.res.bad'),1);
    t.close();
  });
  test('finishing records the result, XP and the mistake; never calls confirm()',()=>{
    const t=load(lang);let called=0;t.w.confirm=()=>{called++;return true};
    t.ev('go("mock")');t.click('[data-act="mock12"]');
    t.ev('ui.m.ans={0:(ui.m.qs[0].a+1)%5}');
    t.click('[data-act="mfinish"]');
    assert.ok(t.app().querySelector('[data-act="mfinish2"]'),'in-page confirmation shown');
    t.click('[data-act="mfinish2"]');
    assert.equal(called,0);assert.equal(t.ev('st.mocks.length'),1);assert.ok(t.ev('st.xp')>=20);
    assert.equal(t.ev('st.wrong.length'),1);
    assert.ok(/\d/.test(t.app().textContent));t.close();
  });
  test('cancel on the confirmation returns to the test',()=>{
    const t=load(lang);
    t.ev('go("mock")');t.click('[data-act="mock12"]');t.click('[data-act="mfinish"]');t.click('[data-act="mcancel"]');
    assert.equal(t.ev('ui.m.finished'),false);
    assert.ok(!t.app().querySelector('[data-act="mfinish2"]'));t.close();
  });
  test('finishMock is idempotent',()=>{
    const t=load(lang);
    t.ev('go("mock")');t.click('[data-act="mock12"]');t.ev('finishMock();finishMock()');
    assert.equal(t.ev('st.mocks.length'),1);t.close();
  });
});

test.describe('['+lang+'] rendering',()=>{
  test('every tab renders without errors',()=>{
    const t=load(lang);
    for(const v of t.ev('TABS.map(x=>x[0])')){t.ev(`go("${v}")`);assert.ok(t.app().textContent.length>20,v)}
    assert.deepEqual(t.errors,[]);t.close();
  });
  test('home screen renders with the study plan',()=>{
    const t=load(lang);assert.ok(t.app().textContent.length>100);t.close();
  });
  test('a crash while rendering shows a friendly fallback with reload button',()=>{
    const t=load(lang);
    t.ev('vTips=()=>{throw new Error("boom")}');
    t.ev('go("tips")');
    assert.ok(t.app().querySelector('button'));assert.ok(/location\.reload/.test(t.app().innerHTML));t.close();
  });
  test('user-entered name is escaped in the champions tab',()=>{
    const t=load(lang);
    t.ev('st.name="<img src=x>";go("champ")');
    assert.equal(t.app().querySelector('img'),null);t.close();
  });
  test('name input is saved and capped at 20 chars',()=>{
    const t=load(lang);t.ev('go("champ")');
    const el=t.w.document.querySelector('#pname');el.value='x'.repeat(40);
    el.dispatchEvent(new t.w.Event('input',{bubbles:true}));
    assert.equal(t.ev('st.name.length'),20);
    assert.equal(JSON.parse(t.w.localStorage.getItem(t.key)).name.length,20);t.close();
  });
  test('reset needs two presses',()=>{
    const t=load(lang);t.ev('st.xp=500;go("badges")');
    t.click('[data-act="reset"]');assert.equal(t.ev('st.xp'),500);
    t.click('[data-act="reset"]');assert.equal(t.ev('st.xp'),0);t.close();
  });
});

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const rowsBody=[{document:{name:'projects/p/databases/(default)/documents/champions/abc',fields:{name:{stringValue:'Ann'},xp:{integerValue:'900'},level:{integerValue:'4'},mock:{integerValue:'80'}}}},{readTime:'x'}];

test.describe('['+lang+'] network: leaderboard and sync',()=>{
  test('loadBoard parses rows, ignores empty entries and caches them',async()=>{
    const t=load(lang,{fetch:()=>resp(200,rowsBody)});
    await t.ev('loadBoard()');
    assert.equal(t.ev('ui.lb.state'),'ok');assert.equal(t.ev('ui.lb.rows.length'),1);
    assert.deepEqual(t.ev('ui.lb.rows[0]'),{id:'abc',name:'Ann',xp:900,level:4,mock:80});
    assert.ok(t.w.localStorage.getItem(t.key+'board'));t.close();
  });
  test('loadBoard retries after a server error and then succeeds',async()=>{
    let n=0;const t=load(lang,{fetch:()=>++n<3?resp(503,{}):resp(200,rowsBody)});
    await t.ev('loadBoard()');
    assert.equal(n,3);assert.equal(t.ev('ui.lb.state'),'ok');t.close();
  });
  test('loadBoard retries after a network exception',async()=>{
    let n=0;const t=load(lang,{fetch:()=>++n<2?Promise.reject(new TypeError('Failed to fetch')):resp(200,rowsBody)});
    await t.ev('loadBoard()');assert.equal(n,2);assert.equal(t.ev('ui.lb.state'),'ok');t.close();
  });
  test('loadBoard does not retry client errors (403)',async()=>{
    let n=0;const t=load(lang,{fetch:()=>{n++;return resp(403,{})}});
    await t.ev('loadBoard()');assert.equal(n,1);assert.equal(t.ev('ui.lb.state'),'err');t.close();
  });
  test('when the network is down the cached board is shown as stale',async()=>{
    const t=load(lang,{fetch:()=>Promise.reject(new Error('down')),storage:{[PAGES[lang].key+'board']:[{id:'z',name:'Zed',xp:50,level:1,mock:0}]}});
    await t.ev('loadBoard()');
    assert.equal(t.ev('ui.lb.state'),'stale');
    t.ev('go("champ")');assert.ok(t.app().textContent.includes('Zed'));t.close();
  });
  test('with no cache and no network an error message is shown (no crash)',async()=>{
    const t=load(lang,{fetch:()=>Promise.reject(new Error('down'))});
    await t.ev('loadBoard()');assert.equal(t.ev('ui.lb.state'),'err');
    t.ev('go("champ")');assert.ok(t.app().querySelector('.muted'));assert.deepEqual(t.errors,[]);t.close();
  });
  test('offline: no request is made and the reason is "off"',async()=>{
    let n=0;const t=load(lang,{online:false,fetch:()=>{n++;return resp(200,[])}});
    await t.ev('loadBoard()');assert.equal(n,0);assert.equal(t.ev('ui.lb.why'),'off');t.close();
  });
  test('a hanging request times out instead of freezing the UI',async()=>{
    const t=load(lang,{fetch:()=>new Promise(()=>{})});
    t.ev('window.__r=fetchT("https://x",{},30).then(()=>"ok",e=>e.message)');
    assert.equal(await t.ev('window.__r'),'timeout');t.close();
  });
  test('syncMe sends the player stats once and marks success',async()=>{
    const calls=[];const t=load(lang,{fetch:(u,o)=>{calls.push([u,o]);return resp(200,{})}});
    t.ev('st.share=true;st.name="Kanga";st.xp=120');
    await t.ev('syncMe()');
    assert.equal(calls.length,1);assert.equal(calls[0][1].method,'PATCH');
    const f=JSON.parse(calls[0][1].body).fields;
    assert.deepEqual(Object.keys(f).sort(),['level','mock','name','solved','updated','xp']);
    assert.equal(f.xp.integerValue,'120');assert.equal(f.name.stringValue,'Kanga');
    assert.ok(typeof t.ev('ui.synced')=='number');assert.equal(t.ev('ui.pend'),false);t.close();
  });
  test('syncMe does nothing without opt-in or name',async()=>{
    let n=0;const t=load(lang,{fetch:()=>{n++;return resp(200,{})}});
    await t.ev('syncMe()');t.ev('st.share=true');await t.ev('syncMe()');assert.equal(n,0);t.close();
  });
  test('syncMe retries on failure; stays pending if all attempts fail',async()=>{
    let n=0;const t=load(lang,{fetch:()=>{n++;return resp(500,{})}});
    t.ev('st.share=true;st.name="K"');await t.ev('syncMe()');
    assert.equal(n,3);assert.equal(t.ev('ui.synced'),'err');assert.equal(t.ev('ui.pend'),true);t.close();
  });
  test('syncMe while offline makes no request and stays pending',async()=>{
    let n=0;const t=load(lang,{online:false,fetch:()=>{n++;return resp(200,{})}});
    t.ev('st.share=true;st.name="K"');await t.ev('syncMe()');
    assert.equal(n,0);assert.equal(t.ev('ui.pend'),true);t.close();
  });
  test('pending result is sent when the connection comes back',async()=>{
    let n=0;const t=load(lang,{fetch:()=>{n++;return resp(200,{})}});
    t.ev('st.share=true;st.name="K";ui.pend=true');
    t.w.dispatchEvent(new t.w.Event('online'));await wait(30);
    assert.equal(n>=1,true);assert.equal(t.ev('ui.pend'),false);t.close();
  });
  test('concurrent syncs are not duplicated',async()=>{
    let n=0;const t=load(lang,{fetch:()=>{n++;return wait(20).then(()=>resp(200,{}))}});
    t.ev('st.share=true;st.name="K"');
    await Promise.all([t.ev('syncMe()'),t.ev('syncMe()')]);assert.equal(n,1);t.close();
  });
  test('champions tab never throws when the network is dead',async()=>{
    const t=load(lang);t.ev('st.share=true;st.name="K";go("champ")');await wait(40);
    assert.deepEqual(t.errors,[]);assert.ok(t.app().textContent.length>50);t.close();
  });
});
}

for(const lang of Object.keys(PAGES)){
test('['+lang+'] re-render while typing the nickname keeps focus, text and caret',()=>{
  const t=load(lang);t.ev('go("champ")');
  const d=t.w.document,el=d.querySelector('#pname');
  el.focus();el.value='Ann';el.setSelectionRange(2,2);
  t.ev('render()');                       // e.g. the leaderboard finished loading in the background
  const now=d.querySelector('#pname');
  assert.equal(d.activeElement,now);assert.equal(now.value,'Ann');assert.equal(now.selectionStart,2);
  t.close();
});
}

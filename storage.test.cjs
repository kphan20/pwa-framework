const {test}=require('node:test');
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');

test('IndexedDB adapters in Chrome',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('http://localhost/',route=>route.fulfill({contentType:'text/html',body:'<script>window.PWA={}</script>'}));
  await page.goto('http://localhost/');
  await page.addScriptTag({path:join(__dirname,'storage.js')});

  await t.test('old entries remain readable and the string API keeps its return values',async()=>{
    const results=await page.evaluate(async()=>{
      await new Promise((resolve,reject)=>{
        const req=indexedDB.open('legacy',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('entries').put('before','key');
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{req.result.close();resolve();};
      });
      const db=PWA.storage.indexedDB('legacy');
      return [await db.get('key'),await db.set('key','after'),await db.get('key'),await db.remove('key'),await db.get('key')];
    });
    assert.deepEqual(results,['before','key','after',null,null]);
  });

  await t.test('native CRUD and additive upgrades preserve records and populate indexes',async()=>{
    const results=await page.evaluate(async()=>{
      const first=PWA.storage.indexedDB('records',{stores:{items:{keyPath:'id'}}});
      const id=await first.put('items',{id:1,tags:['work','home']});
      window.schema={items:{keyPath:'id',indexes:{labels:{keyPath:'tags',multiEntry:true}}},meta:{}};
      let versions;
      window.db=PWA.storage.indexedDB('records',{version:2,stores:schema,upgrade(database,tx,old,next){
        versions=[old,next];
        tx.objectStore('meta').put('ready','state');
      }});
      const ids=await db.transaction('items','readonly',table=>table('items').index('labels').getAllKeys('home'));
      const rows=await db.getAll('items');
      await db.delete('items',id);
      return [versions,ids,rows,await db.get('items',id),await db.get('meta','state')];
    });
    assert.deepEqual(results,[[1,2],[1],[{id:1,tags:['work','home']}],null,'ready']);
  });

  await t.test('aborts partial writes on constraint errors, callback exceptions and async misuse',async()=>{
    const results=await page.evaluate(async()=>{
      const errors=[];
      for(const run of [
        table=>{table('items').add({id:1});table('items').add({id:1});},
        ()=>{throw Error('sync');},
        (table,guard)=>{table('meta').get('state').onsuccess=guard(()=>{throw Error('guarded');});},
        async()=>{}
      ]){
        try{
          await db.transaction(['items','meta'],'readwrite',(table,guard)=>{
            table('meta').put('changed','state');
            return run(table,guard);
          });
        }catch(error){errors.push(error.name==='Error'?error.message:error.name);}
      }
      return [errors,await db.get('meta','state'),await db.getAll('items')];
    });
    assert.deepEqual(results,[['ConstraintError','sync','guarded','TypeError'],'ready',[]]);
  });

  await t.test('failed schema upgrade rolls back and the connection can retry',async()=>{
    const results=await page.evaluate(async()=>{
      let attempts=0;
      const next=PWA.storage.indexedDB('records',{version:3,stores:schema,upgrade(database,tx){
        if(++attempts===1){
          tx.objectStore('meta').clear();
          throw Error('interrupted');
        }
      }});
      let message;
      try{await next.get('meta','state');}catch(error){message=error.message;}
      return [message,await next.get('meta','state'),attempts];
    });
    assert.deepEqual(results,['interrupted','ready',2]);
  });
});

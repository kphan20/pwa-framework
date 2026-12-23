const {test}=require('node:test');
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');

test('Storage adapters in Chrome',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('http://localhost/',route=>route.fulfill({contentType:'text/html',body:'<script>window.PWA={}</script>'}));
  await page.goto('http://localhost/');
  await page.addScriptTag({path:join(__dirname,'storage.js')});

  for(const backend of ['local','memory','indexedDB']){
    await t.test(backend+' supports portable transactions, indexes, isolation and rollback',async()=>{
      const output=await page.evaluate(async backend=>{
        const schema={stores:{
          items:{keyPath:'id',indexes:{name:{unique:true},tags:{multiEntry:true}}},
          meta:{}
        }};
        const create=()=>PWA.storage[backend]('portable',schema);
        const store=create();
        const scope=['items','meta'];
        const id=await store.put('items',{id:2,name:'two',tags:['b','b']});
        const missing=await store.get('meta','label');
        await store.transaction(scope,'readwrite',tx=>{
          tx.put('items',{id:1,name:'one',tags:['a','b']});
          tx.getAllByIndex('items','tags','b',rows=>{
            tx.put('meta',rows.map(r=>r.name),'label');
          });
        });
        const labels=await store.get('meta','label');
        const record=await store.get('items',1);
        record.tags.length=0;
        const errors=[];
        for(const run of [
          tx=>tx.put('items',{id:3,name:'one'}),
          tx=>tx.get('items',1,()=>{throw Error('rollback');}),
          async()=>{},
          tx=>tx.put('unknown',{},1)
        ]){
          try{
            await store.transaction(scope,'readwrite',tx=>{
              tx.clear('meta');
              return run(tx);
            });
          }catch(e){errors.push(e.name);}
        }
        try{await store.transaction('items','readonly',tx=>tx.clear('items'));}
        catch(e){errors.push(e.name);}
        const restored=await store.get('meta','label');
        const second=await create().get('meta','label');
        const matches=await store.getAllByIndex('items','tags','a');
        await store.delete('items',2);
        const remaining=(await store.getAll('items')).length;
        await store.clear('items');
        return {id,missing,labels,errors,restored,second,matches,remaining,
          count:(await store.getAll('items')).length,persistent:store.capabilities.persistent};
      },backend);
      const labels=['one','two'];
      assert.deepEqual(output,{
        id:2,missing:null,labels,restored:labels,second:backend==='memory'?null:labels,
        errors:['ConstraintError','Error','TypeError','NotFoundError','ReadOnlyError'],
        matches:[{id:1,name:'one',tags:['a','b']}],remaining:1,count:0,persistent:backend!=='memory'
      });
    });
  }

  await t.test('local preserves old data on quota errors, invalid values and failed schema upgrades',async()=>{
    const output=await page.evaluate(async()=>{
      const stores={items:{keyPath:'id'}};
      const old=PWA.storage.local('upgrade',{stores});
      await old.put('items',{id:1,name:'same'});
      await old.put('items',{id:2,name:'same'});
      const next=PWA.storage.local('upgrade',{version:2,stores:{
        items:{keyPath:'id',indexes:{name:{unique:true}}},meta:{}
      }});
      const errors=[];
      const attempt=async work=>{try{await work();}catch(error){errors.push(error.name);}};
      await attempt(()=>next.getAll('items'));
      await attempt(()=>old.put('items',{id:3,invalid:new Map()}));
      const original=Storage.prototype.setItem;
      try{
        Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};
        await attempt(()=>old.clear('items'));
      }finally{Storage.prototype.setItem=original;}
      const before=await old.getAll('items');
      await old.delete('items',2);
      await next.put('meta','done','migration');
      await attempt(()=>old.clear('items'));
      return {errors,before,after:await next.getAllByIndex('items','name','same')};
    });
    assert.deepEqual(output,{
      errors:['ConstraintError','TypeError','QuotaExceededError','VersionError'],
      before:[{id:1,name:'same'},{id:2,name:'same'}],after:[{id:1,name:'same'}]
    });
  });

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

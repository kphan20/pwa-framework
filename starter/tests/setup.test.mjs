import {test} from 'node:test';
import assert from 'node:assert/strict';
import {githubRepo} from '../.github/scripts/framework-source.mjs';
import {enable} from '../.github/scripts/setup-github.mjs';

test('the framework can belong to a different GitHub account',()=>{
  for (const input of ['https://github.com/shared/kit.git','git@github.com:shared/kit.git','ssh://git@github.com/shared/kit']){
    assert.equal(githubRepo(input),'shared/kit');
  }
  assert.throws(()=>githubRepo('../local'));
  assert.throws(()=>githubRepo('https://user:token@github.com/shared/kit'));
});

test('initial setup preserves default token permissions and requests Pages deployment',()=>{
  const calls=[];
  enable((path,method,body)=>{
    if(method)calls.push([path,method,body]);
    else if(path==='actions/permissions/workflow')return {default_workflow_permissions:'read'};
    else if(path==='')return {has_pages:false};
    else return {variables:[]};
  });
  assert.deepEqual(calls,[
    ['actions/permissions/workflow','PUT',{default_workflow_permissions:'read',can_approve_pull_request_reviews:true}],
    ['pages','POST',{build_type:'workflow'}],
    ['actions/variables','POST',{name:'PAGES_ENABLED',value:'true'}],
    ['actions/workflows/pages.yml/dispatches','POST',{ref:'main'}]
  ]);
});

import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {frameworkSource,githubRepo} from './framework-source.mjs';

// Deliberately run only by an app owner, never from CI or kit create.
export function enable(api) {
  const permissions = api('actions/permissions/workflow');
  if(!permissions.can_approve_pull_request_reviews){
    api('actions/permissions/workflow','PUT',{
      default_workflow_permissions:permissions.default_workflow_permissions,
      can_approve_pull_request_reviews:true
    });
  }
  if(!api('').has_pages) api('pages','POST',{build_type:'workflow'});
  else if(api('pages').build_type!=='workflow') api('pages','PUT',{build_type:'workflow'});
  const name='PAGES_ENABLED';
  const exists=api('actions/variables?per_page=100').variables.some(v=>v.name===name);
  api('actions/variables'+(exists?'/'+name:''),exists?'PATCH':'POST',{name,value:'true'});
  api('actions/workflows/pages.yml/dispatches','POST',{ref:'main'});
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const repo=githubRepo(execFileSync('git',['remote','get-url','origin'],{encoding:'utf8'}));
  if(process.argv[2]!==repo || process.argv[3]!=='--publish' || repo.toLowerCase()===frameworkSource().toLowerCase()){
    throw Error('Run from the app root with its exact OWNER/REPO and --publish. This enables Actions PR creation and approval and publishes the site.');
  }
  function api(path,method='GET',body){
    const args=['api','repos/'+repo+(path?'/'+path:''),'--method',method];
    if(body)args.push('--input','-');
    const output=execFileSync('gh',args,{encoding:'utf8',input:JSON.stringify(body)});
    return output.trim()?JSON.parse(output):{};
  }
  for(const workflow of ['pages.yml','framework-update.yml']){
    if(api('actions/workflows/'+workflow).state!=='active') throw Error('Push both workflows to main and enable Actions before setup.');
  }
  enable(api);
  console.log('Deployment requested: https://github.com/'+repo+'/actions');
}

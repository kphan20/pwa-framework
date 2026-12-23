import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

export function githubRepo(url){
  const match=/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)\/?$/.exec(url.trim());
  if(!match)throw Error('Expected a GitHub URL such as https://github.com/OWNER/REPO.git');
  return match[1].replace(/\.git$/,'');
}

export function frameworkSource(){
  return githubRepo(execFileSync('git',['config','--file','.gitmodules','--get','submodule.framework.url'],{encoding:'utf8'}));
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) console.log(frameworkSource());

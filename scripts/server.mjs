import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {extname,join} from 'node:path';
import {release} from '../kit.mjs';

const types={'.js':'text/javascript','.css':'text/css','.html':'text/html',
  '.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml',
  '.json':'application/json','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};

// Serve only the validated files that would ship in the Pages artifact.
export async function serve({dir=process.cwd(),scope='/',port=0,transform}={}){
  const files=release(dir,false);
  const server=createServer((req,res)=>{
    try{
      const path=new URL(req.url,'http://localhost').pathname;
      const file=path.slice(scope.length)||'index.html';
      if(!path.startsWith(scope)||!files.has(file)){
        res.writeHead(404);
        return res.end();
      }
      const data=readFileSync(join(dir,file));
      const output=transform?.(file,data)??data;
      res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(output);
    }catch{
      res.writeHead(500);
      res.end('Unable to serve this file.');
    }
  });
  server.listen(port,'127.0.0.1');
  await once(server,'listening');
  return {url:'http://127.0.0.1:'+server.address().port+scope,close:()=>server.close()};
}

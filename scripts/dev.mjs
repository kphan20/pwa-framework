import {serve} from './server.mjs';

const port=Number(process.env.PORT??8000);
if(!Number.isInteger(port)||port<0||port>65535)throw Error('PORT must be an integer between 0 and 65535.');
const {url}=await serve({port});
console.log('Serving the PWA at '+url+'  Press Ctrl+C to stop.');

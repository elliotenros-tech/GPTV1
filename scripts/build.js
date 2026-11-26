const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {build}=require('esbuild');
(async()=>{
 for(const directory of ['lib','public','scripts']){
  for(const name of fs.readdirSync(directory))if(name.endsWith('.js')&&name!=='realtime.js')execFileSync(process.execPath,['--check',path.join(directory,name)],{stdio:'inherit'});
 }
 execFileSync(process.execPath,['--check','server.js'],{stdio:'inherit'});
 await build({entryPoints:['src/realtime-client.js'],outfile:'public/realtime.js',bundle:true,format:'esm',platform:'browser',minify:true});
 console.log('Build passed: server and editor JavaScript checked; Realtime browser bundle generated.');
})().catch(()=>{console.error('Build failed.');process.exitCode=1;});

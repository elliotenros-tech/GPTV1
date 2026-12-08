// Run only on a trusted administrator machine. The password comes from hidden terminal input.
require('../lib/load-env');
const {createAccountStore,passwordHash,username}=require('../lib/accounts');
(async()=>{
 if(!process.stdin.isTTY)throw Error('Run this interactively in Terminal.');
 const name=username(process.argv[2]);
 process.stdout.write('New password (10–128 characters; input hidden): ');
 const password=await new Promise(resolve=>{
  let value='';process.stdin.setRawMode(true);process.stdin.resume();
  const input=chunk=>{for(const c of chunk.toString()){if(c==='\u0003')process.exit(130);if(c==='\r'||c==='\n'){process.stdin.setRawMode(false);process.stdin.pause();process.stdin.off('data',input);process.stdout.write('\n');resolve(value);return;}if(c==='\u007f'||c==='\b')value=value.slice(0,-1);else if(value.length<129)value+=c;}};
  process.stdin.on('data',input);
 });
 const stored=await passwordHash(password);
 if(!await createAccountStore().reset(name,stored))throw Error('No account with that username.');
 console.log('Password reset. Existing sessions for this account were revoked.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});

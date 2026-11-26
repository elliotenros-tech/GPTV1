const fs=require('node:fs');
const path=require('node:path');
// Existing process bindings win. Local overrides win over the base env file.
for(const name of ['.env.local','.env']){
 const file=path.join(__dirname,'..',name);
 if(fs.existsSync(file))process.loadEnvFile(file);
}

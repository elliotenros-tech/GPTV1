function createSql(){
 const {neon,neonConfig}=require('@neondatabase/serverless');
 const {fetch,EnvHttpProxyAgent}=require('undici');
 const dispatcher=new EnvHttpProxyAgent();
 neonConfig.fetchFunction=(url,options)=>fetch(url,{...options,dispatcher,signal:AbortSignal.timeout(15000)});
 return neon(process.env.DATABASE_URL);
}
module.exports={createSql};

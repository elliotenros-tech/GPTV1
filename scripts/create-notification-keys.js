const {generateVAPIDKeys}=require('web-push');
const {randomBytes}=require('node:crypto');
const keys=generateVAPIDKeys();
console.log('Add these to Render Environment. Keep the private key and cron secret private.');
console.log('VAPID_PUBLIC_KEY='+keys.publicKey);
console.log('VAPID_PRIVATE_KEY='+keys.privateKey);
console.log('VAPID_SUBJECT=https://parkdale-athletics.onrender.com');
console.log('NOTIFICATIONS_CRON_SECRET='+randomBytes(32).toString('base64url'));

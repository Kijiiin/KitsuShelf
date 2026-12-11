import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const sdk = new URL('./node_modules/firebase/',import.meta.url);
const output = new URL('./public/firebase-sdk/',import.meta.url);
const {version} = JSON.parse(await readFile(new URL('package.json',sdk),'utf8'));
const upstreamApp = `https://www.gstatic.com/firebasejs/${version}/firebase-app.js`;
const authSource = await readFile(new URL('firebase-auth.js',sdk),'utf8');
if (!authSource.includes(upstreamApp)) throw new Error('Moduli web Firebase incompatibili con questa versione.');

await mkdir(output,{recursive:true});
await Promise.all([
  copyFile(new URL('firebase-app.js',sdk),new URL('firebase-app.js',output)),
  copyFile(new URL('./node_modules/firebase-admin/LICENSE',import.meta.url),new URL('LICENSE',output)),
  copyFile(new URL('./src/firebase-session.mjs',import.meta.url),new URL('session.js',output)),
  writeFile(new URL('firebase-auth.js',output),authSource.replaceAll(upstreamApp,'./firebase-app.js'))
]);

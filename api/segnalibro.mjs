import { createHash } from 'node:crypto';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createFirebaseStore } from '../firebase-store.mjs';
import { handleApi } from '../api-routes.mjs';

const { FIREBASE_WEB_API_KEY, FIREBASE_WEB_APP_ID, FIREBASE_SERVICE_ACCOUNT_JSON } = process.env;
const json = (data,status = 200) => Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const rejectedTokens = new Set(['INVALID_ID_TOKEN','TOKEN_EXPIRED','USER_DISABLED','USER_NOT_FOUND','PROJECT_NUMBER_MISMATCH','TENANT_ID_MISMATCH']);
let firebase;

function initializeFirebase() {
  if (!FIREBASE_WEB_API_KEY || !FIREBASE_WEB_APP_ID || !FIREBASE_SERVICE_ACCOUNT_JSON) return null;
  if (!firebase) {
    const serviceAccount = JSON.parse(FIREBASE_SERVICE_ACCOUNT_JSON);
    const projectId = serviceAccount?.project_id;
    if (!/^[a-z][a-z0-9-]{4,29}$/.test(projectId || '')) throw new Error('Firebase project ID invalid');
    const app = initializeApp({projectId,credential:cert({
      projectId,clientEmail:serviceAccount.client_email,privateKey:serviceAccount.private_key
    })},'segnalibro');
    firebase = {
      config:{projectId,apiKey:FIREBASE_WEB_API_KEY,appId:FIREBASE_WEB_APP_ID,authDomain:`${projectId}.firebaseapp.com`},
      store:createFirebaseStore(getFirestore(app))
    };
  }
  return firebase;
}

async function authenticate(idToken, {apiKey,projectId}) {
  const parts = idToken.split('.');
  if (parts.length !== 3 || parts.some(part => !/^[\w-]+$/.test(part))) return null;
  let claims;
  try { claims = JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')); }
  catch { return null; }
  if (claims?.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}` || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128) return null;

  // The account lookup checks the ID token with Firebase. The decoded claims above only select our project.
  const lookup = new URL('https://identitytoolkit.googleapis.com/v1/accounts:lookup');
  lookup.searchParams.set('key',apiKey);
  const response = await fetch(lookup,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken}),signal:AbortSignal.timeout(7000)
  });
  const data = await response.json();
  if (!response.ok) {
    if (rejectedTokens.has(data.error?.message)) return null;
    throw new Error(`Firebase account lookup HTTP ${response.status}`);
  }
  const user = data.users?.[0];
  return user?.localId === claims.sub && !user.disabled ? user.localId : null;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const endpoint = url.searchParams.get('endpoint');
    if (!['library','community','config'].includes(endpoint)) return handleApi(endpoint,request);
    try {
      const active = initializeFirebase();
      if (endpoint === 'config') return request.method === 'GET' ? json({firebase:active?.config || null}) : json({error:'Metodo non consentito.'},405);
      const token = request.headers.get('authorization');
      if (!active || !token) return handleApi(endpoint,request,{auth:Boolean(active)});
      if (!/^Bearer \S{1,10000}$/.test(token)) return json({error:'Accedi di nuovo per continuare.'},401);
      const uid = await authenticate(token.slice(7),active.config);
      if (!uid) return json({error:'Accedi di nuovo per continuare.'},401);
      const owner = createHash('sha256').update(uid).digest('hex').slice(0,40);
      return handleApi(endpoint,request,{owner,store:active.store,auth:true});
    } catch (error) {
      console.error('Segnalibro Firebase',error.code || error.name);
      return json({error:'Firebase è temporaneamente indisponibile.'},503);
    }
  }
};

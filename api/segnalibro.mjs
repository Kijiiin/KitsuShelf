import { createHash } from 'node:crypto';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createFirebaseStore } from '../firebase-store.mjs';
import { handleApi } from '../api-routes.mjs';

const { FIREBASE_WEB_API_KEY, FIREBASE_WEB_APP_ID, FIREBASE_SERVICE_ACCOUNT_JSON } = process.env;
const json = (data,status = 200) => Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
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
      auth:getAuth(app),store:createFirebaseStore(getFirestore(app))
    };
  }
  return firebase;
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
      let verified;
      try { verified = await active.auth.verifyIdToken(token.slice(7)); }
      catch { return json({error:'Accedi di nuovo per continuare.'},401); }
      const owner = createHash('sha256').update(verified.uid).digest('hex').slice(0,40);
      return handleApi(endpoint,request,{owner,store:active.store,auth:true});
    } catch (error) {
      console.error('Segnalibro Firebase',error.code || error.name);
      return json({error:'Firebase è temporaneamente indisponibile.'},503);
    }
  }
};

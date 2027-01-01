import { getAppwriteClient } from './appwrite-client.js';
import { setServerXp } from './game-data-adapter.js';
const URL='https://nyc.cloud.appwrite.io/v1/functions/beta-api/executions';
let latest={lifetimeXp:0,spendableXp:0,level:1,gemsPerConversion:100};
async function request(payload){
 const {account}=getAppwriteClient();const jwt=await account.createJWT();
 const response=await fetch(URL,{method:'POST',headers:{'Content-Type':'application/json','X-Appwrite-Project':'6af69d7f00178e3e64c2'},body:JSON.stringify({body:JSON.stringify({...payload,userJwt:jwt.jwt}),async:false,method:'POST',path:'/',headers:{'Content-Type':'application/json'}})});
 const execution=await response.json();if(!response.ok)throw new Error(execution.message||'PBK XP service could not be reached.');
 let result={};try{result=JSON.parse(execution.responseBody||'{}')}catch{throw new Error('PBK XP service returned an unreadable response.')}
 if(execution.responseStatusCode<200||execution.responseStatusCode>=300||!result.ok)throw new Error(result.error||'PBK XP request failed.');
 if(Number.isFinite(Number(result.lifetimeXp))){latest={...latest,lifetimeXp:Number(result.lifetimeXp),spendableXp:Number(result.spendableXp)||0,level:Number(result.level)||Math.floor(Number(result.lifetimeXp||0)/250)+1,gemsPerConversion:Number(result.gemsPerConversion)||100};setServerXp(latest);}
 return result;
}
export async function loadXpProgress(){const r=await request({action:'xp.progress'});return {...latest,unlimited:!!r.unlimited};}
export async function awardGameXp(gameId,score){return request({action:'xp.game.complete',gameId,score});}
export async function getXpShop(){return request({action:'xp.store.list'});}
export async function buyXpReward(itemId){return request({action:'xp.store.buy',itemId});}
export async function convertXpToGems(xpAmount){return request({action:'xp.gems.convert',xpAmount,conversionId:crypto.randomUUID().replace(/-/g,'')});}

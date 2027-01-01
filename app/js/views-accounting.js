import { state, currentUser } from './store.js';
import { cloudSession, refreshCloudSessionIfNeeded } from './auth.js';
import { sbConfig } from './sync.js';
import { createAccountingWorkspace } from './accounting-workspace.js';
export function accountingView(){
 return createAccountingWorkspace({getSession:cloudSession, getActor:()=>{
  const s=cloudSession(),u=currentUser();
  return u&&s?.access_token&&String(u.email||'').toLowerCase()===String(s.user?.email||'').toLowerCase()?String(s.user?.id||''):'';
 },config:sbConfig,refreshSession:refreshCloudSessionIfNeeded,preferredCompany:()=>state.currentCompany,demo:()=>window.__ZOCO_DEMO__===true});
}

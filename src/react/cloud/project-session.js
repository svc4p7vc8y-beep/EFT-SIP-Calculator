export function projectSession(sessions,id,revision,name,tabId=''){
 const key=tabId||id,base=Number(revision)||0;
 let target=sessions.get(key);
 if(!target||target.id!==id||target.revision!==base){
  target={id,revision:base,name,tabId};sessions.set(key,target);
 }
 return target;
}
export const ownsProjectSession=(session,tab)=>!!session&&!!tab&&session.id===tab.serverId&&session.tabId===tab.id;

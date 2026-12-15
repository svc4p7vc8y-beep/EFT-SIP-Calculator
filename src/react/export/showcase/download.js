import atlas from '../../screens/surface-atlas.webp?inline';
import patterns from '../../screens/surface-patterns.js?raw';
import daylight from './day.webp?inline';
import cedar from './cedar.webp?inline';
import clearing from './clearing.webp?inline';
import template from './template.html?raw';
import viewer from './viewer.js?raw';
import { clientHtml, clientProposal } from './proposal.js';

export function downloadClientProposal(project,calculation,options) {
  const snapshot=clientProposal(project,calculation,options);
  const html=clientHtml(snapshot,template,viewer,clearing,cedar,daylight,atlas,patterns);
  const blob=new Blob([html],{type:'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  const number=snapshot.number.replace(/[^A-Za-zА-Яа-яЁё0-9_-]+/g,'-');
  link.download=['ЭФТ','Дом-3D',number,snapshot.total==null?'без-стоимости':'со-стоимостью',snapshot.date].filter(Boolean).join('_')+'.html';
  link.href=url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

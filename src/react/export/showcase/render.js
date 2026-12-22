import logo from '../../../../public/site-assets/eft-logo.webp?inline';
import atlas from '../../screens/surface-atlas.webp?inline';
import patterns from '../../screens/surface-patterns.js?raw';
import cedar from './cedar.webp?inline';
import template from './template.html?raw';
import gpu from './gpu.js?raw';
import viewer from './viewer.js?raw';
import { clientHtml } from './document.js';

const photos=import.meta.glob('./landscapes/*.webp',{eager:true,query:'?inline',import:'default'});
const landscapes=['village','forest','lake'].map(place=>
  ['spring','summer','autumn','winter'].map(season=>photos['./landscapes/'+place+'-'+season+'.webp'])
);

export function renderProposal(snapshot) {
  return clientHtml(snapshot,template,gpu+'\n'+viewer,{landscapes,cedar,atlas,patterns,logo});
}

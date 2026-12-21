import logo from '../../../../public/site-assets/eft-logo.webp?inline';
import atlas from '../../screens/surface-atlas.webp?inline';
import patterns from '../../screens/surface-patterns.js?raw';
import daylight from './day.webp?inline';
import cedar from './cedar.webp?inline';
import clearing from './clearing.webp?inline';
import template from './template.html?raw';
import gpu from './gpu.js?raw';
import viewer from './viewer.js?raw';
import { clientHtml } from './document.js';

export function renderProposal(snapshot) {
  return clientHtml(snapshot,template,gpu+'\n'+viewer,clearing,cedar,daylight,atlas,patterns,logo);
}

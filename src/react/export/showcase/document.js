import { contacts } from '../../../site/contacts.js';

export function clientHtml(data,template,viewer,clearing='',cedar='',daylight='',atlas='',patterns='',logo='') {
  const json=JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  const image=value=>/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(value) ? value : '';
  const library=patterns.replace(/^export (?=const |function )/gm,'');
  const phones=contacts.phones.map(number=>'<a href="tel:'+number.replace(/[^+0-9]/g,'')+'">'+number+'</a>').join('');
  const office=contacts.locations.find(location=>location.id==='office');
  return template.replace('/*LOGO*/',()=>image(logo)).replace('/*PHONES*/',()=>phones)
    .replace('/*OFFICE*/',()=>office.address).replace('/*EMAIL*/',()=>contacts.email)
    .replace('/*ATLAS*/',()=>image(atlas)).replace('/*PATTERNS*/',()=>library).replace('/*CLEARING*/',()=>image(clearing)).replace('/*CEDAR*/',()=>image(cedar))
    .replace('/*DAY*/',()=>image(daylight)).replace('/*VIEWER*/',()=>viewer).replace('/*DATA*/',()=>json);
}

export function clientHtml(data,template,viewer,clearing='',cedar='',daylight='',atlas='',patterns='') {
  const json=JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  const image=value=>/^data:image\/webp;base64,[a-zA-Z0-9+/]+=*$/.test(value) ? value : '';
  const library=patterns.replace(/^export (?=const |function )/gm,'');
  return template.replace('/*ATLAS*/',()=>image(atlas)).replace('/*PATTERNS*/',()=>library).replace('/*CLEARING*/',()=>image(clearing)).replace('/*CEDAR*/',()=>image(cedar))
    .replace('/*DAY*/',()=>image(daylight)).replace('/*VIEWER*/',()=>viewer).replace('/*DATA*/',()=>json);
}

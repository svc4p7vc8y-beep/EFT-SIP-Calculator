import {preliminaryTimberHeader} from './eft-structural-engine.js';

export const BEAM_PACKAGE_SOURCE = 'https://research.fs.usda.gov/download/treesearch/37423.pdf';
export const beamBoardCountLabel=count=>`${count} ${count===1?'доска':count<=4?'доски':'досок'}`;
const numeric=(value,fallback='')=>value!==''&&value!=null&&Number.isFinite(Number(value))?Number(value):fallback;
export function normalizeBeamPackage(raw={},member={}) {
 raw=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
 const section=String(member.packageProfile||member.profile||'50×150').split(/[×xх]/).map(Number);
 return {mode:raw.mode==='manual'?'manual':'auto',
  boardThicknessMm:numeric(raw.boardThicknessMm,section[0]||50),boardDepthMm:numeric(raw.boardDepthMm,section[1]||150),
  manualCount:numeric(raw.manualCount,Number(member.packageCount)||2),
  bearingLeftMm:numeric(raw.bearingLeftMm),bearingRightMm:numeric(raw.bearingRightMm),
  lineLoadKNperM:numeric(raw.lineLoadKNperM),designBendingMPa:numeric(raw.designBendingMPa),designShearMPa:numeric(raw.designShearMPa),elasticModulusMPa:numeric(raw.elasticModulusMPa),
  deflectionLimitRatio:numeric(raw.deflectionLimitRatio,300)};
}
export function frameBeamPackageReport(member,raw=member.beamPackage||{}) {
 const c=normalizeBeamPackage(raw,member),length=Math.hypot(member.x2-member.x1,member.y2-member.y1,member.z2-member.z1),missing=[];
 if(!Number.isFinite(length)||length<=0)return {status:'invalid',message:'Проверьте длину балки.',settings:c};
 for(const [key,label] of [['boardThicknessMm','Толщина доски'],['boardDepthMm','Высота доски']])if(!(c[key]>=20&&c[key]<=1000))return {status:'invalid',message:`${label}: допустимо от 20 до 1000 мм.`,settings:c};
 if(!Number.isInteger(c.manualCount)||c.manualCount<1||c.manualCount>8)return {status:'invalid',message:'В пакете допустимо от 1 до 8 целых досок.',settings:c};
 for(const [key,label] of [['bearingLeftMm','Опирание слева'],['bearingRightMm','Опирание справа'],['lineLoadKNperM','Погонная нагрузка'],['designBendingMPa','Сопротивление изгибу'],['designShearMPa','Сопротивление срезу'],['elasticModulusMPa','Модуль упругости'],['deflectionLimitRatio','Предел прогиба']])if(!(c[key]>0))missing.push(label);
 if(missing.length)return {status:'missing',message:`Для автоподбора заполните: ${missing.join(', ')}.`,missing,settings:c,length};
 const clear=length-c.bearingLeftMm-c.bearingRightMm;
 if(clear<=0)return {status:'invalid',message:'Сумма участков опирания должна быть меньше длины балки.',settings:c};
 const check=count=>preliminaryTimberHeader({clearOpeningM:clear/1000,bearingLeftM:c.bearingLeftMm/1000,bearingRightM:c.bearingRightMm/1000,boardCount:count,boardThicknessMM:c.boardThicknessMm,boardDepthMM:c.boardDepthMm,lineLoadKNperM:c.lineLoadKNperM,designBendingMPa:c.designBendingMPa,designShearMPa:c.designShearMPa,elasticModulusMPa:c.elasticModulusMPa,deflectionLimitRatio:c.deflectionLimitRatio});
 let recommended=null;for(let n=2;n<=8;n++)if(check(n).preliminarySectionScreen==='WITHIN_INPUT_LIMITS'){recommended=n;break;}
 const count=c.mode==='manual'?c.manualCount:recommended||Math.max(1,Math.min(8,Number(member.packageCount)||2));
 return {status:recommended?'ready':'exceeded',settings:c,length,recommended,count,check:check(count||8),message:recommended?`Предварительный подбор: ${beamBoardCountLabel(recommended)}.`:'Даже 8 досок не проходят заданные условия. Увеличьте высоту доски или добавьте опору.',source:BEAM_PACKAGE_SOURCE};
}
export function applyFrameBeamPackage(member,raw=member.beamPackage||{}) {
 const report=frameBeamPackageReport(member,raw),c=report.settings;
 if(report.status==='invalid')throw new Error(report.message);
 // No unsubstantiated automatic increase on missing inputs or an exceeded range.
 const count=c.mode==='manual'?c.manualCount:report.recommended||Math.max(1,Math.min(8,Number(member.packageCount)||2));
 const packageProfile=`${c.boardThicknessMm}×${c.boardDepthMm}`;
 return {...member,beamPackage:c,packageCount:count,packageProfile,packagePricing:'board',profile:`${c.boardThicknessMm*count}×${c.boardDepthMm}`,name:`Клеёная балка силового каркаса · ${beamBoardCountLabel(count)}`,...(member.packageProfile&&member.packageProfile!==packageProfile?{estimateCatalogId:''}:{})};
}

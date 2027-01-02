import { normalizeMarkRegistry } from './production-identities.js';
import {normalizeBeamPackage} from '../calculations/frame-beam-package.js';
import { normalizeConstructionSources } from './construction-sources.js';
import { normalizeSourceBaseline } from './source-baseline.js';
import { normalizeAutoRoofSupports } from './auto-roof-supports.js';
import {normalizeRoofDesign} from './roof-design.js';
import {normalizeRoofEditor} from '../planner/roof-support-editor.js';
import {normalizeTimberProcurement} from './timber-procurement.js';

export function normalizeDrawingLabels(value) {
  const record=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.entries(v).slice(0,2000):[];
  return Object.fromEntries(record(value).map(([view,labels])=>[view,Object.fromEntries(record(labels).map(([key,item])=>[key,{
    ...(typeof item?.text==='string'?{text:item.text.slice(0,300)}:{}),
    ...(Array.isArray(item?.offset)&&item.offset.length===2&&item.offset.every(n=>typeof n==='number'&&Number.isFinite(n))?{offset:item.offset}:{}),
  }]))]));
}

export function normalizeProductionCutting(value = {}) {
  value = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  // Preserve finite out-of-range input so validation can report it, not silently replace it.
  const number = (key, fallback) => value[key] != null && Number.isFinite(Number(value[key])) && value[key] !== '' ? Number(value[key]) : fallback;
  const record = source => source && typeof source === 'object' && !Array.isArray(source) ? Object.fromEntries(Object.entries(source).slice(0, 2000).map(([key, item]) => [key, item !== '' && item != null && Number.isFinite(Number(item)) && Number(item) >= 0 && Number(item) <= 30000 ? Number(item) : ''])) : {};
  const jointTolerance = value.bindingJointToleranceMm;
  return {
    ...(value.supportLayout&&typeof value.supportLayout==='object'?{supportLayout:{
      ceiling:value.supportLayout.ceiling===true,
      ...(typeof value.supportLayout.ridge==='boolean'?{ridge:value.supportLayout.ridge}:{}),
      plates:value.supportLayout.plates===true,
      ...(value.supportLayout.ceilingHeaders===false?{ceilingHeaders:false}:{}),
    }}:{}),
    ...(value.rafterExtensions&&typeof value.rafterExtensions==='object'?{rafterExtensions:{...value.rafterExtensions}}:{}),
    ...(value.openingPortal&&typeof value.openingPortal.gapId==='string'?{openingPortal:{...value.openingPortal}}:{}),
    timberProcurement:normalizeTimberProcurement(value.timberProcurement),
    markRegistry: normalizeMarkRegistry(value.markRegistry),
    constructionSources: normalizeConstructionSources(value.constructionSources),
    sourceBaseline: normalizeSourceBaseline(value.sourceBaseline),
    frameStepMm: number('frameStepMm', 625, 100, 2500),
    partitionClearGapMm: value.partitionClearGapMm===''?'':number('partitionClearGapMm',590),
    rafterClearGapMm: number('rafterClearGapMm',''),
    rafterEndCuts: value.rafterEndCuts===true,
    partitionSipAlignment: value.partitionSipAlignment!==false,
    floorPartitionAlignment: value.floorPartitionAlignment===true,
    partitionNotchFace: value.partitionNotchFace==='back'?'back':'front',
    roofSupportSipAlignment: value.roofSupportSipAlignment===true,
    detailedFrameEstimate: value.detailedFrameEstimate !== false,
    partitionBracing: value.partitionBracing !== false,
    partitionBraceProfile: typeof value.partitionBraceProfile==='string'?value.partitionBraceProfile.trim().replace(/[хx]/g,'×'):'25×150',
    partitionBraceDirection: ['left-right','right-left'].includes(value.partitionBraceDirection)?value.partitionBraceDirection:'auto',
    partitionBraceNotchDepthMm: number('partitionBraceNotchDepthMm',''),
    bearingEdgeNotchDepthMm: number('bearingEdgeNotchDepthMm',''),
    bearingEdgeBoard: value.bearingEdgeBoard !== false,
    partitionCornerBacking: value.partitionCornerBacking !== false,
    wallPanelMode: value.wallPanelMode === 'grid' ? 'grid' : 'full',
    gableFrameProfile: typeof value.gableFrameProfile==='string' ? value.gableFrameProfile.trim().replace(/[хx]/g,'×') : '50×150',
    windowSillMm: number('windowSillMm', 850),
    // No source-approved deviation: absent stays blank, explicit zero survives.
    bindingJointToleranceMm: jointTolerance == null || (typeof jointTolerance === 'string' && !jointTolerance.trim()) ? ''
      : ['number', 'string'].includes(typeof jointTolerance) ? Number(jointTolerance) : 'Некорректный тип параметра',
    kerfMm: number('kerfMm', '', 0, 20),
    endAllowanceMm: number('endAllowanceMm', '', 0, 100),
    stockLengthMm: number('stockLengthMm', 6000, 500, 15000),
    minPanelWidthMm: number('minPanelWidthMm', 250, 1, 1250),
    splineWidthMm: number('splineWidthMm', 90, 20, 300),
    edgeWidthMm: number('edgeWidthMm', 45, 20, 300),
    staggered: value.staggered !== false,
    ceilingVoidBoundary: value.ceilingVoidBoundary==='room'?'room':'outer-wall',
    ceilingBearingAlignment: value.ceilingBearingAlignment !== false,
    ceilingMaxSpanMm: value.ceilingMaxSpanMm==null?'':value.ceilingMaxSpanMm,
    counterLathProfile: typeof value.counterLathProfile==='string'?value.counterLathProfile.trim().replace(/[xх]/g,'×'):'',
    rafterGeometry: value.rafterGeometry==='estimate'?'estimate':'wallSlope',
    autoRoofSupports: normalizeAutoRoofSupports(value.autoRoofSupports),
    roofEditor: normalizeRoofEditor(value.roofEditor),
    windowSupportHeaders:{enabled:value.windowSupportHeaders?.enabled===true,underPurlins:value.windowSupportHeaders?.underPurlins!==false,bearingMm:value.windowSupportHeaders?.bearingMm==null?150:Number(value.windowSupportHeaders.bearingMm)},
    roofFrameConfig: value.roofFrameConfig&&typeof value.roofFrameConfig==='object'?{variant:['single','double','triple','a-frame'].includes(value.roofFrameConfig.variant)?value.roofFrameConfig.variant:'double',profile:value.roofFrameConfig.profile==='50×100'?'50×100':'50×150',gapMm:Number(value.roofFrameConfig.gapMm)||590,baseZ:value.roofFrameConfig.baseZ==null?'':value.roofFrameConfig.baseZ,alignSipPosts:value.roofFrameConfig.alignSipPosts!==false,replaceRidge:value.roofFrameConfig.replaceRidge===true,sourceKey:typeof value.roofFrameConfig.sourceKey==='string'?value.roofFrameConfig.sourceKey:''}:null,
    profileMode: value.profileMode === 'estimate' ? 'estimate' : 'saved',
    allowRotation: value.allowRotation === true,
    continuousMembers: value.continuousMembers === true,
    floorDirection: ['x','y'].includes(value.floorDirection)?value.floorDirection:'auto',
    roofDirection: ['x','y'].includes(value.roofDirection)?value.roofDirection:'auto',
    ceilingDirection: ['x','y'].includes(value.ceilingDirection)?value.ceilingDirection:'auto',
    interfloorDirection: ['x','y'].includes(value.interfloorDirection)?value.interfloorDirection:'auto',
    layouts: value.layouts && typeof value.layouts === 'object' && !Array.isArray(value.layouts) ? value.layouts : {},
    excludedGables:Array.isArray(value.excludedGables)?[...new Set(value.excludedGables.filter(id=>typeof id==='string'&&id.startsWith('ФР-')))].slice(0,200):[],
    gableLinks: value.gableLinks && typeof value.gableLinks==='object' && !Array.isArray(value.gableLinks) ? value.gableLinks : {},
    roofSheets: value.roofSheets && typeof value.roofSheets==='object' && !Array.isArray(value.roofSheets) ? value.roofSheets : {},
    roofDesign:normalizeRoofDesign(value.roofDesign),
    showPlatforms:value.showPlatforms!==false,
    partitionFasteners: Array.isArray(value.partitionFasteners)?value.partitionFasteners.filter(r=>r&&typeof r==='object').slice(0,100).map((r,i)=>({id:String(r.id||`pf-${i}`),catalogId:String(r.catalogId||''),qty:r.qty!==''&&Number.isFinite(Number(r.qty))&&Number(r.qty)>=0?Number(r.qty):''})):[],
    assemblyNodes: Array.isArray(value.assemblyNodes)?value.assemblyNodes.filter(n=>n&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&Math.abs(n.x)<=100000&&Math.abs(n.y)<=100000).slice(0,200).map((n,i)=>({id:String(n.id||`node-${i+1}`),x:n.x,y:n.y,floor:Math.max(1,Number(n.floor)||1),nodeRef:String(n.nodeRef||'').slice(0,200)})):[],
    drawingDimensions: value.drawingDimensions && typeof value.drawingDimensions==='object' && !Array.isArray(value.drawingDimensions) ? Object.fromEntries(Object.entries(value.drawingDimensions).slice(0,500).map(([key,list])=>[key,Array.isArray(list)?list.filter(d=>d&&[d.a,d.b].every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=100000))&&(!d.offset||Array.isArray(d.offset)&&d.offset.length===2&&d.offset.every(Number.isFinite))).slice(0,100):[]])) : {},
    drawingLabels: normalizeDrawingLabels(value.drawingLabels),
    drawingFontScales: value.drawingFontScales && typeof value.drawingFontScales==='object' && !Array.isArray(value.drawingFontScales) ? Object.fromEntries(Object.entries(value.drawingFontScales).slice(0,2000).filter(([,n])=>typeof n==='number'&&Number.isFinite(n)&&n>=.5&&n<=2)) : {},
    roofPlanLines:{enabled:value.roofPlanLines?.enabled===true,axis:value.roofPlanLines?.axis==='y'?'y':'x',lines:Array.isArray(value.roofPlanLines?.lines)?value.roofPlanLines.lines.slice(0,24).filter(line=>line&&['offset','start','end'].every(key=>Number.isFinite(Number(line[key])))).map((line,i)=>({id:String(line.id||`roof-line-${i+1}`).slice(0,100),offset:Number(line.offset),start:Number(line.start),end:Number(line.end)})):[]},
    roofSupports: Array.isArray(value.roofSupports) ? value.roofSupports.filter(item=>item && typeof item==='object').slice(0,200).map((item,index)=>({
      ...item,...(item.beamPackage?{beamPackage:normalizeBeamPackage(item.beamPackage,item)}:{}),...(item.hasStableSourceId===false||!item.id?{hasStableSourceId:false}:{}),id:String(item.id||`support-${index+1}`),name:String(item.name||'').slice(0,200),
      type:['purlin','post','beam','rafter','brace','tie','sleeper','sprengel','foundation'].includes(item.type)?item.type:'purlin',
      ...(item.bearingTruss?{bearingTruss:true,trussDepthMm:Math.max(101,Math.min(3000,Number(item.trussDepthMm)||330)),trussWebStepMm:Math.max(100,Math.min(2000,Number(item.trussWebStepMm)||600)),...Object.fromEntries(['trussOverhangStartMm','trussOverhangEndMm','trussRafterOverhangMm'].map(k=>[k,Math.max(0,Math.min(3000,Number(item[k])||0))]))}:{}),
      profile:String(item.profile||'').slice(0,100),nodeRef:String(item.nodeRef||'').slice(0,200),
      ...(item.referenceOnly===undefined?{}:{referenceOnly:item.referenceOnly===true}),
      ...(item.estimateEnabled===undefined?{}:{estimateEnabled:item.estimateEnabled===true}),
      ...(item.estimateCatalogId===undefined?{}:{estimateCatalogId:String(item.estimateCatalogId||'').slice(0,100)}),
      ...(item.upperSupport===undefined?{}:{upperSupport:String(item.upperSupport||'').slice(0,200)}),
      ...(item.upperBearing==='underside'?{upperBearing:'underside'}:{}),
      startSupport:String(item.startSupport||''),endSupport:String(item.endSupport||''),foundationRef:String(item.foundationRef||'').slice(0,200),
    })) : [],
    memberOverrides: value.memberOverrides && typeof value.memberOverrides === 'object' && !Array.isArray(value.memberOverrides) ? value.memberOverrides : {},
    structuralWallLayouts: value.structuralWallLayouts&&typeof value.structuralWallLayouts==='object'?Object.fromEntries(Object.entries(value.structuralWallLayouts).filter(([k,v])=>k.length<500&&v&&typeof v==='object'&&v.mode==='manual').slice(0,100)):{},
    elevationGuides: value.elevationGuides&&typeof value.elevationGuides==='object'?Object.fromEntries(Object.entries(value.elevationGuides).filter(([k,v])=>k.length<500&&Array.isArray(v)).slice(0,100).map(([k,v])=>[k,v.filter(g=>g&&(['x','z'].includes(g.axis)?Number.isFinite(g.value)&&Math.abs(g.value)<=100000:g.axis==='slope'&&[g.a,g.b].every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000)))).slice(0,2000)])):{},
    manualPanels: Array.isArray(value.manualPanels) ? value.manualPanels.filter(item=>item && typeof item === 'object').slice(0, 100).map((item,index)=>({...(item.hasStableSourceId===false||!item.id?{hasStableSourceId:false}:{}),id:String(item.id || `panel-${index+1}`),name:String(item.name || '').slice(0,200),family:String(item.family || 'pps'),thickness:item.thickness == null ? 174 : Number(item.thickness),quantity:item.quantity == null ? 1 : Number(item.quantity),contour:typeof item.contour === 'string' ? item.contour : JSON.stringify(item.contour || [])})) : [],
    approval: value.approval && typeof value.approval === 'object' ? value.approval : {},
    openingSills: record(value.openingSills),
    wallAdditions: record(value.wallAdditions),
    manualParts: Array.isArray(value.manualParts) ? value.manualParts.filter(item => item && typeof item === 'object').slice(0, 500).map((item, index) => ({ ...(item.hasStableSourceId===false||!item.id?{hasStableSourceId:false}:{}), id: String(item.id || `manual-${index + 1}`), name: String(item.name || '').slice(0, 200), profile: String(item.profile || '').slice(0, 100), length: item.length !== '' && Number.isFinite(Number(item.length)) ? Number(item.length) : '', quantity: item.quantity !== '' && Number.isFinite(Number(item.quantity)) ? Number(item.quantity) : '', ...(item.estimateEnabled === undefined ? {} : { estimateEnabled: item.estimateEnabled === true }), ...(item.estimateCatalogId === undefined ? {} : { estimateCatalogId: String(item.estimateCatalogId || '').slice(0, 100) }) })) : [],
    notes: typeof value.notes === 'string' ? value.notes.slice(0, 10000) : '',
  };
}

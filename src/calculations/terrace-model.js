import {normalizeRailings} from './railing-model.js';
const FOUNDATION_MODES = new Set(['shared', 'separate', 'none']);
const BINDING_MODES = new Set(['shared', 'separate', 'none']);
const ROOF_MODES = new Set(['none', 'cold', 'warm', 'shared']);
const ROOF_SHAPES = new Set(['shed', 'continuation', 'gable']);
const AREA_MODES = new Set(['auto', 'manual']);
const GABLE_TYPES = new Set(['none', 'auto', 'cold', 'sip']);
const POST_SECTIONS = new Set(['auto', '100x100', '150x100']);

const positive = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

const choice = (value, choices, fallback) => choices.has(value) ? value : fallback;
const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
};

export const TERRACE_PROJECT_DEFAULTS = Object.freeze({
  foundation: Object.freeze({ mode: 'shared' }),
  binding: Object.freeze({ mode: 'shared' }),
  roof: Object.freeze({
    mode: 'none',
    shape: 'shed',
    areaMode: 'auto',
    manualArea: 0,
    frontOverhang: 0.3,
    sideOverhang: 0.3,
    highHeight: 2.6,
    lowHeight: 2.2,
    ridgeHeight: 0.8,
    gableType: 'auto',
    gableCount: 1,
    postSection: 'auto',
    wastePercent: 10
  })
});

export function normalizeTerracePlatform(platform = {}) {
  const foundationMode = choice(platform.foundation?.mode, FOUNDATION_MODES, TERRACE_PROJECT_DEFAULTS.foundation.mode);
  const bindingFallback = foundationMode === 'none' ? 'none' : TERRACE_PROJECT_DEFAULTS.binding.mode;
  const bindingMode = foundationMode === 'none'
    ? 'none'
    : choice(platform.binding?.mode, BINDING_MODES, bindingFallback);
  const roof = platform.roof || {};
  return {
    ...platform,
    stairOffset: Number.isFinite(Number(platform.stairOffset)) ? Number(platform.stairOffset) : 0,
    deckEnabled:platform.deckEnabled!==false,
    joistsEnabled:platform.joistsEnabled!==false,
    railings:normalizeRailings(platform.railings),
    railingSettings:{heightMm:950,bottomGapMm:100,maxSpanMm:1500,...(platform.railingSettings||{})},
    joistSpacingMm: Number.isFinite(Number(platform.joistSpacingMm)) && Number(platform.joistSpacingMm) >= 200 && Number(platform.joistSpacingMm) <= 1200
      ? Number(platform.joistSpacingMm) : 500,
    foundation: { ...platform.foundation, mode: foundationMode },
    binding: { ...platform.binding, mode: bindingMode },
    roof: {
      ...roof,
      mode: choice(roof.mode, ROOF_MODES, TERRACE_PROJECT_DEFAULTS.roof.mode),
      shape: choice(roof.shape, ROOF_SHAPES, TERRACE_PROJECT_DEFAULTS.roof.shape),
      inheritMainRoof: roof.inheritMainRoof !== false,
      areaMode: choice(roof.areaMode, AREA_MODES, TERRACE_PROJECT_DEFAULTS.roof.areaMode),
      manualArea: positive(roof.manualArea, TERRACE_PROJECT_DEFAULTS.roof.manualArea),
      frontOverhang: positive(roof.frontOverhang, TERRACE_PROJECT_DEFAULTS.roof.frontOverhang),
      sideOverhang: positive(roof.sideOverhang, TERRACE_PROJECT_DEFAULTS.roof.sideOverhang),
      highHeight: positive(roof.highHeight, TERRACE_PROJECT_DEFAULTS.roof.highHeight),
      lowHeight: positive(roof.lowHeight, TERRACE_PROJECT_DEFAULTS.roof.lowHeight),
      ridgeHeight: positive(roof.ridgeHeight, TERRACE_PROJECT_DEFAULTS.roof.ridgeHeight),
      gableType: choice(roof.gableType, GABLE_TYPES, TERRACE_PROJECT_DEFAULTS.roof.gableType),
      gableCount: Math.min(2, Math.round(positive(roof.gableCount, TERRACE_PROJECT_DEFAULTS.roof.gableCount))),
      postSection: choice(roof.postSection, POST_SECTIONS, TERRACE_PROJECT_DEFAULTS.roof.postSection),
      wastePercent: positive(roof.wastePercent, TERRACE_PROJECT_DEFAULTS.roof.wastePercent)
    }
  };
}

// Continuation uses the current main roof unless the project explicitly opts out.
// The saved terrace values remain intact and can be restored with one switch.
export function resolveTerracePlatform(platform = {}, mainRoof = {}, house = {}) {
  const normalized = normalizeTerracePlatform(platform);
  if (normalized.roof.shape !== 'continuation' || ['none', 'shared'].includes(normalized.roof.mode) || !normalized.roof.inheritMainRoof) return normalized;
  const mainType = mainRoof.type;
  const side = terraceAttachmentSide(normalized, house);
  const gableEnd = mainRoof.shape === 'gable' && (mainRoof.ridgeAxis === 'y' ? side === 'top' || side === 'bottom' : side === 'left' || side === 'right');
  return {
    ...normalized,
    roof: {
      ...normalized.roof,
      mode: mainType === 'sip' ? 'warm' : mainType === 'cold' || mainType === 'combo' ? 'cold' : normalized.roof.mode,
      frontOverhang: positive(gableEnd ? mainRoof.gableOverhang : mainRoof.eaveOverhang, normalized.roof.frontOverhang),
      sideOverhang: positive(gableEnd ? mainRoof.eaveOverhang : mainRoof.gableOverhang, normalized.roof.sideOverhang),
      rafterStep: positive(mainRoof.rafterStep, normalized.roof.rafterStep || 0.6),
      ridgeHeight: positive(mainRoof.ridgeHeight, normalized.roof.ridgeHeight),
      wastePercent: positive(mainRoof.wastePercent, normalized.roof.wastePercent),
    }
  };
}

export function terraceAttachmentSide(platform = {}, house = {}) {
  const x = Number(platform.x) || 0;
  const y = Number(platform.y) || 0;
  const width = positive(platform.w);
  const height = positive(platform.h);
  const houseWidth = positive(house.w);
  const houseHeight = positive(house.h);
  const ring=Array.isArray(house.points)&&house.points.length>=3?house.points:null;
  const left=ring?Math.min(...ring.map(p=>p.x)):0,right=ring?Math.max(...ring.map(p=>p.x)):houseWidth;
  const top=ring?Math.min(...ring.map(p=>p.y)):0,bottom=ring?Math.max(...ring.map(p=>p.y)):houseHeight;
  const candidates = [
    ['top', Math.abs(y + height-top)],
    ['right', Math.abs(x - right)],
    ['bottom', Math.abs(y - bottom)],
    ['left', Math.abs(x + width-left)]
  ];
  return candidates.sort((left, right) => left[1] - right[1])[0][0];
}

export function calculateTerraceRoof(platform = {}, house = {}, options = {}) {
  const normalized = resolveTerracePlatform(platform, options.mainRoof, house);
  const roof = normalized.roof.mode === 'shared' ? { ...normalized.roof, mode: 'none' } : normalized.roof;
  const side = terraceAttachmentSide(normalized, house);
  const horizontalAttachment = side === 'top' || side === 'bottom';
  const attachedLength = horizontalAttachment ? positive(normalized.w) : positive(normalized.h);
  const projection = horizontalAttachment ? positive(normalized.h) : positive(normalized.w);
  const roofWidth = attachedLength + roof.sideOverhang * 2;
  const roofRun = projection + roof.frontOverhang;
  const gableSlopeEdge = Math.hypot(roofWidth / 2, roof.ridgeHeight);
  const shedSlopeEdge = roof.shape === 'continuation'
    ? roofRun * Math.max(1, positive(options.mainSlopeCoefficient, 1))
    : Math.hypot(roofRun, Math.abs(roof.highHeight - roof.lowHeight));
  let automaticArea = 0;
  if (roof.mode !== 'none') {
    if (roof.shape === 'gable') {
      automaticArea = 2 * roofRun * Math.hypot(roofWidth / 2, roof.ridgeHeight);
    } else if (roof.shape === 'continuation') {
      automaticArea = roofWidth * roofRun * Math.max(1, positive(options.mainSlopeCoefficient, 1));
    } else {
      automaticArea = roofWidth * Math.hypot(roofRun, Math.abs(roof.highHeight - roof.lowHeight));
    }
  }
  const netArea = roof.mode === 'none' ? 0 : (roof.areaMode === 'manual' ? roof.manualArea : automaticArea);
  const resolvedGableType = roof.gableType === 'auto' ? (roof.mode === 'warm' ? 'sip' : 'cold') : roof.gableType;
  const gableArea = roof.mode !== 'none' && roof.shape === 'gable' && resolvedGableType !== 'none'
    ? roofWidth * roof.ridgeHeight / 2 * roof.gableCount
    : 0;
  const requestedSection = roof.postSection === 'auto'
    ? (positive(options.wallPanelThickness, 174) <= 124 ? '100x100' : '150x100')
    : roof.postSection;
  const [postWidthMm, postDepthMm] = requestedSection.split('x').map(Number);
  const postSpacing = Math.max(0.5, positive(options.postSpacing, 3));
  const postCount = roof.mode === 'none' || !attachedLength ? 0 : Math.max(2, Math.ceil(attachedLength / postSpacing) + 1);
  const postLength = postCount * Math.max(0, roof.lowHeight);
  const tieLength = postCount && attachedLength > 0 ? attachedLength : 0;
  return {
    side,
    mode: roof.mode,
    shape: roof.shape,
    attachedLength: round(attachedLength, 3),
    projection: round(projection, 3),
    roofWidth: round(roofWidth, 3),
    roofRun: round(roofRun, 3),
    slopeLength: round(roof.shape === 'gable' ? gableSlopeEdge : shedSlopeEdge, 3),
    netArea: round(netArea, 2),
    purchaseArea: round(netArea * (1 + roof.wastePercent / 100), 2),
    ridgeLength: roof.mode !== 'none' && roof.shape === 'gable' ? round(roofRun, 3) : 0,
    eaveLength: roof.mode === 'none' ? 0 : round(roof.shape === 'gable' ? roofRun * 2 : roofWidth, 3),
    vergeLength: roof.mode === 'none' ? 0 : round(roof.shape === 'gable' ? gableSlopeEdge * 4 : shedSlopeEdge * 2, 3),
    gableType: resolvedGableType,
    gableArea: round(gableArea, 2),
    gablePurchaseArea: round(gableArea * (1 + roof.wastePercent / 100), 2),
    postSection: requestedSection,
    postCount,
    postLength: round(postLength, 2),
    postVolume: round(postLength * postWidthMm / 1000 * postDepthMm / 1000, 3),
    tieLength: round(tieLength, 3),
    tieVolume: round(tieLength * postWidthMm / 1000 * postDepthMm / 1000, 3),
    wastePercent: roof.wastePercent
  };
}

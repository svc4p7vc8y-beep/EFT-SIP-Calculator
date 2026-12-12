export const houseSizeLimits = {
  length: { label: 'Длина дома', min: 4, max: 14 },
  width: { label: 'Ширина дома', min: 4, max: 10 },
  height: { label: 'Высота стен', min: 2.4, max: 3 },
  extensionLength: { label: 'Длина выступа', min: 1, max: 8 },
  extensionDepth: { label: 'Глубина выступа', min: 1, max: 4 },
};

export const studioLimits = { ...houseSizeLimits, length: {min:3,max:16}, width:{min:3,max:15} };
export const extensionPositions = { left:'Слева', center:'По центру', right:'Справа' };

export const initialHouseSize = {
  length: '10', width: '8', height: '2.5',
  extensionLength: '3', extensionDepth: '2', extensionPosition: 'right',
};

export function estimateFootprint(values, extended, limits = houseSizeLimits) {
  const dimensions = {};
  for (const [field, { min, max }] of Object.entries(limits)) {
    if (!extended && field.startsWith('extension')) continue;
    const value = Number(String(values[field]).replace(',', '.'));
    if (!Number.isFinite(value) || value < min || value > max) return null;
    dimensions[field] = Math.round(value * 1000);
  }
  const { length, width, height, extensionLength = 0, extensionDepth = 0 } = dimensions;
  if (extended && extensionLength > length - 1000) return null;
  const points = [[0,0], [length,0]];
  if (values.court && limits !== houseSizeLimits) {
    const [left,right,top] = values.court.map(value=>Math.round(value*1000));
    if (!(left>0 && left<right && right<length && top>0 && top<width)) return null;
    points.push([length,width],[right,width],[right,top],[left,top],[left,width],[0,width]);
    return {length,width,height,points,extensionDepth,extensionLength,
      area:(length*width-(right-left)*(width-top))/1e6,
      perimeter:2*(length+2*width-top)/1000};
  }
  if (extended) {
    const freeLength = length - extensionLength;
    const position = values.extensionPosition ?? initialHouseSize.extensionPosition;
    const start = position === 'left' ? 0 : position === 'center' ? Math.floor(freeLength / 2) : freeLength;
    const end = start + extensionLength;
    if (end < length) points.push([length,width], [end,width]);
    points.push([end,width+extensionDepth], [start,width+extensionDepth]);
    if (start > 0) points.push([start,width], [0,width]);
  } else {
    points.push([length,width], [0,width]);
  }
  return {
    length, width, height, extensionLength, extensionDepth, points,
    area: (length * width + extensionLength * extensionDepth) / 1e6,
    perimeter: 2 * (length + width + extensionDepth) / 1000,
  };
}

import {rectanglePoints} from '../planner/geometry.js';

// Empty dimensions mean a drawing sheet. Its nominal size is never an input.
export function projectDimensions(length, width) {
  const values = [length, width].map(v => String(v ?? '').trim().replace(',', '.'));
  if (values.every(v => !v)) return null;
  if (!values.every(v => /^\d+(?:\.\d{1,2})?$/.test(v) && Number(v) >= 3 && Number(v) <= 100)) {
    return {error: 'Задайте обе стороны от 3 до 100 м с точностью до сантиметра или оставьте оба поля пустыми.'};
  }
  return {w: Number(values[0]), h: Number(values[1])};
}

export function canDrawRectangle(plan) {
  return plan.house.contourDefined === false && !plan.house.points?.length &&
    !plan.existingBuilding && !plan.attachment;
}

export function drawHouseRectangle(plan, {w, h}) {
  if (!canDrawRectangle(plan) || ![w, h].every(v => Number.isFinite(v) && v > 0)) return false;
  Object.assign(plan.house, {w, h, points: rectanglePoints({x: 0, y: 0}, {x: w, y: h}), contourDefined: true});
  plan.showPlan = true;
  return true;
}

import { limits as studioLimits } from './studio/model.js';
import { calculateHouseEstimate } from './house-estimate.js';

let variantsKey;
let quotes;
self.onmessage = ({ data: { id, values, extended, elements, variants=[], studio } }) => {
  try {
    const limits = studio ? studioLimits : undefined;
    const result = calculateHouseEstimate(values, extended, elements, limits);
    const key = JSON.stringify([values,extended,variants]);
    if (key !== variantsKey) {
      quotes = Object.fromEntries(variants.map(({id:variant,elements:plan}) => {
        try {
          const { kit,assembled,complete } = calculateHouseEstimate(values,extended,plan);
          return [variant,{kit,assembled,complete}];
        } catch {
          return [variant,{complete:false}];
        }
      }));
      variantsKey = key;
    }
    self.postMessage({ id, result,quotes });
  } catch {
    self.postMessage({ id, error: 'Не удалось рассчитать этот контур. Попробуйте изменить размеры или уточните стоимость у ЭФТ.' });
  }
};

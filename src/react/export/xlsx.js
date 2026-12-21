import { estimateWatermark } from '../data/estimate-watermark.js';
import { strToU8, zipSync } from 'fflate';
import { requestFileName, requestTotals } from '../state/request-model.js';
import { buildClientEstimate } from '../calculations/client-estimate.js';
import { adjustedEstimateCalculation } from '../calculations/price-adjustments.js';
import {windowGeometry,windowPrice} from '../state/window-products.js';

const escapeXml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&apos;');

const columnName = (index) => {
  let value = index + 1;
  let result = '';
  while (value) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result;
};

const cell = (value, row, column) => {
  const ref = `${columnName(column)}${row}`;
  return typeof value === 'number' && Number.isFinite(value)
    ? `<c r="${ref}"><v>${value}</v></c>`
    : `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
};

function worksheet(rows, widths = [], branded = false) {
  const picture = branded ? '<picture xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdMark"/>' : '';
  const body = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, columnIndex) => cell(value, rowIndex + 1, columnIndex)).join('')}</row>`).join('');
  const cols = widths.length ? `<cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${body}</sheetData>${picture}</worksheet>`;
}

export function createEstimateWorkbook(project, calculation) {
  const clientEstimate = buildClientEstimate(adjustedEstimateCalculation(project, calculation), project.settings?.print || {});
  const estimateRows = [
    ['ЭФТ — смета проекта'],
    ['Номер проекта', project.meta.projectNum], ['Заказчик', project.meta.customer], ['Адрес', project.meta.address], ['Дата', new Date().toLocaleDateString('ru-RU')],
    ['Габариты дома, м', `${project.plan.house.w} × ${project.plan.house.h}`],
    ['Пол всего дома, м²', calculation.metrics.floorArea], ['Площадь помещений, м²', calculation.metrics.roomArea],
    ['Горизонтальный СИП-потолок, м²', calculation.metrics.ceilingArea], ['Второй свет, м²', calculation.metrics.openCeilingArea],
    [], ['Раздел', 'Группа', 'Номенклатура', 'Вид', 'Ед.', 'Количество', 'Цена, ₽', 'Сумма, ₽', 'Источник цены']
  ];
  (project.settings.print?.maximumCompact ? [{title:'Сводная смета',lines:clientEstimate.compactLines}] : clientEstimate.sections).forEach((section) => section.lines.forEach((line) => estimateRows.push([
    section.title, line.estimateGroup || '', line.name, line.kind === 'labor' ? 'Работа' : 'Материал', line.unit, line.qty, line.price, line.qty * line.price, line.source || ''
  ])));
  estimateRows.push([], ['ИТОГО МАТЕРИАЛЫ', clientEstimate.totals.materials], ['ИТОГО РАБОТЫ', clientEstimate.totals.labor], ['ИТОГО ПО СМЕТЕ', clientEstimate.totals.total]);
  const windowRows=[['ЭФТ — ведомость окон · схемы для согласования'],['Марка','ID проёма','Форма','Ширина, мм','Высота, мм','Площадь, м²','Количество','Цена за изделие, ₽','Сумма, ₽','Статус','Источник цены','Профиль','Стеклопакет']];
  for(const product of project.windowProducts||[]){
    const result=windowPrice(product,project.windowTariffs,project.priceMat),geo=windowGeometry(product),qty=Number(product.quantity)||0;
    windowRows.push([product.mark||'',product.openingId||'',product.shape||'',Number(product.widthMm||product.baseWidthMm)||0,Number(product.heightMm||Math.max(product.leftHeightMm||0,product.rightHeightMm||0))||0,geo.areaM2,qty,result.unitRub??'',result.unitRub==null?'':result.unitRub*qty,result.label,result.source||'',`${product.profile?.brand||''} ${product.profile?.system||''} ${product.profile?.installationDepthMm||''} мм`,product.glazing?.formula||'']);
  }
  const catalogRows = (items) => [['Код', 'Категория', 'Наименование', 'Ед.', 'Цена, ₽'], ...items.map((item) => [item.id, item.cat, item.name, item.unit, item.price])];
  const files = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Смета" sheetId="1" r:id="rId1"/><sheet name="Материалы" sheetId="2" r:id="rId2"/><sheet name="Работы" sheetId="3" r:id="rId3"/><sheet name="Окна" sheetId="4" r:id="rId4"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/></Relationships>'),
    'xl/media/eft.png': Uint8Array.from(atob(estimateWatermark.split(',')[1]), c => c.charCodeAt(0)),
    'xl/worksheets/_rels/sheet1.xml.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdMark" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/eft.png"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(worksheet(estimateRows, [24, 20, 92, 14, 7, 9, 16, 18, 58], true)),
    'xl/worksheets/sheet2.xml': strToU8(worksheet(catalogRows(project.priceMat), [14, 30, 62, 14, 16])),
    'xl/worksheets/sheet3.xml': strToU8(worksheet(catalogRows(project.priceLab), [14, 30, 62, 14, 16])),
    'xl/worksheets/sheet4.xml': strToU8(worksheet(windowRows,[16,32,25,16,16,16,14,20,20,32,62,30,32]))
  };
  return new Blob([zipSync(files, { level: 6 })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function downloadEstimateWorkbook(project, calculation) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(createEstimateWorkbook(project, calculation));
  link.download = `Смета_ЭФТ_${project.meta.projectNum || 'без_номера'}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

export function createRequestWorkbook(project, request) {
  const totals = requestTotals(request);
  const title = request.documentType === 'internal' ? 'ЭФТ — внутренняя заявка' : 'ЭФТ — коммерческое предложение';
  const rows = [
    [title],
    ['Номер', request.number], ['Дата', request.date], ['Проект', project.meta.projectNum || ''],
    ['Заказчик / объект', request.customer || project.meta.customer || ''],
    ['Адрес', request.address || project.meta.address || ''],
    ['Получатель / ответственный', request.recipient || ''], ['Подготовил', request.manager || project.meta.author || 'ЭФТ'],
    [], ['№', 'Код', 'Категория', 'Номенклатура', 'Вид', 'Ед.', 'Количество', 'Цена, ₽', 'Сумма, ₽'],
    ...request.items.map((item, index) => [index + 1, item.catalogId || '', item.category || '', item.name, item.kind === 'labor' ? 'Работа' : 'Материал', item.unit, item.qty, item.price, item.qty * item.price]),
    [], ['Материалы', totals.materials], ['Работы', totals.labor], ['ИТОГО', totals.total],
  ];
  if (request.documentType === 'commercial') rows.push(['Срок действия, дней', request.validDays], ['Условия оплаты', request.paymentTerms], ['Условия поставки', request.deliveryTerms]);
  if (request.note) rows.push(['Примечание', request.note]);
  const files = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Заявка" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(worksheet(rows, [7, 16, 26, 58, 14, 10, 14, 16, 18])),
  };
  return new Blob([zipSync(files, { level: 6 })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function downloadRequestWorkbook(project, request) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(createRequestWorkbook(project, request));
  link.download = `${requestFileName(request)}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

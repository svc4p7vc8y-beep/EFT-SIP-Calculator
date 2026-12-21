import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { createDefaultProject } from '../src/react/state/project-model.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { createEstimateWorkbook } from '../src/react/export/xlsx.js';
import { estimateWatermark } from '../src/react/data/estimate-watermark.js';

test('workbook marks only the estimate and embeds the offline tile used by PDF', async () => {
  const p = createDefaultProject();
  const file = createEstimateWorkbook(p, calculateProject(p));
  const parts = unzipSync(new Uint8Array(await file.arrayBuffer()));
  assert.equal(Buffer.from(parts['xl/media/eft.png']).toString('base64'), estimateWatermark.split(',')[1]);
  assert.match(strFromU8(parts['xl/worksheets/sheet1.xml']), /r:id="rIdMark"/);
  assert.match(strFromU8(parts['xl/worksheets/_rels/sheet1.xml.rels']), /\.\.\/media\/eft.png/);
  for (const n of [2,3,4]) assert.doesNotMatch(strFromU8(parts[`xl/worksheets/sheet${n}.xml`]), /<picture/);
});

import test from 'node:test';
import { prepareEstimatePrintImages } from '../src/react/export/download-estimate-pdf.js';
import assert from 'node:assert/strict';
import { createDefaultProject, migrateProject } from '../src/react/state/project-model.js';
import { MAX_ESTIMATE_IMAGES, estimateImageFullPage, normalizeEstimateImages } from '../src/react/state/estimate-images.js';

test('project images survive save and reopen, old projects remain empty', () => {
  const project = createDefaultProject();
  const data = 'data:image/png;base64,aGVsbG8=';
  project.estimateImages = [{ id: 'image-1', data, caption: 'Эскиз фасада' }];
  assert.deepEqual(migrateProject(JSON.parse(JSON.stringify(project))).estimateImages, project.estimateImages);
  delete project.estimateImages;
  assert.deepEqual(migrateProject(project).estimateImages, []);
});

test('only bounded embedded raster images enter the project and print view', () => {
  const valid = { id: 'one', data: 'data:image/jpeg;base64,aGVsbG8=', caption: 'Картинка' };
  const images = normalizeEstimateImages([valid, { data: 'https://untrusted.example/image.jpg' }, { data: 'data:image/svg+xml;base64,aGVsbG8=' }, ...Array(MAX_ESTIMATE_IMAGES + 2).fill(valid)]);
  assert.equal(images.length, MAX_ESTIMATE_IMAGES - 2);
  assert.equal(new Set(images.map((item) => item.id)).size, images.length);
  assert.ok(images.every((item) => item.data.startsWith('data:image/jpeg;base64,')));
});

test('full-page 3D placement survives project reopen and can be switched off', () => {
  const project = createDefaultProject();
  project.estimateImages = [{ id: 'view', data: 'data:image/png;base64,aGVsbG8=', caption: '3D-вид дома', fullPage: true }];
  const [reopened] = migrateProject(JSON.parse(JSON.stringify(project))).estimateImages;
  assert.equal(estimateImageFullPage(reopened), true);
  assert.equal(estimateImageFullPage({ caption: '3D-вид дома' }), true);
  assert.equal(estimateImageFullPage({ ...reopened, fullPage: false }), false);
});

test('printing waits for every estimate image to decode and refuses blank pages', async () => {
  const events = [];
  const original = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = callback => { events.push('paint'); callback(); };
  const views = ['Дом', 'Терраса'].map(alt => ({
    alt, naturalWidth: 1300, naturalHeight: 900,
    decode: async () => { await Promise.resolve(); events.push(alt); },
  }));
  const sheet = {querySelectorAll: () => views};
  try {
    await prepareEstimatePrintImages(sheet);
    assert.deepEqual(events, ['Дом', 'Терраса', 'paint', 'paint']);
    views[1].naturalWidth = 0;
    await assert.rejects(prepareEstimatePrintImages(sheet), /Терраса/);
    views[0].decode = async () => { throw new Error('decode failed'); };
    await assert.rejects(prepareEstimatePrintImages(sheet), /Дом/);
    await prepareEstimatePrintImages({ querySelectorAll: () => [] });
  } finally {
    if (original) globalThis.requestAnimationFrame = original;
    else delete globalThis.requestAnimationFrame;
  }
});

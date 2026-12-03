import test from 'node:test';
import assert from 'node:assert/strict';
import {formatSavedAt,copyFileStamp} from '../src/react/utils/saved-at.js';
import {datedProjectFilename,normalizedProjectFilename} from '../src/react/export/project-file-name.js';
import {planTransferFile} from '../src/react/storage/plan-transfer.js';
import {createDefaultProject} from '../src/react/state/project-model.js';

test('copy dates contain date and seconds in Moscow time and never invent missing historical dates',()=>{
 const value='2026-12-03T21:59:07.000Z';
 assert.match(formatSavedAt(value),/04\.12\.2026.*00:59:07 МСК/);
 assert.equal(copyFileStamp(value),'2026-12-04_00-59-07');
 assert.equal(formatSavedAt(undefined),'Дата копии не указана');
 assert.equal(formatSavedAt('invalid'),'Дата копии не указана');
 assert.equal(datedProjectFilename({projectName:'Дом',projectNum:'0022'},value),'Дом_№0022_2026-12-04_00-59-07.eft.json');
 assert.equal(normalizedProjectFilename('Мой файл.eft.json'),'Мой_файл.eft.json');
 const file=planTransferFile(createDefaultProject());assert.match(file.name,/_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.eft-plan\.json$/);
});

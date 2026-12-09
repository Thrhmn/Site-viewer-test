import * as WebIFC from 'web-ifc';
import { XKTModel } from 'xeokit-convert/XKTModel/XKTModel.js';
import { parseIFCIntoXKTModel } from 'xeokit-convert/parsers/parseIFCIntoXKTModel.js';
import { writeXKTModelToArrayBuffer } from 'xeokit-convert/XKTModel/writeXKTModelToArrayBuffer.js';

const $ = s => document.querySelector(s);
let outUrl = null;
const WASM = 'https://cdn.jsdelivr.net/npm/web-ifc@0.0.70/';
const tick = () => new Promise(r => setTimeout(r, 30)); // let the page repaint between heavy steps
const log = m => { const l = $('#log'); l.hidden = false; l.textContent += m + '\n'; l.scrollTop = l.scrollHeight; };
const status = t => { $('#status').hidden = !t; $('#stext').textContent = t || ''; };

$('#fmt').onchange = () => { const g = $('#fmt').value === 'glb'; document.querySelectorAll('.glb-only').forEach(e => (e.hidden = !g)); document.querySelectorAll('.xkt-only').forEach(e => (e.hidden = g)); };
$('#browse').onclick = () => $('#file').click();
$('#file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; f && run(f); };
const drop = $('#drop');
['dragenter', 'dragover'].forEach(n => drop.addEventListener(n, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(n => drop.addEventListener(n, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => e.dataTransfer.files[0] && run(e.dataTransfer.files[0]));

async function run(file) {
  $('#err').hidden = true; $('#result').hidden = true; $('#log').textContent = '';
  if (outUrl) { URL.revokeObjectURL(outUrl); outUrl = null; }
  if (!/\.ifc$/i.test(file.name)) return fail('Please choose an .ifc file.');
  const mb = file.size / 1048576, fmt = $('#fmt').value, t0 = performance.now();
  try {
    status('Reading file…'); log(`Input: ${file.name} (${mb.toFixed(1)} MB) → ${fmt.toUpperCase()}`); await tick();
    const data = await file.arrayBuffer();
    const excludeTypes = $('#excl').value.split(',').map(s => s.trim()).filter(Boolean);
    let buf;
    status('Parsing IFC (can take several minutes; the page may freeze)…'); await tick();
    if (fmt === 'glb') {
      const { ifcToGlb } = await import('./glb.js');
      buf = await ifcToGlb({ WebIFC, data, excludeTypes, withProps: $('#props').checked, scale: +$('#scale').value, log, tick, status, wasm: WASM });
    } else {
      const xktModel = new XKTModel(), stats = {};
      await parseIFCIntoXKTModel({ WebIFC, data, xktModel, wasmPath: WASM, excludeTypes, stats, log });
      xktModel.createDefaultMetaObjects();
      status('Building XKT…'); log('Parsed OK. Building XKT…'); await tick();
      await xktModel.finalize();
      status('Writing file…'); await tick();
      buf = writeXKTModelToArrayBuffer(xktModel, null, stats, { zip: $('#zip').checked });
    }
    outUrl = URL.createObjectURL(new Blob([buf], { type: 'application/octet-stream' }));
    const a = $('#dl'); a.href = outUrl; a.download = file.name.replace(/\.ifc$/i, '') + '.' + fmt; a.textContent = 'Download ' + fmt.toUpperCase();
    $('#rtext').textContent = `${(buf.byteLength / 1048576).toFixed(1)} MB (from ${mb.toFixed(1)} MB) in ${((performance.now() - t0) / 1000).toFixed(0)} s`;
    $('#result').hidden = false; log('Done.');
  } catch (e) {
    console.error(e); fail(`Conversion failed: ${e && e.message ? e.message : e}. The file may be corrupted, unsupported, or too large for this browser's memory.`);
  } finally { status(''); }
}
function fail(m) { const e = $('#err'); e.hidden = false; e.textContent = m; }

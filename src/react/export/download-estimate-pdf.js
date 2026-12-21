// Capture proposal blocks separately so long tables break only between rows.
export function inlineEstimateSvgPaint(root) {
  for (const svg of root.querySelectorAll('svg')) {
    for (const node of [svg, ...svg.querySelectorAll('*')]) {
      const computed = getComputedStyle(node);
      for (const property of ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'opacity', 'paint-order', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'vector-effect']) {
        const value = computed.getPropertyValue(property);
        if (value) node.style.setProperty(property, value);
      }
    }
  }
}

// A WebKit print snapshot can precede decoding, especially when the sheet
// was mounted offscreen by the plan. Fail explicitly instead of printing blanks.
export async function prepareEstimatePrintImages(sheet) {
  if (!sheet) throw new Error('Не найден лист сметы для печати.');
  const images = [...sheet.querySelectorAll('.estimate-images figure img')];
  if (!images.length) return;
  for (const image of images) {
    try {
      if (image.decode) await image.decode();
      else if (!image.complete) await new Promise((resolve, reject) => {
        image.addEventListener('load', resolve, {once:true});
        image.addEventListener('error', reject, {once:true});
      });
      if (!image.naturalWidth || !image.naturalHeight) throw new Error();
    } catch {
      throw new Error('Не удалось подготовить изображение «' + image.alt + '». Повторите печать или создайте вид заново.');
    }
  }
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

// Draw only the Cyrillic caption. The JPEG itself goes into the PDF unchanged,
// without nesting another image inside a foreignObject SVG in Safari.
function captionCanvas(text) {
  if (!text) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Недостаточно памяти для подписи изображения.');
  const font = 'bold 36px Arial, sans-serif';
  ctx.font = font;
  const lines = [''];
  for (const letter of text) {
    if (ctx.measureText(lines.at(-1) + letter).width > canvas.width - 48) lines.push('');
    lines[lines.length - 1] += letter;
  }
  canvas.height = lines.length * 48 + 12;
  ctx.font = font;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111';
  ctx.textAlign = 'center';
  lines.forEach((line,i) => ctx.fillText(line, canvas.width/2, 42 + i * 48));
  return canvas;
}

export async function downloadEstimatePdf(source, filename, { save = true } = {}) {
  if (!source) throw new Error('Не найден лист сметы для PDF.');
  await prepareEstimatePrintImages(source);
  const [{ jsPDF }, { toCanvas }] = await Promise.all([import('jspdf'), import('html-to-image')]);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const margin = 10, pageWidth = 210, pageHeight = 297, contentWidth = pageWidth - margin * 2, bottom = pageHeight - margin;
  const captureWidth = 800, mmPerPixel = contentWidth / captureWidth;
  let y = margin;
  let imagePage = false;
  const holder = document.createElement('div');
  holder.className = `estimate-screen estimate-pdf-export ${source.closest('.estimate-screen')?.classList.contains('maximum-compact') ? 'maximum-compact' : ''} ${source.closest('.estimate-screen')?.classList.contains('super-compact') ? 'super-compact' : ''}`;
  holder.style.cssText = `position:fixed;left:-10000px;top:0;width:${captureWidth}px;background:#fff;z-index:-1;`;
  const sheet = document.createElement('section'); sheet.className = 'print-sheet'; holder.append(sheet); document.body.append(holder);
  const newPage = () => { pdf.addPage(); y = margin; };
  const resumePortrait = () => {
    if (!imagePage) return;
    pdf.addPage('a4','portrait');
    y = margin;
    imagePage = false;
  };
  const render = async (node, prepare) => {
    sheet.replaceChildren(node);
    // ForeignObject snapshots need explicit SVG paint to keep floor plans white.
    inlineEstimateSvgPaint(sheet);
    prepare?.(sheet);
    return toCanvas(sheet, { pixelRatio: 1.5, backgroundColor: '#fff', cacheBust: true, skipFonts: true });
  };
  const addCanvas = canvas => {
    const height = canvas.height / canvas.width * contentWidth;
    pdf.addImage(canvas.toDataURL('image/jpeg', .88), 'JPEG', margin, y, contentWidth, height, undefined, 'FAST');
    // Reclaim each backing store before rendering the next section on iPad.
    canvas.width = canvas.height = 0;
    y += height + 2;
  };
  const addBlock = async node => {
    const canvas = await render(node);
    const height = canvas.height / canvas.width * contentWidth;
    if (height <= 0) return;
    if (height <= bottom - margin && y + height > bottom) newPage();
    if (height <= bottom - y) { addCanvas(canvas); return; }
    // Oversized diagrams or descriptions can still span pages; only tables
    // use the row-aware path below.
    let top = 0;
    const pixelsPerMm = canvas.width / contentWidth;
    while (top < canvas.height) {
      const availablePx = Math.floor((bottom - y) * pixelsPerMm);
      if (availablePx < 2) { newPage(); continue; }
      const sliceHeight = Math.min(canvas.height - top, availablePx);
      const slice = document.createElement('canvas'); slice.width = canvas.width; slice.height = sliceHeight;
      slice.getContext('2d').drawImage(canvas, 0, top, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
      pdf.addImage(slice.toDataURL('image/jpeg', .88), 'JPEG', margin, y, contentWidth, sliceHeight / pixelsPerMm, undefined, 'FAST');
      slice.width = slice.height = 0;
      top += sliceHeight; y += sliceHeight / pixelsPerMm;
      if (top < canvas.height) newPage();
    }
    canvas.width = canvas.height = 0;
    y += 2;
  };
  const addTableSection = async section => {
    const rows = [...section.querySelectorAll('tbody tr')];
    const totalValue = section.querySelector('tfoot tr td:last-child')?.textContent;
    if (!rows.length) { await addBlock(section.cloneNode(true)); return; }
    let offset = 0;
    while (offset < rows.length) {
      if (bottom - y < 42) newPage();
      const part = section.cloneNode(true);
      const body = part.querySelector('tbody');
      body.replaceChildren();
      part.querySelector('tfoot')?.remove();
      const total = document.createElement('div');
      total.className = 'pdf-section-total';
      total.innerHTML = `<span>Итого раздела</span><strong></strong>`;
      total.querySelector('strong').textContent = totalValue || '';
      if (totalValue) part.append(total);
      if (offset) {
        const heading = part.querySelector('h2');
        if (heading) heading.textContent += ' · продолжение';
      }
      sheet.replaceChildren(part);
      const availablePx = (bottom - y - 2) / mmPerPixel;
      let count = 0;
      while (offset + count < rows.length) {
        body.append(rows[offset + count].cloneNode(true));
        if (part.getBoundingClientRect().height <= availablePx) { count += 1; continue; }
        body.lastChild.remove();
        break;
      }
      if (!count) {
        if (y > margin) { newPage(); continue; }
        // A single unusually tall row remains readable on its own page.
        body.append(rows[offset].cloneNode(true));
        count = 1;
      }
      if (offset + count < rows.length) total.remove();
      const canvas = await render(part);
      const height = canvas.height / canvas.width * contentWidth;
      if (height > bottom - y && y > margin) { canvas.width = canvas.height = 0; newPage(); continue; }
      addCanvas(canvas);
      offset += count;
      if (offset < rows.length) newPage();
    }
  };
  const addFullPageImage = figure => {
    const image = figure.querySelector('img');
    if (!image) throw new Error('На листе 3D-вида нет изображения.');
    const caption = captionCanvas(figure.querySelector('figcaption .print-only')?.textContent);
    const captionHeight = caption ? contentWidth * caption.height / caption.width : 0;
    const availableHeight = pageHeight - margin * 2 - captionHeight;
    const scale = Math.min(contentWidth / image.naturalWidth, availableHeight / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    const top = margin + (availableHeight - height) / 2;
    pdf.addPage('a4', 'portrait');
    pdf.addImage(image.src, (pageWidth-width)/2, top, width, height);
    if (caption) {
      pdf.addImage(caption.toDataURL('image/jpeg', .94), 'JPEG', margin, top+height, contentWidth, captionHeight);
      caption.width = caption.height = 0;
    }
    imagePage = true;
  };
  try {
    if(source.querySelector(':scope > .print-title .print-title-project') && source.querySelector(':scope > .commercial-scope')){
      const {writeEstimateDocument}=await import('./estimate-document-pdf.js');
      await writeEstimateDocument(pdf,source,render);
    }else for (const child of source.children) {
      if (child.classList.contains('no-print') || child.classList.contains('estimate-source-ledger')) continue;
      if (child.classList.contains('estimate-images') && child.querySelector('.is-full-page')) {
        let regular = [];
        const flushRegular = async () => {
          if (!regular.length) return;
          resumePortrait();
          const group = child.cloneNode(false);
          const grid = document.createElement('div');
          grid.className = 'estimate-images-grid';
          grid.append(...regular);
          group.append(grid);
          regular = [];
          await addBlock(group);
        };
        for (const figure of child.querySelectorAll('.estimate-images-grid > figure')) {
          if (figure.classList.contains('is-full-page')) {
            await flushRegular();
            addFullPageImage(figure);
          } else regular.push(figure.cloneNode(true));
        }
        await flushRegular();
        continue;
      }
      resumePortrait();
      if(child.hasAttribute('data-pdf-new-page')&&y>margin)newPage();
      if (child.classList.contains('print-only')) {
        for (const section of child.children) {
          if (section.querySelector('tbody tr')) await addTableSection(section);
          else await addBlock(section.cloneNode(true));
        }
      } else if (child.hasAttribute('data-pdf-table-section')) {
        await addTableSection(child);
      } else await addBlock(child.cloneNode(true));
    }
    if (source.classList.contains('sip-order-quote')) {
      const {markEstimatePage} = await import('./estimate-watermark.js');
      for (let i=1;i<=pdf.getNumberOfPages();i++) {
        pdf.setPage(i);
        const start = i === 1 ? 32 : margin;
        const end = i === pdf.getNumberOfPages() ? y : bottom;
        if (end > start) markEstimatePage(pdf, [[start,end]]);
      }
    }
    const blob = pdf.output('blob');
    if (save) pdf.save(`${filename || 'Смета_ЭФТ'}.pdf`);
    return blob;
  } finally { holder.remove(); }
}

// Builds a US Letter PDF from a report sheet in the page, then saves it:
// in the Android app it opens the share sheet (Drive, Gmail, Files and so on),
// in a browser it downloads the file.
//
// The sheet is drawn to an image, so the PDF looks exactly like the screen.
// Page breaks fall between rows, never through a line of text.

const IN = 96; // CSS pixels per inch
const MARGIN = 0.4; // inches, same as the print layout

const BREAK_AT = '.r-task, .r-proj, .r-proj-h, .r-sec, .r-band, .r-update, .r-table tr, .r-head, .r-stats, .r-note, .r-done-list, .r-shop';

export function nativeShareAvailable() {
  const cap = window.Capacitor;
  return Boolean(cap?.isPluginAvailable?.('Share') && cap?.isPluginAvailable?.('Filesystem'));
}

export async function makeReportPdf(sheet, pageH, { onePage = false } = {}) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);

  // Measure in unscaled sheet pixels (the sheet may be shrunk to fit a phone).
  const box = sheet.getBoundingClientRect();
  const k = box.width / sheet.offsetWidth || 1;
  const total = sheet.offsetHeight;
  const breaks = [...sheet.querySelectorAll(BREAK_AT)]
    .map((n) => Math.round((n.getBoundingClientRect().bottom - box.top) / k))
    .filter((y) => y > 0 && y < total)
    .sort((a, b) => a - b);

  const S = 2; // render at twice the size so text stays sharp
  // Draw an unscaled copy of the sheet on its own, at the top of an otherwise
  // empty page, so nothing around it (or the phone's small window) cuts it off.
  const W = sheet.offsetWidth, H = total;
  const canvas = await html2canvas(sheet, {
    scale: S,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    x: 0, y: 0, scrollX: 0, scrollY: 0,
    width: W, height: H,
    windowWidth: W + 40, windowHeight: H + 40,
    onclone: (doc) => {
      const clone = doc.querySelector('[data-report-sheet]');
      if (!clone) return;
      doc.body.replaceChildren(clone);
      doc.documentElement.style.background = doc.body.style.background = '#ffffff';
      doc.body.style.margin = doc.body.style.padding = '0';
      Object.assign(clone.style, { transform: 'none', margin: '0', position: 'absolute', left: '0', top: '0', boxShadow: 'none' });
    },
  });

  const pdf = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait' });
  const widthIn = sheet.offsetWidth / IN;
  if (onePage) {
    // The morning report is one page: if it is still too tall at the smallest
    // text size, shrink the whole sheet onto the page.
    const k1 = Math.min(1, pageH / total);
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG',
      MARGIN + (widthIn * (1 - k1)) / 2, MARGIN, widthIn * k1, (total * k1) / IN);
    return pdf;
  }
  let y = 0;
  let first = true;
  while (y < total - 1) {
    let cut = Math.min(total, y + pageH);
    if (cut < total) {
      const fits = breaks.filter((b) => b > y + pageH * 0.5 && b <= y + pageH);
      if (fits.length) cut = fits[fits.length - 1];
    }
    const h = cut - y;
    const part = document.createElement('canvas');
    part.width = canvas.width;
    part.height = Math.round(h * S);
    const ctx = part.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, part.width, part.height);
    ctx.drawImage(canvas, 0, Math.round(y * S), canvas.width, part.height, 0, 0, part.width, part.height);
    if (!first) pdf.addPage('letter', 'portrait');
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN, MARGIN, widthIn, h / IN);
    first = false;
    y = cut;
  }
  return pdf;
}

export async function savePdf(pdf, fileName) {
  if (nativeShareAvailable()) {
    const cap = window.Capacitor;
    const data = pdf.output('datauristring').split(',')[1];
    const { uri } = await cap.nativePromise('Filesystem', 'writeFile', { path: fileName, data, directory: 'CACHE' });
    try {
      await cap.nativePromise('Share', 'share', { title: fileName, files: [uri], dialogTitle: 'Save or send the report' });
    } catch (e) {
      // Closing the share sheet without picking anything is not an error.
      if (!/cancel/i.test(e?.message || '')) throw e;
    }
    return;
  }
  pdf.save(fileName);
}

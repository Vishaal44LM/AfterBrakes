import type { jsPDF } from 'jspdf';

/**
 * Capture an invoice DOM element and export it as a high-resolution, perfectly aligned PDF.
 */
export async function generateInvoicePdfBlob(element: HTMLElement): Promise<{ pdf: jsPDF; blob: Blob; url: string }> {
  const [{ jsPDF: Pdf }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  // Capture high-dpi canvas with solid dark background
  const canvas = await html2canvas(element, {
    scale: 2, // 2x retina clarity
    useCORS: true,
    allowTaint: true,
    backgroundColor: '#FFFFFF',
    logging: false,
    windowWidth: 1200,
    windowHeight: 1600,
    scrollX: 0,
    scrollY: 0,
    x: 0,
    y: 0,
  });

  const imgData = canvas.toDataURL('image/png', 1.0);

  // A4 paper dimensions in mm: 210 x 297
  const pdf = new Pdf({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();   // 210 mm
  const pageHeight = pdf.internal.pageSize.getHeight(); // 297 mm

  // Fill entire A4 canvas with clean crisp white background
  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, pageWidth, pageHeight, 'F');

  // Exact full A4 mapping with proportional aspect preservation
  const canvasAspect = canvas.height / canvas.width;
  const pageAspect = pageHeight / pageWidth; // 297 / 210 = 1.4142857

  let renderWidth = pageWidth;
  let renderHeight = pageHeight;
  let posX = 0;
  let posY = 0;

  if (Math.abs(canvasAspect - pageAspect) < 0.05) {
    // Exact A4 aspect match: full bleed, seamless edge-to-edge
    renderWidth = pageWidth;
    renderHeight = pageHeight;
    posX = 0;
    posY = 0;
  } else if (canvasAspect > pageAspect) {
    // Taller: scale to fit page height without cutting off any content
    renderHeight = pageHeight;
    renderWidth = pageHeight / canvasAspect;
    posX = (pageWidth - renderWidth) / 2;
    posY = 0;
  } else {
    // Wider: scale to fit page width
    renderWidth = pageWidth;
    renderHeight = pageWidth * canvasAspect;
    posX = 0;
    posY = (pageHeight - renderHeight) / 2;
  }

  pdf.addImage(imgData, 'PNG', posX, posY, renderWidth, renderHeight, undefined, 'FAST');

  const blob = pdf.output('blob');
  const url = URL.createObjectURL(blob);

  return { pdf, blob, url };
}

/**
 * Directly downloads the invoice as a PDF file
 */
export async function downloadInvoicePdf(element: HTMLElement, fileName: string): Promise<void> {
  const { pdf } = await generateInvoicePdfBlob(element);
  const cleanName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  pdf.save(cleanName);
}

/**
 * Returns the raw base64 string for email attachment
 */
export async function generateInvoicePdfBase64(element: HTMLElement): Promise<string> {
  const { pdf } = await generateInvoicePdfBlob(element);
  const dataUri = pdf.output('datauristring');
  return dataUri.split(',')[1] || '';
}

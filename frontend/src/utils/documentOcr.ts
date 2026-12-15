export type DocumentVerificationType =
  | 'DRIVING_LICENCE'
  | 'DRIVING_LICENCE_BACK'
  | 'AADHAAR'
  | 'COLLEGE_ID_FRONT'
  | 'COLLEGE_ID_BACK';

const IMAGE_DECODE_TIMEOUT_MS = 5000;
const OCR_TIMEOUT_MS = 12000;

function withTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(onTimeout());
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(onTimeout());
        }
      }
    );
  });
}

// Serialize OCR recognition so multiple uploads (e.g. DL front + DL back) never spawn
// competing multi-MB Tesseract WASM workers that stall mobile/in-app browsers.
let ocrQueue: Promise<void> = Promise.resolve();
let activeWorker: { recognize: (img: string | File) => Promise<{ data?: { text?: string } }>; terminate: () => Promise<unknown> } | null = null;

async function resetActiveWorker(): Promise<void> {
  const w = activeWorker;
  activeWorker = null;
  if (w) {
    try {
      await w.terminate();
    } catch {}
  }
}

export async function recognizeDocumentText(
  image: string | File,
  timeoutMs: number = OCR_TIMEOUT_MS
): Promise<{ text: string; engineFailed: boolean }> {
  let releaseQueue!: () => void;
  const previous = ocrQueue;
  ocrQueue = new Promise<void>((resolve) => {
    releaseQueue = resolve;
  });

  await previous;

  try {
    return await new Promise<{ text: string; engineFailed: boolean }>((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          void resetActiveWorker();
          resolve({ text: '', engineFailed: true });
        }
      }, timeoutMs);

      (async () => {
        try {
          if (!activeWorker) {
            const { createWorker } = await import('tesseract.js');
            const created = await createWorker('eng');
            if (settled) {
              try { await created.terminate(); } catch {}
              return;
            }
            activeWorker = created as unknown as typeof activeWorker;
          }
          const res = await activeWorker!.recognize(image);
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ text: res?.data?.text || '', engineFailed: false });
          }
        } catch (err) {
          console.warn('Document recognition warning:', err);
          await resetActiveWorker();
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ text: '', engineFailed: true });
          }
        }
      })();
    });
  } finally {
    releaseQueue();
  }
}

/**
 * Checks that an uploaded document image is an original color photograph/image
 * rather than a black-and-white photocopy (xerox), monochrome scan, or tiny thumbnail.
 */
async function isOriginalColorDocumentImage(file: File): Promise<boolean> {
  const lowerName = file.name.toLowerCase();
  if (/(xerox|photocopy|bw_?scan|greyscale|grayscale)/.test(lowerName)) {
    return false;
  }

  return withTimeout(
    new Promise<boolean>((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(url);
        if (Math.min(img.width, img.height) < 180) {
          resolve(false);
          return;
        }

        const sampleSize = 140;
        const canvas = document.createElement('canvas');
        canvas.width = sampleSize;
        canvas.height = sampleSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(true);
          return;
        }

        ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
        const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

        // Inspect center 70% region so colored desk borders don't mask a B&W xerox sheet
        const xStart = Math.floor(sampleSize * 0.15);
        const xEnd = Math.ceil(sampleSize * 0.85);
        const yStart = Math.floor(sampleSize * 0.15);
        const yEnd = Math.ceil(sampleSize * 0.85);

        let totalSamples = 0;
        let chromaSum = 0;
        let coloredCount = 0;

        for (let y = yStart; y < yEnd; y++) {
          for (let x = xStart; x < xEnd; x++) {
            const idx = (y * sampleSize + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const chroma = max - min;

            totalSamples++;
            chromaSum += chroma;
            if (chroma > 16) coloredCount++;
          }
        }

        const meanChroma = chromaSum / Math.max(1, totalSamples);
        const coloredRatio = coloredCount / Math.max(1, totalSamples);

        // Monochrome/B&W xerox scans consistently show negligible center chroma
        resolve(!(meanChroma < 5.5 && coloredRatio < 0.03));
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(true);
      };

      img.src = url;
    }),
    IMAGE_DECODE_TIMEOUT_MS,
    () => true
  );
}

/**
 * Prepares an image for rapid verification by downscaling to max 1600px.
 */
async function prepareImageForOCR(file: File): Promise<string | File> {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return file;
  }

  return withTimeout(
    new Promise<string | File>((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxDim = 1400;
        let { width, height } = img;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } else {
          resolve(file);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };

      img.src = url;
    }),
    IMAGE_DECODE_TIMEOUT_MS,
    () => file
  );
}

async function extractTextFromPDF(file: File): Promise<string> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const decoder = new TextDecoder('utf-8', { fatal: false });
    return decoder.decode(arrayBuffer);
  } catch {
    return '';
  }
}

/**
 * Validates whether the uploaded file is an original photo/document matching the expected type.
 */
export async function verifyDocumentWithOCR(
  file: File,
  expectedType: DocumentVerificationType,
  extraKeywords: string[] = []
): Promise<boolean> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  // For image uploads, enforce original color document check (reject B&W xerox/photocopies)
  if (!isPdf) {
    const originalOk = await isOriginalColorDocumentImage(file);
    if (!originalOk) {
      return false;
    }
  }

  let text = '';
  let ocrEngineFailed = false;
  if (isPdf) {
    const pdfText = await extractTextFromPDF(file);
    text += ' ' + pdfText;
  } else {
    const prepared = await prepareImageForOCR(file);
    const result = await recognizeDocumentText(prepared, OCR_TIMEOUT_MS);
    text += ' ' + result.text;
    ocrEngineFailed = result.engineFailed;
  }

  const upper = text.toUpperCase();
  const compactText = upper.replace(/[^A-Z0-9]/g, '');
  const fileNameUpper = file.name.toUpperCase();

  const dlKeywords = [
    'DRIVING',
    'LICENCE',
    'LICENSE',
    'MOTOR VEHICLE',
    'UNION OF INDIA',
    'TRANSPORT DEPARTMENT',
    'FORM 7',
    'FORM-7',
    'AUTHORISATION TO DRIVE',
    'PARIVAHAN',
    'SARATHI',
    'RTO',
    'COMMISSIONERATE',
  ];

  const hasDlKeywords =
    dlKeywords.some(kw => upper.includes(kw) || fileNameUpper.includes(kw)) ||
    /\bDL[-\s]?[0-9]{2}/.test(upper) ||
    /\b[A-Z]{2}[-\s]?[0-9]{2}[-\s]?[0-9]{4}/.test(upper) ||
    /\b[A-Z]{2}[0-9]{13,15}\b/.test(upper);

  const hasDlBackKeywords =
    hasDlKeywords ||
    [
      'MCWG',
      'MCWOG',
      'LMV',
      'HMV',
      'TRANS',
      'COV',
      'CLASS OF VEHICLE',
      'VALIDITY',
      'VALID TILL',
      'DATE OF ISSUE',
      'ISSUING AUTHORITY',
      'LICENSING AUTHORITY',
      'AUTHORIZATION TO DRIVE',
      'BLOOD GROUP',
      'BADGE',
      'ENDORSEMENT',
      'NON TRANSPORT',
      'EMERGENCY',
      'ADDRESS',
      'DOB',
      'D.O.B',
      'PIN',
      'GOVT',
      'INDIA',
      'TRANSPORT',
      'S/O',
      'W/O',
      'D/O',
      '2W',
      '3W',
      'NT',
      'TR',
    ].some(kw => upper.includes(kw) || fileNameUpper.includes(kw)) ||
    /\b(MCW|MCWG|MCWOG|LMV|COV|TRV)\b/.test(upper) ||
    /\b\d{2}[-/.]\d{2}[-/.]\d{4}\b/.test(upper);

  const aadhaarKeywords = [
    'AADHAAR',
    'AADHAR',
    'ADHAAR',
    'UIDAI',
    'UNIQUE IDENTIFICATION',
    'GOVERNMENT OF INDIA',
    'BHARAT SARKAR',
    'MERA AADHAAR',
    'MERI PEHCHAN',
    'ENROLMENT',
    'ENROLLMENT',
  ];

  const hasAadhaarKeywords =
    aadhaarKeywords.some(kw => upper.includes(kw) || fileNameUpper.includes(kw)) ||
    /\b[2-9][0-9]{3}\s?[0-9]{4}\s?[0-9]{4}\b/.test(upper);

  if (expectedType === 'DRIVING_LICENCE') {
    if (hasAadhaarKeywords && !hasDlKeywords) return false;
    if (ocrEngineFailed && !hasAadhaarKeywords) return true;
    return hasDlKeywords;
  }

  if (expectedType === 'DRIVING_LICENCE_BACK') {
    if (hasAadhaarKeywords && !hasDlBackKeywords) return false;
    if (ocrEngineFailed && !hasAadhaarKeywords) return true;
    // Some smart-card DL backs contain mostly a 2D QR code + dense small address/date print
    return hasDlBackKeywords || (!isPdf && compactText.length >= 10);
  }

  if (expectedType === 'AADHAAR') {
    if (hasDlKeywords && !hasAadhaarKeywords) return false;
    if (ocrEngineFailed && !hasDlKeywords) return true;
    return hasAadhaarKeywords;
  }

  // College ID Front & Back must be an original image/photo (not a xerox/wrong ID)
  if (hasDlKeywords || hasAadhaarKeywords) {
    return false;
  }

  if (ocrEngineFailed) {
    return true;
  }

  const extraMatches = extraKeywords
    .map(k => k.trim().toUpperCase())
    .filter(k => k.length >= 3 && (upper.includes(k) || fileNameUpper.includes(k)));

  const collegeKeywords = [
    'COLLEGE',
    'UNIVERSITY',
    'INSTITUTE',
    'INSTITUT',
    'ACADEMY',
    'POLYTECHNIC',
    'STUDENT',
    'CAMPUS',
    'IDENTITY',
    'ID CARD',
    'REG',
    'ROLL',
    'USN',
    'DEPT',
    'DEPARTMENT',
    'ENGINEERING',
    'TECHNOLOGY',
    'TECH',
    'DEGREE',
    'COURSE',
    'BATCH',
    'VALID',
    'SESSION',
    'ACADEMIC',
    'PRINCIPAL',
    'DEAN',
    'REGISTRAR',
    'BLOOD',
    'HOSTEL',
    'LIBRARY',
    'EMERGENCY',
    'RETURN',
    'IF FOUND',
    'ADDRESS',
    'PHONE',
    'MOBILE',
  ];

  const hasCollegeKw =
    extraMatches.length > 0 ||
    collegeKeywords.some(kw => upper.includes(kw) || fileNameUpper.includes(kw)) ||
    /\b[A-Z]{2,5}[-\s]?\d{3,10}\b/.test(upper) ||
    /\b20\d{2}\s?[-/]\s?20\d{2}\b/.test(upper);

  if (expectedType === 'COLLEGE_ID_FRONT') {
    return hasCollegeKw || compactText.length >= 24;
  }

  // COLLEGE_ID_BACK
  return hasCollegeKw || compactText.length >= 12;
}

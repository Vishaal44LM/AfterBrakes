import express, { Router, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { authenticateDealerUser } from './dealer.routes';
import { ensureTerminatedEmailsLoaded, isAccountTerminated } from './pooling.routes';
import { countRecentDocuments, readPrivateDocument, savePrivateDocument } from '../utils/privateDocuments';

const router = Router();
const ADMIN_EMAIL = 'afterbrakes@gmail.com';
const MAX_UPLOADS_PER_DAY = 40;

/** Trust the file's own bytes, not the type the browser claims. */
function detectType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (data.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

router.use(authenticateDealerUser, async (req: Request, res: Response, next) => {
  const { userId, userEmail } = req as Request & { userId?: string; userEmail?: string };
  if (!userId || !userEmail) return res.status(401).json({ message: 'Sign in required.' });
  await ensureTerminatedEmailsLoaded().catch(() => {});
  if (isAccountTerminated(userEmail)) {
    return res.status(403).json({ message: 'This account has been terminated by After Brakes Admin.' });
  }
  next();
});

// POST /api/documents: store one ID proof for the signed-in user
router.post(
  '/',
  express.raw({ type: ['image/*', 'application/pdf'], limit: '8mb' }),
  async (req: Request, res: Response) => {
    const { userId, userEmail } = req as Request & { userId: string; userEmail: string };
    const contentType = Buffer.isBuffer(req.body) ? detectType(req.body) : null;
    if (!contentType) return res.status(400).json({ message: 'Upload a JPG, PNG, WebP or PDF file.' });
    const ownerEmail = userEmail.trim().toLowerCase();
    try {
      if (await countRecentDocuments(ownerEmail) >= MAX_UPLOADS_PER_DAY) {
        return res.status(429).json({ message: 'Too many uploads today. Please try again tomorrow.' });
      }
      const id = randomUUID();
      await savePrivateDocument({ id, ownerId: userId, ownerEmail, contentType, data: req.body });
      return res.status(201).json({ id });
    } catch (error: any) {
      console.error('[Documents] Save failed:', error?.message || error);
      return res.status(503).json({ message: 'Could not save the document. Please try again.' });
    }
  }
);

// GET /api/documents/:id: readable by its owner and the After Brakes admin only
router.get('/:id', async (req: Request, res: Response) => {
  const { userEmail } = req as Request & { userEmail: string };
  const email = userEmail.trim().toLowerCase();
  try {
    const doc = await readPrivateDocument(String(req.params.id));
    if (!doc || (doc.ownerEmail !== email && email !== ADMIN_EMAIL)) {
      return res.status(404).json({ message: 'Document not found.' });
    }
    res.set({
      'Content-Type': doc.contentType,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.send(doc.data);
  } catch (error: any) {
    console.error('[Documents] Read failed:', error?.message || error);
    return res.status(503).json({ message: 'Could not open the document. Please try again.' });
  }
});

export default router;

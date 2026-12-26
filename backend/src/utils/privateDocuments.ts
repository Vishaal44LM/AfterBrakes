import { prisma } from './prisma';
import { usesMarketplaceDatabase } from './marketplaceRecords';

/** ID proofs live in their own table and are only ever served through /api/documents after an access check. */
export interface PrivateDocument {
  id: string;
  ownerId: string;
  ownerEmail: string;
  contentType: string;
  data: Buffer;
}

const localDocuments = new Map<string, PrivateDocument & { createdAt: number }>();
let ready: Promise<void> | undefined;

function ensureTable() {
  ready ??= (async () => {
    await prisma.$executeRaw`
      CREATE TABLE IF NOT EXISTS "PrivateDocument" (
        id TEXT PRIMARY KEY,
        "ownerId" TEXT NOT NULL,
        "ownerEmail" TEXT NOT NULL,
        "contentType" TEXT NOT NULL,
        data BYTEA NOT NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `;
    // Blocks direct reads through Supabase's public API. The backend owns the table and is unaffected.
    await prisma.$executeRaw`ALTER TABLE "PrivateDocument" ENABLE ROW LEVEL SECURITY`;
    await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS "PrivateDocument_ownerEmail_idx" ON "PrivateDocument" ("ownerEmail")`;
  })().catch(error => {
    ready = undefined;
    throw error;
  });
  return ready;
}

export async function countRecentDocuments(ownerEmail: string): Promise<number> {
  if (!usesMarketplaceDatabase) {
    const since = Date.now() - 86_400_000;
    return Array.from(localDocuments.values()).filter(doc => doc.ownerEmail === ownerEmail && doc.createdAt > since).length;
  }
  await ensureTable();
  const [row] = await prisma.$queryRaw<{ total: number }[]>`
    SELECT count(*)::int AS total FROM "PrivateDocument"
    WHERE "ownerEmail" = ${ownerEmail} AND "createdAt" > now() - interval '1 day'
  `;
  return row?.total ?? 0;
}

export async function savePrivateDocument(doc: PrivateDocument): Promise<void> {
  if (!usesMarketplaceDatabase) {
    localDocuments.set(doc.id, { ...doc, createdAt: Date.now() });
    return;
  }
  await ensureTable();
  await prisma.$executeRaw`
    INSERT INTO "PrivateDocument" (id, "ownerId", "ownerEmail", "contentType", data)
    VALUES (${doc.id}, ${doc.ownerId}, ${doc.ownerEmail}, ${doc.contentType}, decode(${doc.data.toString('base64')}, 'base64'))
  `;
}

export async function readPrivateDocument(id: string): Promise<PrivateDocument | undefined> {
  if (!usesMarketplaceDatabase) return localDocuments.get(id);
  await ensureTable();
  const [row] = await prisma.$queryRaw<(Omit<PrivateDocument, 'data'> & { data: string })[]>`
    SELECT id, "ownerId", "ownerEmail", "contentType", encode(data, 'base64') AS data
    FROM "PrivateDocument" WHERE id = ${id}
  `;
  return row ? { ...row, data: Buffer.from(row.data, 'base64') } : undefined;
}

export async function deletePrivateDocumentsFor(ownerEmail: string): Promise<void> {
  const email = ownerEmail.trim().toLowerCase();
  if (!email) return;
  if (!usesMarketplaceDatabase) {
    for (const [id, doc] of localDocuments) if (doc.ownerEmail === email) localDocuments.delete(id);
    return;
  }
  await ensureTable();
  await prisma.$executeRaw`DELETE FROM "PrivateDocument" WHERE "ownerEmail" = ${email}`;
}

// Circular-import-free registry for enforcing mutual exclusivity between
// Rental Dealers and Student Pooling hosts on the same account.

type PoolingProfileChecker = (userId?: string, userEmail?: string) => boolean | Promise<boolean>;

let poolingProfileChecker: PoolingProfileChecker | null = null;

export function registerPoolingProfileChecker(checker: PoolingProfileChecker): void {
  poolingProfileChecker = checker;
}

export async function hasVerifiedPoolingProfile(userId?: string, userEmail?: string): Promise<boolean> {
  if (!poolingProfileChecker) return false;
  return Boolean(await poolingProfileChecker(userId, userEmail));
}

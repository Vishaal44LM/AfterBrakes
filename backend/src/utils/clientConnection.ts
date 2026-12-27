import type { Request } from 'express';
import { isIP } from 'node:net';

/**
 * Identifies the internet connection behind a request. Cloudflare sits in front of Render and sets
 * CF-Connecting-IP itself, so visitors cannot fake it (unlike X-Forwarded-For).
 * Returns null when it is missing. Callers must then skip per-connection limits: req.ip would be
 * Render's own proxy, and limiting that would block everyone at once.
 */
export function clientConnection(req: Request): string | null {
  const ip = String(req.headers['cf-connecting-ip'] || '').trim().toLowerCase();
  const version = isIP(ip);
  if (version === 4) return ip;
  if (version !== 6) return null;
  if (ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4) return ip.slice(7);
  // One home or phone gets a whole /64 block of IPv6 addresses, so the block counts as one connection.
  const [head, tail] = ip.split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const groups = tail === undefined
    ? start
    : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end];
  return groups.slice(0, 4).map(group => group.replace(/^0+(?=.)/, '')).join(':');
}

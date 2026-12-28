import axios from 'axios';

/**
 * Sends a rating or a "never happened" note. Returns the stars the server holds.
 * A trip that was already rated counts as saved: the first reply may simply have been lost on a weak connection.
 */
export async function postRating(url: string, body: { rating?: number; skipped?: boolean; bookingId?: string }): Promise<number> {
  try {
    await axios.post(url, body, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` },
      timeout: 15_000,
    });
    return body.rating || 0;
  } catch (err) {
    const reply = axios.isAxiosError(err) ? err.response : undefined;
    if (reply?.status === 409 && reply.data?.code === 'ALREADY_RATED') return Number(reply.data.rating) || body.rating || 0;
    if (!reply) throw new Error('No connection. Check your internet and try again.', { cause: err });
    if (reply.status === 401) throw new Error('Please sign in again to rate this trip.', { cause: err });
    throw new Error(reply.status < 500 && reply.data?.message || 'Could not save this. Please try again.', { cause: err });
  }
}

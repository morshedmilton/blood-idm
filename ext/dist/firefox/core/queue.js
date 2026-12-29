// Pending download queue used when the engine cannot be reached yet: deduplicated by URL, bounded.
export const MAX_PENDING = 50;

export function enqueuePending(pending, record) {
  const list = Array.isArray(pending) ? pending.slice() : [];
  if (!record || typeof record !== 'object' || typeof record.url !== 'string' || !record.url) {
    return { pending: list, added: false };
  }
  if (list.some((r) => r && r.url === record.url)) return { pending: list, added: false };
  list.push(record);
  while (list.length > MAX_PENDING) list.shift();
  return { pending: list, added: true };
}

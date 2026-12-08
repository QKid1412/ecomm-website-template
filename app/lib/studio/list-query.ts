/**
 * Query-string helpers for the studio's server-rendered lists (products, orders, inventory, messages). Anything
 * unexpected falls back to a default; nothing from the URL reaches SQL except through the typed
 * query each list builds.
 */

export type Search = Record<string, string | string[] | undefined>;

/** One string parameter, or '' (repeated or missing parameters are ignored). */
export const searchParam = (search: Search, key: string) =>
  typeof search[key] === 'string' ? (search[key] as string) : '';

/** A search box's text: trimmed, at most 100 characters, undefined when empty. */
export const searchText = (search: Search) =>
  searchParam(search, 'q').trim().slice(0, 100) || undefined;

/** A page number from 1 to 10 000. */
export const pageParam = (search: Search) =>
  Math.max(1, Math.min(10_000, Number.parseInt(searchParam(search, 'page'), 10) || 1));

/** asc/desc from the URL, else the sort's natural direction. */
export const directionParam = (search: Search, natural: 'asc' | 'desc') => {
  const dir = searchParam(search, 'dir');
  return dir === 'asc' || dir === 'desc' ? dir : natural;
};

/** `path` with the given parameters, leaving out empty values and page 1. */
export function listHref(path: string, params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && !(key === 'page' && value === 1)) {
      query.set(key, String(value));
    }
  }
  return `${path}${query.size ? `?${query}` : ''}`;
}

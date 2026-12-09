/**
 * Invite links are https://sceno.app/<eventId>[?p=<Pass code>] (universal / app links). Expo Router would treat
 * `/<eventId>` as an unknown route, so send any sceno.app link with one path segment to the join screen.
 * `/join/<id>` and `sceno://join/<id>` already match src/app/join/[code].tsx and pass through.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const m = /^https?:\/\/(?:www\.)?sceno\.app\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(path);
    // ?i=<code> is a per-guest invite for chosen parts, ?p=<Pass code> fills in the join screen; keep both.
    const inv = /[?&]i=([A-Za-z0-9_-]+)/.exec(path)?.[1];
    const pass = /[?&]p=([A-Za-z0-9]{8})(?:[&#]|$)/.exec(path)?.[1];
    const q = [inv && `i=${inv}`, pass && `p=${pass.toUpperCase()}`].filter(Boolean).join('&');
    if (m && m[1] !== 'join') return `/join/${m[1]}${q ? `?${q}` : ''}`;
    return path;
  } catch {
    return path;
  }
}

/** /join/_ is the Pass code entry with no Wedding preview (from Welcome → "I have a Gate pass"). */
export const NO_WEDDING = '_';

const safeDecode = (s: string) => { try { return decodeURIComponent(s); } catch { return ''; } };

export type GatePass = { joinCode?: string; passCode?: string };

const PASS = /^[A-Z0-9]{8}$/i;

/**
 * Reads a Gate pass from whatever a Guest scanned, uploaded or typed: the https link,
 * the sceno:// link, a WhatsApp message containing either, or a bare 8-character Pass code.
 * Returns {} when it holds nothing Sceno can use.
 */
export function parseGatePass(text: string): GatePass {
  const s = text.trim();
  const m = s.match(/(?:^|[\s/])(?:www\.)?sceno\.app\/join\/([a-z0-9-]{3,60})(\?[^\s]*)?/i)
    ?? s.match(/sceno:\/\/join\/([a-z0-9-]{3,60})(\?[^\s]*)?/i);
  if (m) {
    const out: GatePass = { joinCode: m[1].toLowerCase() };
    const p = m[2]?.match(/[?&]p=([^&#\s]+)/)?.[1];
    const pass = p ? safeDecode(p).toUpperCase() : '';
    if (PASS.test(pass)) out.passCode = pass;
    return out;
  }
  return PASS.test(s) ? { passCode: s.toUpperCase() } : {};
}

/**
 * Where a parsed Gate pass takes the Guest: the Pass code entry for its Wedding,
 * redeeming straight away (go=1) when it carries a Pass code. Null when it holds nothing.
 */
export function gatePassRoute({ joinCode, passCode }: GatePass) {
  if (!joinCode && !passCode) return null;
  const code = joinCode ?? NO_WEDDING;
  return passCode
    ? { pathname: '/join/[code]' as const, params: { code, p: passCode, go: '1' } }
    : { pathname: '/join/[code]' as const, params: { code } };
}

/**
 * The link page passes the Play referrer as `sceno_join=<joinCode>&p=<passCode>`.
 */
export function parseReferrer(ref: string | null | undefined): GatePass {
  if (!ref) return {};
  const q = new URLSearchParams(ref);
  const code = (q.get('sceno_join') ?? '').toLowerCase();
  if (!/^[a-z0-9-]{3,60}$/.test(code)) return {};
  const pass = (q.get('p') ?? '').toUpperCase();
  return /^[A-Z0-9]{8}$/.test(pass) ? { joinCode: code, passCode: pass } : { joinCode: code };
}

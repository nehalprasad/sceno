// Run with admin's vitest: cd admin && npx vitest run --root .. src/lib/gatePass.test.ts
// eslint-disable-next-line import/no-unresolved
import { describe, expect, it } from 'vitest';
import { parseGatePass } from './gatePass';

describe('parseGatePass', () => {
  it('reads the Wedding and Pass code from the table card link', () => {
    expect(parseGatePass('https://sceno.app/join/aarav-meera?p=K7QX2M9P')).toEqual({ joinCode: 'aarav-meera', passCode: 'K7QX2M9P' });
  });
});

describe('parseGatePass, other shapes', () => {
  it('reads the sceno:// link', () => {
    expect(parseGatePass('sceno://join/aarav-meera?p=k7qx2m9p')).toEqual({ joinCode: 'aarav-meera', passCode: 'K7QX2M9P' });
  });
  it('finds the link inside a WhatsApp message', () => {
    expect(parseGatePass('Join our wedding album! https://sceno.app/join/Aarav-Meera?p=K7QX2M9P see you there')).toEqual({ joinCode: 'aarav-meera', passCode: 'K7QX2M9P' });
  });
  it('reads a bare Pass code', () => {
    expect(parseGatePass('  k7qx2m9p ')).toEqual({ passCode: 'K7QX2M9P' });
  });
  it('gives only the Wedding when the link has no Pass code', () => {
    expect(parseGatePass('https://sceno.app/join/aarav-meera')).toEqual({ joinCode: 'aarav-meera' });
  });
  it('gives nothing for a QR that is not Sceno', () => {
    expect(parseGatePass('upi://pay?pa=shop@okaxis&am=100')).toEqual({});
    expect(parseGatePass('https://example.com/join/x?p=K7QX2M9P')).toEqual({});
  });
});

describe('parseGatePass, hostile input', () => {
  it('ignores look-alike hosts', () => {
    expect(parseGatePass('https://notsceno.app/join/x?p=K7QX2M9P')).toEqual({});
  });
  it('does not crash on a broken link', () => {
    expect(parseGatePass('https://sceno.app/join/aarav-meera?p=%E0%A4')).toEqual({ joinCode: 'aarav-meera' });
  });
});

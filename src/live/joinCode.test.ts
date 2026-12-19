import { describe, expect, it } from 'vitest'
import { extractJoinCode, inviteLink, joinCodeFromLocation, normalizeJoinCode } from './joinCode'

describe('join codes', () => {
  it('normalizes case, spaces and dashes like the server does', () => {
    expect(normalizeJoinCode(' k7qf-m2xa 9tpc ')).toBe('K7QFM2XA9TPC')
  })
  it('accepts a pasted invite link or a bare code', () => {
    expect(extractJoinCode('https://porchlight.example/?join=K7QF-M2XA-9TPC')).toBe('K7QF-M2XA-9TPC')
    expect(extractJoinCode('  K7QF-M2XA-9TPC ')).toBe('K7QF-M2XA-9TPC')
  })
  it('builds and reads invite links', () => {
    const link = inviteLink('K7QF-M2XA-9TPC', 'https://porchlight.example')
    expect(link).toBe('https://porchlight.example/?join=K7QF-M2XA-9TPC')
    expect(joinCodeFromLocation(new URL(link).search)).toBe('K7QF-M2XA-9TPC')
    expect(joinCodeFromLocation('?other=1')).toBeNull()
  })
})

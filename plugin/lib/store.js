import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const PAIRING_TTL_MS = 5 * 60 * 1000

export function hashToken(value) {
  return createHash('sha256').update(String(value)).digest('hex')
}

function sameDigest(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false
  const left = Buffer.from(a, 'hex')
  const right = Buffer.from(b, 'hex')
  return timingSafeEqual(left, right)
}

function newCode() {
  let out = ''
  for (let i = 0; i < 8; i += 1) out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]
  return out
}

export function defaultStateDir() {
  if (process.env.DSH_TESSERA_HOME) return process.env.DSH_TESSERA_HOME
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  return join(home, 'tessera')
}

/** Durable trust state. Device tokens are only retained as SHA-256 digests. */
export class BridgeStore {
  constructor(dir = defaultStateDir()) {
    this.dir = dir
    this.file = join(dir, 'bridge.json')
    this.state = { version: 1, devices: [], pairing: null, remoteConfig: null }
    this.load()
  }

  load() {
    try {
      if (!existsSync(this.file)) return
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'))
      if (parsed?.version !== 1 || !Array.isArray(parsed.devices)) return
      this.state = {
        version: 1,
        devices: parsed.devices.filter((d) => typeof d?.tokenHash === 'string' && typeof d?.id === 'string'),
        pairing: parsed.pairing && typeof parsed.pairing.code === 'string' ? parsed.pairing : null,
        remoteConfig: parsed.remoteConfig && typeof parsed.remoteConfig === 'object' && !Array.isArray(parsed.remoteConfig)
          ? parsed.remoteConfig
          : null,
      }
    } catch {
      // A damaged trust file must never silently grant access.
      this.state = { version: 1, devices: [], pairing: null, remoteConfig: null }
    }
  }

  save() {
    mkdirSync(this.dir, { recursive: true })
    const tmp = `${this.file}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, this.file)
  }

  ensurePairing() {
    const now = Date.now()
    const current = this.state.pairing
    // A code is single-use. Once paired, the next page load (or the next
    // device asking for a page) gets a fresh code instead of seeing a dead one.
    if (current && current.expiresAt > now && !current.pairedAt && current.code !== current.usedCode) return current
    this.state.pairing = {
      code: newCode(),
      createdAt: now,
      expiresAt: now + PAIRING_TTL_MS,
      retryAfter: current?.retryAfter || 0,
      failed: 0,
    }
    this.save()
    return this.state.pairing
  }

  pairingStatus(code) {
    const now = Date.now()
    const entry = this.state.pairing
    if (!entry) return { active: false, expiresAt: 0, paired: false, matches: false }
    if (entry.pairedAt) return { active: false, paired: true, expiresAt: entry.expiresAt, matches: false }
    if (entry.expiresAt <= now) return { active: false, paired: false, expiresAt: entry.expiresAt, matches: false }
    const submitted = Buffer.from(String(code || '').toUpperCase())
    const expected = Buffer.from(entry.code)
    const matches = submitted.length === expected.length && timingSafeEqual(submitted, expected)
    return { active: true, paired: false, expiresAt: entry.expiresAt, matches }
  }

  revokeExpiredPairing() {
    const entry = this.state.pairing
    if (entry && entry.expiresAt <= Date.now()) {
      this.state.pairing = null
      this.save()
    }
  }

  /** @returns {{ok: true, token: string, device: object} | {ok: false, error: string, retryAfter?: number}} */
  pair({ code, deviceName, platform, installationId }) {
    const entry = this.state.pairing
    const now = Date.now()
    if (!entry || entry.expiresAt <= now) return { ok: false, error: 'CODE_EXPIRED' }
    if (entry.pairedAt) return { ok: false, error: 'CODE_ALREADY_USED' }
    if ((entry.retryAfter || 0) > now) {
      return { ok: false, error: 'TOO_MANY_ATTEMPTS', retryAfter: Math.ceil((entry.retryAfter - now) / 1000) }
    }
    const submitted = Buffer.from(String(code || '').toUpperCase())
    const expected = Buffer.from(entry.code)
    const matches = submitted.length === expected.length && timingSafeEqual(submitted, expected)
    if (!matches) {
      entry.failed = (entry.failed || 0) + 1
      if (entry.failed >= 6) {
        entry.retryAfter = now + 30_000
        entry.failed = 0
      }
      this.save()
      return { ok: false, error: 'INVALID_CODE', retryAfter: entry.retryAfter > now ? 30 : undefined }
    }
    const token = randomBytes(32).toString('base64url')
    const device = {
      id: randomUUID(),
      name: String(deviceName || 'My phone').trim().slice(0, 48) || 'My phone',
      platform: String(platform || 'mobile').slice(0, 24),
      installationId: String(installationId || '').slice(0, 80),
      tokenHash: hashToken(token),
      createdAt: now,
      lastSeenAt: now,
    }
    // Keep a bounded list; a previously paired installation is rotated, not duplicated.
    this.state.devices = this.state.devices
      .filter((d) => !(device.installationId && d.installationId === device.installationId))
      .slice(-7)
      .concat(device)
    entry.pairedAt = now
    entry.deviceName = device.name
    this.save()
    return { ok: true, token, device: publicDevice(device) }
  }

  authenticate(token) {
    if (!token || typeof token !== 'string') return null
    if (!Array.isArray(this.state.devices)) return null
    const digest = hashToken(token)
    const device = this.state.devices.find((d) => d && sameDigest(d.tokenHash, digest))
    if (!device) return null
    const now = Date.now()
    if (now - (device.lastSeenAt || 0) > 60_000) {
      device.lastSeenAt = now
      try { this.save() } catch { /* presence is best effort */ }
    }
    return device
  }

  listDevices() {
    return this.state.devices.map(publicDevice)
  }

  revoke(id, currentDeviceId) {
    const before = this.state.devices.length
    this.state.devices = this.state.devices.filter((d) => d.id !== id)
    if (this.state.devices.length === before) return false
    this.save()
    return true
  }

  rotatePairing() {
    this.state.pairing = null
    this.save()
    return this.ensurePairing()
  }

  /** Desktop-only tunnel settings. The file is private (0600); the token is
   * never included in any status projection returned to clients. */
  remoteConfig() {
    return this.state.remoteConfig && typeof this.state.remoteConfig === 'object'
      ? { ...this.state.remoteConfig }
      : null
  }

  setRemoteConfig(config) {
    this.state.remoteConfig = config && typeof config === 'object'
      ? {
          mode: String(config.mode || 'off'),
          ...(config.publicUrl ? { publicUrl: String(config.publicUrl) } : {}),
          ...(config.token ? { token: String(config.token) } : {}),
          ...(config.protocol ? { protocol: String(config.protocol) } : {}),
        }
      : null
    this.save()
    return this.remoteConfig()
  }
}

function publicDevice(d) {
  return { id: d.id, name: d.name, platform: d.platform, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt }
}

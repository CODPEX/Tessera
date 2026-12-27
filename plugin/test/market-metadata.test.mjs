import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

test('dshmarket metadata is installable and points back to the Tessera repository', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.ok(pkg.keywords.includes('dsh-plugin'))
  assert.equal(pkg.license, 'GPL-3.0-only')
  assert.equal(pkg.repository.directory, 'plugin')
  assert.match(pkg.repository.url, /^git\+https:\/\/github\.com\/codpex\/Tessera\.git$/)
  assert.equal(pkg.exports['./client'], './lib/client.js')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.ok(existsSync(new URL('../LICENSE', import.meta.url)))
  const catalog = readFileSync(new URL('../dshmarket.yml', import.meta.url), 'utf8')
  assert.match(catalog, /^url: https:\/\/github\.com\/codpex\/Tessera$/m)
  assert.match(catalog, /^name: codpex\/Tessera$/m)
  assert.match(catalog, /^category: remote$/m)
  assert.match(catalog, /^\s+en:/m)
  assert.match(catalog, /^\s+zh:/m)
})

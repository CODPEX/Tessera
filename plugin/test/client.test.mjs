import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

test('desktop client registers native DSH settings and sidebar entries', () => {
  const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(packageJson.exports['./client'], './lib/client.js')
  assert.equal(packageJson.dsh.client.platform, 'web')
  assert.ok(packageJson.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-renderer'))

  let definition
  const sandbox = {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    fetch: async () => { throw new Error('not called while registering') },
    setInterval: () => 0,
    clearInterval: () => {},
  }
  const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  vm.runInNewContext(code, sandbox, { filename: 'client.js' })
  assert.equal(definition.id, 'dsh-tessera-bridge')

  const react = {
    createElement: () => null,
    Fragment: Symbol('Fragment'),
    useCallback: (value) => value,
    useEffect: () => {},
    useState: (value) => [value, () => {}],
  }
  const plugin = definition.factory((name) => {
    assert.equal(name, 'react')
    return react
  })
  assert.deepEqual(Array.from(plugin.inject), ['slots'])
  const registrations = []
  plugin.apply({
    slots: {
      inject(name, callback) {
        assert.ok(['settings.section', 'sidebar.footer.action'].includes(name))
        callback()
      },
      register(meta, component) {
        registrations.push({ meta, component })
        return () => {}
      },
    },
  })
  assert.deepEqual(registrations.map((item) => item.meta.id), ['tessera', 'tessera-web'])
  assert.deepEqual(registrations.map((item) => item.meta.name), ['settings.section', 'sidebar.footer.action'])
  assert.ok(registrations.every((item) => typeof item.component === 'function'))
  assert.ok(registrations.every((item) => item.meta.label() === 'Tessera 手机桥接'))
})

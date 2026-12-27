import { existsSync, readdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import path from 'node:path'

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = path.join(appDir, 'node_modules', '@tauri-apps', 'cli', 'tauri.js')
const isDirectory = (value) => Boolean(value) && existsSync(value)

function ndkCandidates() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const androidHomes = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(localAppData, 'Android', 'Sdk'),
    'E:\\Projects\\.cache\\android-sdk',
  ].filter(isDirectory)
  return [
    process.env.NDK_HOME,
    process.env.ANDROID_NDK_HOME,
    ...androidHomes.map((home) => path.join(home, 'ndk', '27.0.12077973')),
    ...androidHomes.flatMap((home) => {
      const root = path.join(home, 'ndk')
      if (!isDirectory(root)) return []
      return readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }))
        .map((entry) => path.join(root, entry.name))
    }),
  ]
}

const configuredNdk = process.env.NDK_HOME || process.env.ANDROID_NDK_HOME || ''
const ndk = ndkCandidates().find(isDirectory)
const env = { ...process.env }

if (ndk) {
  if (configuredNdk && path.resolve(configuredNdk).toLowerCase() !== path.resolve(ndk).toLowerCase()) {
    console.warn(`[Tessera] Ignoring invalid NDK_HOME: ${configuredNdk}`)
    console.warn(`[Tessera] Using installed Android NDK: ${ndk}`)
  }
  env.NDK_HOME = ndk
  env.ANDROID_NDK_HOME = ndk
} else if (configuredNdk && !isDirectory(configuredNdk)) {
  console.warn(`[Tessera] Clearing invalid NDK_HOME: ${configuredNdk}`)
  delete env.NDK_HOME
  delete env.ANDROID_NDK_HOME
}

const child = spawn(process.execPath, [cli, ...process.argv.slice(2)], {
  cwd: appDir,
  env,
  stdio: 'inherit',
})
child.on('error', (error) => {
  console.error(error.message)
  process.exit(1)
})
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  process.exit(code ?? 1)
})

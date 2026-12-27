#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { appendFile, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG_REPO = 'awesome-dsh-plugin/awesome-dsh-plugin'
const GITHUB_API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '')
const args = process.argv.slice(2)
const option = (name, fallback = '') => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}
const packageDir = resolve(ROOT, option('--package-dir', 'plugin'))
const validateOnly = args.includes('--validate-only')
const dryRun = args.includes('--dry-run')
const npmTool = (() => {
  const candidates = [
    process.env.npm_execpath,
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ].filter(Boolean)
  for (const cli of candidates) {
    if (existsSync(cli)) return { command: process.execPath, prefix: [cli] }
  }
  return { command: 'npm', prefix: [] }
})()

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, {
    cwd: options.cwd || packageDir,
    env: options.env || process.env,
    encoding: 'utf8',
    shell: false,
    stdio: options.inherit ? 'inherit' : 'pipe',
  })
  if (result.error) throw result.error
  if (result.status !== 0 && !options.allowFailure) {
    const detail = (result.stderr || result.stdout || '').trim().slice(0, 1200)
    throw new Error(`${command} ${commandArgs.join(' ')} failed (${result.status})${detail ? ': ' + detail : ''}`)
  }
  return result
}

function repositoryFromPackage(pkg) {
  const raw = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  if (!raw) throw new Error('plugin/package.json is missing repository.url')
  const parsed = new URL(String(raw).replace(/^git\+/, '').replace(/\.git$/, ''))
  if (parsed.hostname !== 'github.com') throw new Error('repository.url must point to github.com')
  const [owner, repo] = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/')
  if (!owner || !repo) throw new Error('repository.url must contain owner/repository')
  return {
    owner,
    repo,
    url: `https://github.com/${owner}/${repo}`,
    directory: pkg.repository?.directory || '',
  }
}

async function validateMetadata() {
  const pkg = JSON.parse(await readFile(join(packageDir, 'package.json'), 'utf8'))
  for (const field of ['name', 'version', 'description', 'license', 'main']) {
    if (!pkg[field]) throw new Error('plugin/package.json is missing ' + field)
  }
  if (!Array.isArray(pkg.keywords) || !pkg.keywords.includes('dsh-plugin')) {
    throw new Error('plugin/package.json keywords must include dsh-plugin')
  }
  if (!['GPL-3.0-only', 'GPL-3.0-or-later'].includes(pkg.license) || !existsSync(join(packageDir, 'LICENSE'))) {
    throw new Error('plugin must declare GPL-3.0-only and ship a LICENSE file')
  }
  if (pkg.dsh?.bundle?.patch !== './cordis.patch.yml' || pkg.dsh?.client?.platform !== 'web') {
    throw new Error('plugin/package.json must declare dsh.bundle.patch and dsh.client')
  }
  if (pkg.exports?.['./client'] !== './lib/client.js' || !existsSync(join(packageDir, 'lib/client.js'))) {
    throw new Error('plugin must export and ship ./client -> ./lib/client.js')
  }
  const repository = repositoryFromPackage(pkg)
  if (repository.directory !== 'plugin') {
    throw new Error('repository.directory must be "plugin" for npm provenance and catalog matching')
  }
  const catalog = (await readFile(join(packageDir, 'dshmarket.yml'), 'utf8')).trim() + '\n'
  const checks = [
    [catalog.includes('url: ' + repository.url), 'repository URL'],
    [catalog.includes('name: ' + repository.owner + '/' + repository.repo), 'catalog name'],
    [/^category: remote$/m.test(catalog), 'category: remote'],
    [/^description:\s*$/m.test(catalog) && /^\s+en:/m.test(catalog) && /^\s+zh:/m.test(catalog), 'bilingual description'],
    [catalog.includes('icon: https://raw.githubusercontent.com/' + repository.owner + '/' + repository.repo + '/main/plugin/icon.svg'), 'icon URL'],
  ]
  for (const [ok, label] of checks) {
    if (!ok) throw new Error('dshmarket template is missing expected ' + label)
  }
  return { pkg, repository, catalog }
}

function packDryRun() {
  const result = run(npmTool.command, [...npmTool.prefix, 'pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: packageDir })
  let parsed
  try { parsed = JSON.parse(result.stdout) } catch { throw new Error('npm pack --dry-run did not return valid JSON') }
  const files = Array.isArray(parsed?.[0]?.files) ? parsed[0].files.map((item) => item.path) : []
  for (const required of ['package.json', 'lib/index.js', 'lib/client.js', 'cordis.patch.yml', 'LICENSE', 'icon.svg']) {
    if (!files.includes(required)) throw new Error('npm package is missing required file: ' + required)
  }
  if (files.some((file) => /\.(log|tmp)$/i.test(file) || file.startsWith('.artifacts/'))) {
    throw new Error('npm package contains an unexpected build or log file')
  }
  return { files, size: Number(parsed?.[0]?.size) || 0 }
}

function npmVersionExists(name, version) {
  const result = run(npmTool.command, [...npmTool.prefix, 'view', name + '@' + version, 'version', '--json'], { allowFailure: true })
  if (result.status === 0) return true
  const detail = (result.stderr || result.stdout || '').trim()
  if (/\bE404\b|404 Not Found|is not in this registry/i.test(detail)) return false
  throw new Error('Unable to query npm for ' + name + '@' + version + ': ' + detail.slice(0, 1000))
}

function publishToNpm(pkg) {
  const label = pkg.name + '@' + pkg.version
  if (dryRun) {
    console.log('[npm] dry-run: would publish ' + label)
    return 'dry-run'
  }
  if (npmVersionExists(pkg.name, pkg.version)) {
    console.log('[npm] ' + label + ' already exists; skipping publish')
    return 'already-published'
  }
  if (!process.env.NODE_AUTH_TOKEN) throw new Error('NODE_AUTH_TOKEN is required for npm publish')
  const prerelease = /-(alpha|beta|rc|next)\./i.test(pkg.version)
  const publishArgs = ['publish', '--access', 'public', '--ignore-scripts', ...(prerelease ? ['--tag', 'next'] : [])]
  if (process.env.NPM_PROVENANCE !== 'false') publishArgs.push('--provenance')
  run(npmTool.command, [...npmTool.prefix, ...publishArgs], { cwd: packageDir, env: process.env, inherit: true })
  console.log('[npm] published ' + label)
  return 'published'
}

async function githubRequest(path, options = {}) {
  const token = options.token
  if (!token) throw new Error('A GitHub token is required for the dshmarket catalog operation')
  const response = await fetch(GITHUB_API + path, {
    method: options.method || 'GET',
    headers: {
      authorization: 'Bearer ' + token,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'tessera-release-workflow',
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const text = await response.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  if (options.allow404 && response.status === 404) return null
  if (!response.ok) {
    const message = typeof data === 'object' && data?.message ? data.message : String(data || text).slice(0, 400)
    const error = new Error('GitHub API ' + (options.method || 'GET') + ' ' + path + ' failed (' + response.status + '): ' + message)
    error.status = response.status
    throw error
  }
  return data
}

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/')
const decodeContent = (file) => Buffer.from(String(file?.content || '').replace(/\n/g, ''), 'base64').toString('utf8')

async function ensureTopic(repository, tokens) {
  const path = '/repos/' + repository.owner + '/' + repository.repo + '/topics'
  for (const token of tokens.filter(Boolean)) {
    try {
      const current = await githubRequest(path, { token })
      const topics = Array.isArray(current?.names) ? current.names : []
      if (topics.includes('dsh-plugin')) return
      const next = [...new Set([...topics, 'dsh-plugin', 'deepseek-harness'])].slice(0, 20)
      await githubRequest(path, { token, method: 'PUT', body: { names: next } })
      return
    } catch (error) {
      console.warn('[dshmarket] topic update skipped: ' + error.message)
    }
  }
}

async function waitForFork(fullName, token) {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const fork = await githubRequest('/repos/' + fullName, { token, allow404: true })
    if (fork) return fork
    await new Promise((done) => setTimeout(done, 2500))
  }
  throw new Error('Fork ' + fullName + ' was not ready in time')
}

async function publishCatalog(metadata) {
  const { pkg, repository, catalog } = metadata
  const catalogPath = 'data/plugins/' + repository.owner + '__' + repository.repo + '.yml'
  if (dryRun) {
    console.log('[dshmarket] dry-run: would submit or verify ' + catalogPath)
    return { state: 'dry-run', path: catalogPath }
  }
  const token = process.env.DSH_MARKET_TOKEN
  if (!token) throw new Error('DSH_MARKET_TOKEN is required to publish the dshmarket catalog entry')
  const upstream = await githubRequest('/repos/' + CATALOG_REPO, { token })
  const baseBranch = upstream.default_branch || 'main'
  const upstreamFile = await githubRequest(
    '/repos/' + CATALOG_REPO + '/contents/' + encodePath(catalogPath) + '?ref=' + encodeURIComponent(baseBranch),
    { token, allow404: true },
  )
  await ensureTopic(repository, [token, process.env.GITHUB_TOKEN])
  if (upstreamFile && decodeContent(upstreamFile).trim() === catalog.trim()) {
    console.log('[dshmarket] catalog entry already exists: ' + catalogPath)
    return { state: 'listed', path: catalogPath }
  }
  const user = await githubRequest('/user', { token })
  const login = user.login
  const forkRepo = 'awesome-dsh-plugin'
  const forkFullName = login + '/' + forkRepo
  const fork = await githubRequest('/repos/' + forkFullName, { token, allow404: true })
  if (!fork) {
    await githubRequest('/repos/' + CATALOG_REPO + '/forks', {
      token, method: 'POST', body: { default_branch_only: true },
    })
    await waitForFork(forkFullName, token)
  }
  const baseRef = await githubRequest(
    '/repos/' + CATALOG_REPO + '/git/ref/heads/' + encodeURIComponent(baseBranch),
    { token },
  )
  const branchName = 'tessera-plugin-' + pkg.version
  const existingRef = await githubRequest(
    '/repos/' + forkFullName + '/git/ref/heads/' + encodeURIComponent(branchName),
    { token, allow404: true },
  )
  if (existingRef) {
    await githubRequest('/repos/' + forkFullName + '/git/refs/heads/' + encodeURIComponent(branchName), {
      token, method: 'PATCH', body: { sha: baseRef.object.sha, force: true },
    })
  } else {
    await githubRequest('/repos/' + forkFullName + '/git/refs', {
      token, method: 'POST', body: { ref: 'refs/heads/' + branchName, sha: baseRef.object.sha },
    })
  }
  const forkFile = await githubRequest(
    '/repos/' + forkFullName + '/contents/' + encodePath(catalogPath) + '?ref=' + encodeURIComponent(branchName),
    { token, allow404: true },
  )
  await githubRequest('/repos/' + forkFullName + '/contents/' + encodePath(catalogPath), {
    token,
    method: 'PUT',
    body: {
      message: 'feat(catalog): add ' + repository.owner + '/' + repository.repo,
      content: Buffer.from(catalog, 'utf8').toString('base64'),
      branch: branchName,
      ...(forkFile?.sha ? { sha: forkFile.sha } : {}),
    },
  })
  const existingPulls = await githubRequest(
    '/repos/' + CATALOG_REPO + '/pulls?state=open&head=' + encodeURIComponent(login + ':' + branchName),
    { token },
  )
  if (Array.isArray(existingPulls) && existingPulls.length > 0) {
    console.log('[dshmarket] catalog PR already open: ' + existingPulls[0].html_url)
    return { state: 'pr-open', url: existingPulls[0].html_url, path: catalogPath }
  }
  const pull = await githubRequest('/repos/' + CATALOG_REPO + '/pulls', {
    token,
    method: 'POST',
    body: {
      title: 'feat(catalog): add ' + repository.owner + '/' + repository.repo,
      head: login + ':' + branchName,
      base: baseBranch,
      body: [
        'Adds **' + repository.owner + '/' + repository.repo + '** to the DSH plugin catalog.',
        '',
        '- Repository: ' + repository.url,
        '- Package: [' + pkg.name + '](https://www.npmjs.com/package/' + pkg.name + ') (' + pkg.version + ')',
        '- Category: remote',
        '',
        'The listing is maintained automatically by the repository release workflow; version updates are discovered from npm.',
      ].join('\n'),
    },
  })
  console.log('[dshmarket] opened catalog PR: ' + pull.html_url)
  return { state: 'pr-opened', url: pull.html_url, path: catalogPath }
}

async function summary(lines) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n', 'utf8')
  }
}

async function main() {
  const metadata = await validateMetadata()
  if (validateOnly) {
    const pack = packDryRun()
    console.log('[check] ' + metadata.pkg.name + '@' + metadata.pkg.version + ': metadata OK, ' +
      pack.files.length + ' files, tarball ' + pack.size + ' bytes')
    return
  }
  const npmState = publishToNpm(metadata.pkg)
  const catalogState = await publishCatalog(metadata)
  await summary([
    '## DSH Market 发布',
    '',
    '- npm: ' + metadata.pkg.name + '@' + metadata.pkg.version + ' — ' + npmState,
    '- Catalog: ' + catalogState.path + ' — ' + catalogState.state +
      (catalogState.url ? ': ' + catalogState.url : ''),
  ])
  console.log(JSON.stringify({ npm: npmState, catalog: catalogState }, null, 2))
}

main().catch((error) => {
  console.error('[dshmarket] publishing failed: ' + error.message)
  process.exit(1)
})

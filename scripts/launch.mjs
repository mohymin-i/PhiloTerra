#!/usr/bin/env node
/**
 * Launches PhiloTerra: checks Node, installs dependencies when needed, then
 * starts the app and opens it in your browser.
 *
 *   ./launch.sh            (macOS/Linux)      launch.cmd   (Windows)
 *   npm start              (anywhere)
 *
 * Options:
 *   --prod   build the optimised version and serve that (what you'd deploy)
 *   --lan    also serve on your local network, e.g. to try it on your phone;
 *            serves the production build, as the development server isn't safe to share
 *   --no-open  don't open a browser tab
 *   --help
 *
 * Plain JavaScript (no TypeScript) so it runs on every supported Node version.
 */
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = new Set(process.argv.slice(2))

const KEYS = `  r + Enter  restart the server
  u + Enter  show the address
  o + Enter  open the browser
  c + Enter  clear the screen
  q + Enter  quit (or Ctrl+C)
  h + Enter  show these again`

if (args.has('--help') || args.has('-h')) {
  console.log(`Usage: launch [--prod] [--lan] [--no-open]

  (default)  development server with live reload
  --prod     build the production version and serve it
  --lan      make it reachable from other devices on your network (serves the
             production version, as --prod does)
  --no-open  don't open a browser tab
  --help, -h show this message

While it runs, press a key in this terminal (the server's own shortcuts):
${KEYS}`)
  process.exit(0)
}

// 1. Node version (Vite needs ^20.19 or >=22.12).
const [major, minor] = process.versions.node.split('.').map(Number)
const nodeOk = (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22
if (!nodeOk) {
  console.error(
    `PhiloTerra needs Node.js 20.19+ or 22.12+, but this is ${process.versions.node}.\n` +
      'Get the current LTS version from https://nodejs.org and try again.',
  )
  process.exit(1)
}

const isWindows = process.platform === 'win32'

/** Runs a command in the project folder, streaming its output. */
function run(command, commandArgs) {
  return new Promise((resolve) => {
    const child = spawn(command, commandArgs, { cwd: root, stdio: 'inherit', shell: isWindows })
    child.on('exit', (code, signal) => resolve(signal ? 1 : (code ?? 1)))
    child.on('error', (err) => {
      console.error(`Couldn't run ${command}: ${err.message}`)
      resolve(1)
    })
  })
}

// 2. Dependencies: install when missing or when package-lock.json changed.
const lock = join(root, 'package-lock.json')
const installed = join(root, 'node_modules', '.package-lock.json')
const needsInstall =
  !existsSync(installed) ||
  (existsSync(lock) && statSync(lock).mtimeMs > statSync(installed).mtimeMs)
if (needsInstall) {
  console.log('Installing dependencies (first run or after an update)…')
  if ((await run('npm', ['install'])) !== 0) {
    console.error('npm install failed; see the messages above.')
    process.exit(1)
  }
}

// 3. Start.
const viteArgs = []
if (!args.has('--no-open')) viteArgs.push('--open')
if (args.has('--lan')) viteArgs.push('--host')

// The development server can read the project's files and start programs, so
// only the built app is ever offered to the network.
if (args.has('--prod') || args.has('--lan')) {
  console.log('Building the production version…')
  if ((await run('npm', ['run', 'build'])) !== 0) {
    console.error('The build failed; see the messages above.')
    process.exit(1)
  }
  console.log('Serving the production build. Shortcuts:\n' + KEYS)
  process.exit(await run('npx', ['vite', 'preview', ...viteArgs]))
} else {
  console.log('Starting PhiloTerra (development mode). Shortcuts:\n' + KEYS)
  process.exit(await run('npx', ['vite', ...viteArgs]))
}

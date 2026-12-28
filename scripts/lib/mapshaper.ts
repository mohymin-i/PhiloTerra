/**
 * Runs mapshaper (https://github.com/mbloch/mapshaper) from scripts/mapshaper/,
 * a package of its own so the app doesn't depend on it. Its lockfile pins
 * mapshaper and everything under it by hash; the first run installs exactly
 * that, without the packages' install scripts.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const HOME = join(import.meta.dirname, '..', 'mapshaper')
const LOCK = join(HOME, 'package-lock.json')
const INSTALLED = join(HOME, 'node_modules', 'mapshaper', 'package.json')
const BIN = join(HOME, 'node_modules', 'mapshaper', 'bin', 'mapshaper')

function run(command: string, args: string[], options: { cwd?: string; shell?: boolean } = {}) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, options)
    let stderr = ''
    child.stderr!.on('data', (chunk) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', (code, signal) =>
      code === 0
        ? resolve()
        : reject(new Error(`failed (${signal ?? `exit ${code}`}): ${stderr.slice(-2000)}`)),
    )
  })
}

const version = (file: string, read: (json: any) => string) =>
  read(JSON.parse(readFileSync(file, 'utf8')))

async function install(): Promise<void> {
  const wanted = version(LOCK, (j) => j.packages['node_modules/mapshaper'].version)
  if (existsSync(INSTALLED) && version(INSTALLED, (j) => j.version) === wanted) return
  console.log(`Installing mapshaper ${wanted}…`)
  await run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: HOME,
    // npm is a .cmd file on Windows, which needs a shell; the arguments are the ones above.
    shell: process.platform === 'win32',
  })
}

let installed: Promise<void> | null = null

export async function mapshaper(...args: string[]): Promise<void> {
  await (installed ??= install())
  try {
    await run(process.execPath, [BIN, ...args])
  } catch (error) {
    throw new Error(`mapshaper ${args.join(' ')} ${(error as Error).message}`, { cause: error })
  }
}

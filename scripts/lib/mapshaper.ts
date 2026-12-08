/**
 * Runs mapshaper (https://github.com/mbloch/mapshaper) through npx at a
 * pinned version, so the app doesn't depend on it.
 */
import { spawn } from 'node:child_process'

const MAPSHAPER = 'mapshaper@0.8.14'

export function mapshaper(...args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const run = spawn('npx', ['--yes', MAPSHAPER, ...args], {
      shell: process.platform === 'win32',
    })
    let stderr = ''
    run.stderr.on('data', (chunk) => (stderr += chunk))
    run.on('error', reject)
    run.on('close', (code, signal) =>
      code === 0
        ? resolve()
        : reject(
            new Error(
              `mapshaper ${args.join(' ')} failed (${signal ?? `exit ${code}`}): ${stderr.slice(-2000)}`,
            ),
          ),
    )
  })
}

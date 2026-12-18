import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'

// Build only the checked-in sources with the compiler provided by Windows.
export function buildWindowsHelper(): string {
  if (process.platform !== 'win32') return ''
  const root = process.env.SystemRoot ?? 'C:\\Windows'
  const compiler = ['Framework64', 'Framework']
    .map((arch) => join(root, 'Microsoft.NET', arch, 'v4.0.30319', 'csc.exe'))
    .find(existsSync)
  if (!compiler) {
    console.warn('Windows .NET Framework compiler missing. Native controls will be unavailable.')
    return ''
  }

  // Windows locks a running executable. Keep each build's helper immutable so
  // a development window can stay open while a production build is created.
  const folder = join('out', 'native')
  mkdirSync(folder, { recursive: true })
  const output = join(folder, `build-${process.pid}.exe`)
  execFileSync(compiler, [
    '/nologo', '/optimize+', '/target:exe', '/warnaserror+', '/out:' + output,
    '/reference:System.Management.dll', '/reference:System.Web.Extensions.dll',
    ...['Host', 'Metrics', 'Audio', 'Displays', 'Power'].map((name) => join('native', name + '.cs'))
  ], { stdio: 'inherit', windowsHide: true, timeout: 60000 })
  const digest = createHash('sha256').update(readFileSync(output)).digest('hex')
  mkdirSync(join(folder, digest), { recursive: true })
  renameSync(output, join(folder, digest, 'Orbit.Windows.exe'))
  return digest
}

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync } from 'node:fs'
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
  const metadata = ['Media', 'Foundation', 'Storage', 'System', 'ApplicationModel']
    .map(name => join(root, 'System32', 'WinMetadata', 'Windows.' + name + '.winmd'))
  const projection = ['System.Runtime', 'System.Runtime.InteropServices.WindowsRuntime'].map(name => {
    const dir = join(root, 'Microsoft.NET', 'assembly', 'GAC_MSIL', name)
    return existsSync(dir) ? readdirSync(dir).map(v => join(dir, v, name + '.dll')).find(existsSync) : undefined
  })
  const winrt = metadata.every(existsSync) && projection.every(Boolean)
    ? ['/define:WINRT', '/reference:System.Runtime.WindowsRuntime.dll',
      ...[...metadata, ...projection].map(file => '/reference:' + file)] : []
  const speechPath = join(root, 'Microsoft.NET', 'assembly', 'GAC_MSIL', 'System.Speech')
  const speech = existsSync(speechPath) && readdirSync(speechPath)
    .map(dir => join(speechPath,dir,'System.Speech.dll')).find(existsSync)
  execFileSync(compiler, [
    '/nologo', '/optimize+', '/target:exe', '/warnaserror+', '/out:' + output,
    '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll', '/reference:System.Management.dll', '/reference:System.Web.Extensions.dll',
    ...winrt,
    ...(speech ? ['/define:SPEECH', '/reference:' + speech] : []),
    ...['Host', 'Metrics', 'Monitoring', 'Audio', 'Displays', 'Power', 'Media', 'Mixer', 'Speech', 'Trust', 'Secret'].map((name) => join('native', name + '.cs'))
  ], { stdio: 'inherit', windowsHide: true, timeout: 60000 })
  const digest = createHash('sha256').update(readFileSync(output)).digest('hex')
  mkdirSync(join(folder, digest), { recursive: true })
  renameSync(output, join(folder, digest, 'Orbit.Windows.exe'))
  return digest
}

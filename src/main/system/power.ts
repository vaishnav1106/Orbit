import { execFile } from 'node:child_process'
import { join } from 'node:path'
import type { PowerAction, PowerResult } from '../../shared/system'
import type { NativeHost } from './windows'

export const powerLabels = {
  lock: 'Lock', sleep: 'Sleep', restart: 'Restart', shutdown: 'Shut down'
} satisfies Record<PowerAction, string>

export function isPowerAction(action: unknown): action is PowerAction {
  return typeof action === 'string' && Object.hasOwn(powerLabels, action)
}

export function confirmation(action: PowerAction) {
  return {
    type: 'warning' as const,
    title: 'ORBIT Control Center',
    message: `${powerLabels[action]} this computer?`,
    detail: action === 'lock' ? 'You will need to sign in again.' :
      action === 'sleep' ? 'Your computer will enter sleep mode.' :
      'Save your work first. Windows may ask you to close open applications.',
    buttons: ['Cancel', powerLabels[action]], cancelId: 0, defaultId: 0, noLink: true
  }
}

export class PowerService {
  private busy = false
  constructor(
    private readonly confirm: (options: ReturnType<typeof confirmation>) => Promise<number>,
    private readonly execute: (action: PowerAction) => Promise<boolean>
  ) {}

  async request(action: unknown): Promise<PowerResult> {
    if (this.busy || !isPowerAction(action)) return 'failed'
    this.busy = true
    try {
      if (await this.confirm(confirmation(action)) !== 1) return 'cancelled'
      return await this.execute(action) ? 'sent' : 'failed'
    } catch {
      return 'failed'
    } finally {
      this.busy = false
    }
  }
}

export async function performPower(action: PowerAction, host: NativeHost): Promise<boolean> {
  if (process.platform !== 'win32' || process.env.CI || process.env.NODE_ENV === 'test') return false
  if (action === 'lock' || action === 'sleep') return await host.request(action) === true
  if (action !== 'restart' && action !== 'shutdown') return false
  const executable = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'shutdown.exe')
  // Positive shutdown timeouts imply forcing applications closed on Windows.
  return new Promise((resolve) => {
    execFile(executable, [action === 'restart' ? '/r' : '/s', '/t', '0'],
      { shell: false, windowsHide: true, timeout: 10000 }, (error) => resolve(!error))
  })
}

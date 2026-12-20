param([Parameter(Mandatory=$true)][int]$ProcessId)
$ErrorActionPreference='Stop'
$target = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId AND Name='ORBIT.exe'"
if (!$target -or $target.CommandLine -notmatch '\.cache[\\/]smoke[\\/]packed-' -or $target.CommandLine -match '--type=') {
  throw 'Expected an isolated packaged smoke test'
}
# Process.MainWindowHandle skips hidden windows. Send the ordinary close event only to the test UI.
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class OrbitWindow {
  delegate bool Handler(IntPtr window, IntPtr ctx);
  [DllImport("user32.dll")] static extern bool EnumWindows(Handler callback, IntPtr ctx);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr win, StringBuilder text, int size);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr win, uint msg, IntPtr w, IntPtr l);
  public static bool Close(uint processId) {
    bool sent = false;
    EnumWindows((win, ctx) => {
      uint id;
      GetWindowThreadProcessId(win, out id);
      if(id != processId) return true;
      var title = new StringBuilder(256);
      GetWindowText(win, title, title.Capacity);
      if(title.ToString() == "ORBIT Control Center") sent = PostMessage(win, 0x0010, IntPtr.Zero, IntPtr.Zero);
      return !sent;
    }, IntPtr.Zero);
    return sent;
  }
}
'@
$native = Get-CimInstance Win32_Process -Filter "ParentProcessId=$ProcessId AND Name='Orbit.Windows.exe'" | Select-Object -First 1
$closed=$false
for ($i=0; $i -lt 60 -and !$closed; $i++) {
  $closed=[OrbitWindow]::Close($ProcessId)
  if(!$closed) { Start-Sleep -Milliseconds 250 }
}
@{helper=$native.ProcessId; closed=$closed} | ConvertTo-Json -Compress

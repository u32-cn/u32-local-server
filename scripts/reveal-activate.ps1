# u32-local-server / reveal-activate.ps1 (Windows-only)
# Purpose: bring an already-opened Explorer folder window to the foreground.
# Background: the server is a background process, so Windows foreground lock lets the
# explorer.exe child only flash its taskbar button (or stay behind the user's active window).
# This script attaches to the foreground thread to bypass that lock, then activates the window
# whose location matches -Path exactly (via Shell.Application, no title-string guessing).
# Invoked by src/fs-api.js opReveal(); must stay ASCII-only (PS 5.1 reads it as ANSI otherwise).
# Output: one ASCII line: "found hwnd=<n> fg=<0|1>" | "notfound" | "addtype-fail: <msg>"

param(
  [Parameter(Mandatory = $true)][string]$Path,
  [int]$TimeoutMs = 2500
)

$ErrorActionPreference = 'Stop'

try {
  Add-Type -Namespace U32Reveal -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int nCmdShow);
[DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
[DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
[DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
'@
} catch {
  Write-Output ("addtype-fail: " + $_.Exception.Message)
  exit 0
}

function Get-NormalizedPath([string]$p) {
  if ($null -eq $p) { return '' }
  return (($p -replace '\\', '/').TrimEnd('/')).ToLowerInvariant()
}

$want = Get-NormalizedPath $Path
$hwnd = [IntPtr]::Zero
$deadline = (Get-Date).AddMilliseconds($TimeoutMs)

# Wait for the folder window to appear, then match by location (not by title: titles collide)
while ((Get-Date) -lt $deadline -and $hwnd -eq [IntPtr]::Zero) {
  try {
    $shell = New-Object -ComObject Shell.Application
    foreach ($w in $shell.Windows()) {
      try {
        $url = [string]$w.LocationURL
        if ($url -like 'file:///*') {
          $loc = [System.Uri]::UnescapeDataString(($url -replace '^file:///', ''))
          if ((Get-NormalizedPath $loc) -eq $want) { $hwnd = [IntPtr]$w.HWND; break }
        }
      } catch { }
    }
  } catch { }
  if ($hwnd -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 120 }
}

if ($hwnd -eq [IntPtr]::Zero) {
  Write-Output 'notfound'
  exit 0
}

# AttachThreadInput trick: share the input state of the current foreground thread so that
# SetForegroundWindow is not rejected by the foreground lock. Detach afterwards.
$fg = [U32Reveal.Win]::GetForegroundWindow()
$tidFg = [U32Reveal.Win]::GetWindowThreadProcessId($fg, [IntPtr]::Zero)
$tidTarget = [U32Reveal.Win]::GetWindowThreadProcessId($hwnd, [IntPtr]::Zero)
$tidSelf = [U32Reveal.Win]::GetCurrentThreadId()

[void][U32Reveal.Win]::AttachThreadInput($tidSelf, $tidFg, $true)
[void][U32Reveal.Win]::AttachThreadInput($tidSelf, $tidTarget, $true)
[void][U32Reveal.Win]::ShowWindow($hwnd, 9)   # SW_RESTORE: un-minimize without changing size
$ok = [U32Reveal.Win]::SetForegroundWindow($hwnd)
[void][U32Reveal.Win]::BringWindowToTop($hwnd)
[void][U32Reveal.Win]::AttachThreadInput($tidSelf, $tidFg, $false)
[void][U32Reveal.Win]::AttachThreadInput($tidSelf, $tidTarget, $false)

$fgFlag = if ($ok) { 1 } else { 0 }
Write-Output ("found hwnd=" + [int64]$hwnd + " fg=" + $fgFlag)

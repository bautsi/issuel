$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

$serverPort = 47853
$authDirectory = Join-Path $env:APPDATA 'Issuel/auth'
$authKey = Join-Path $authDirectory 'session-key.bin'
$authDatabase = Join-Path $authDirectory 'auth.sqlite'
$installer = @(Get-ChildItem -Path 'dist/installer/Issuel-*-win-x64.exe' -File)
if ($installer.Count -ne 1 -or $installer[0].Length -lt 1MB) {
  throw 'The Windows x64 NSIS installer is missing or incomplete.'
}

$distributionFiles = @(
  'Issuel.exe',
  'LICENSE.electron.txt',
  'LICENSES.chromium.html',
  'resources/app.asar',
  'resources/notices/LICENSE',
  'resources/notices/THIRD_PARTY_NOTICES.md',
  'resources/notices/THIRD_PARTY_DEPENDENCY_LICENSES.md',
  'resources/notices/LICENSE.node.txt',
  'resources/notices/LICENSE.electron-builder.txt',
  'resources/notices/nsis/LICENSE',
  'resources/notices/nsis/stdutils/LGPL.txt',
  'resources/notices/nsis/stdutils/LGPL_CLARIFICATION.txt'
)
function Assert-Distribution([string]$Directory) {
  foreach ($entry in $distributionFiles) {
    $file = Get-Item -LiteralPath (Join-Path $Directory $entry)
    if ($file.PSIsContainer -or $file.Length -eq 0) { throw "Missing content for $entry." }
  }
}

function Wait-ForSetupControl([System.Diagnostics.Process]$Application, [string]$Name) {
  $deadline = [DateTime]::UtcNow.AddSeconds(30)
  $automation = [System.Windows.Automation.AutomationElement]
  $condition = [System.Windows.Automation.PropertyCondition]::new($automation::NameProperty, $Name)
  while ([DateTime]::UtcNow -lt $deadline) {
    $Application.Refresh()
    if ($Application.HasExited) { throw 'Issuel exited during setup.' }
    if ($Application.MainWindowHandle -ne 0) {
      try {
        $window = $automation::FromHandle($Application.MainWindowHandle)
        $control = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
        if ($control) { return $control }
      } catch [System.Windows.Automation.ElementNotAvailableException] {
        # Chromium may still be publishing its accessibility tree.
      }
    }
    Start-Sleep -Milliseconds 300
  }
  throw "Setup control '$Name' did not render."
}

function Assert-Runtime([string]$Executable) {
  $application = Start-Process -FilePath $Executable -ArgumentList '--force-renderer-accessibility' -PassThru
  try {
    # Exercise both paths with the fresh profile without saving any GitHub settings.
    $invoke = [System.Windows.Automation.InvokePattern]::Pattern
    (Wait-ForSetupControl $application 'First time setting up').GetCurrentPattern($invoke).Invoke()
    $guideTitles = @(
      'Fill in the GitHub App details',
      'Enable Device Flow',
      'Disable the webhook',
      'Set repository permissions',
      'Create the GitHub App',
      'Install the GitHub App',
      'Select repositories'
    )
    foreach ($title in $guideTitles) {
      Wait-ForSetupControl $application "Enlarge screenshot · $title" | Out-Null
      (Wait-ForSetupControl $application 'Next').GetCurrentPattern($invoke).Invoke()
    }
    Wait-ForSetupControl $application 'GitHub App Client ID' | Out-Null
    for ($index = $guideTitles.Length - 1; $index -ge 0; $index--) {
      (Wait-ForSetupControl $application 'Back').GetCurrentPattern($invoke).Invoke()
      Wait-ForSetupControl $application "Enlarge screenshot · $($guideTitles[$index])" | Out-Null
    }
    (Wait-ForSetupControl $application 'Back').GetCurrentPattern($invoke).Invoke()
    (Wait-ForSetupControl $application 'Use an existing GitHub App').GetCurrentPattern($invoke).Invoke()
    Wait-ForSetupControl $application 'Enlarge screenshot · Enable Device Flow' | Out-Null
    (Wait-ForSetupControl $application 'Next').GetCurrentPattern($invoke).Invoke()
    Wait-ForSetupControl $application 'GitHub App Client ID' | Out-Null

    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort $serverPort)
    if ($listeners.Count -ne 1 -or $listeners[0].LocalAddress -ne '127.0.0.1' -or $listeners[0].OwningProcess -ne $application.Id) {
      throw 'The Electron main process must own the single IPv4 loopback listener.'
    }
    $url = "http://127.0.0.1:$serverPort/api/repositories"
    $request = Invoke-WebRequest -Uri $url -SkipHttpErrorCheck -NoProxy -TimeoutSec 5
    if ($request.StatusCode -ne 403) { throw 'An unauthenticated local request reached the API.' }
    $setupUrl = "http://127.0.0.1:$serverPort/api/auth/desktop-config"
    $request = Invoke-WebRequest -Uri $setupUrl -SkipHttpErrorCheck -NoProxy -TimeoutSec 5
    if ($request.StatusCode -ne 403) { throw 'An unauthenticated local request reached the setup API.' }

    $second = Start-Process -FilePath $Executable -PassThru
    if (!$second.WaitForExit(10000) -or $second.ExitCode -ne 0) { throw 'A second Issuel process did not hand off to the primary window.' }
    if (!(Test-Path -LiteralPath $authDatabase -PathType Leaf) -or !(Test-Path -LiteralPath $authKey -PathType Leaf)) {
      throw 'SQLite and protected key files did not initialize outside the installation directory.'
    }

    if (!$application.CloseMainWindow() -or !$application.WaitForExit(10000)) { throw 'Issuel did not shut down after its main window closed.' }
    if (Get-NetTCPConnection -State Listen -LocalPort $serverPort -ErrorAction SilentlyContinue) {
      throw 'The local backend listener remained active after shutdown.'
    }
    $deadline = [DateTime]::UtcNow.AddSeconds(5)
    while (Get-Process -Name Issuel -ErrorAction SilentlyContinue) {
      if ([DateTime]::UtcNow -ge $deadline) { throw 'Issuel left a process after shutdown.' }
      Start-Sleep -Milliseconds 200
    }
  } finally {
    if (!$application.HasExited) { Stop-Process -InputObject $application -Force }
  }
}

$unpacked = (Resolve-Path -LiteralPath 'dist/installer/win-unpacked').Path
Assert-Distribution $unpacked
Assert-Runtime (Join-Path $unpacked 'Issuel.exe')
$firstKey = (Get-FileHash -LiteralPath $authKey).Hash

$installed = Join-Path $env:RUNNER_TEMP 'issuel-installed'
$installation = Start-Process -FilePath $installer[0].FullName -ArgumentList '/S', "/D=$installed" -PassThru
if (!$installation.WaitForExit(120000) -or $installation.ExitCode -ne 0) { throw 'Silent per-user NSIS installation failed.' }
Assert-Distribution $installed
foreach ($entry in $distributionFiles) {
  if ((Get-FileHash -LiteralPath (Join-Path $installed $entry)).Hash -ne
      (Get-FileHash -LiteralPath (Join-Path $unpacked $entry)).Hash) {
    throw "The installed $entry differs from the verified packaged file."
  }
}
Assert-Runtime (Join-Path $installed 'Issuel.exe')
if ((Get-FileHash -LiteralPath $authKey).Hash -ne $firstKey) { throw 'Installation replaced the existing protected key.' }

$sha256 = (Get-FileHash -LiteralPath $installer[0].FullName).Hash
Write-Output "Verified Windows installer $($installer[0].Name) ($($installer[0].Length) bytes, SHA-256 $sha256)."

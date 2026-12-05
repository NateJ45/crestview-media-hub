# Installs the booth bridge to start with Windows and keep running, on the booth PC (which is
# left on). Run once in an elevated PowerShell from this folder:
#
#   .\install-windows.ps1              install (or update) and start it
#   .\install-windows.ps1 -Uninstall   stop and remove it
#
# It registers a startup task that runs as SYSTEM, whether or not anyone is signed in, with no
# time limit, restarting every minute if it stops. Windows' service manager cannot run a Node
# script as a service without an extra wrapper program, and a startup task gives the same
# result with nothing else to install. Output goes to logs\bridge.log beside this file.
param([switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$name = 'Crestview booth bridge'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
	[Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw 'Run this in PowerShell opened with "Run as administrator".' }

if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
	Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
	Unregister-ScheduledTask -TaskName $name -Confirm:$false
	Write-Host "Removed the old '$name' task."
}
if ($Uninstall) { return }

$node = (Get-Command node -ErrorAction Stop).Source
if (-not (Test-Path (Join-Path $here 'config.json'))) {
	throw 'config.json is missing. Copy config.example.json to config.json and fill it in first.'
}
& $node (Join-Path $here 'bridge.mjs') --check
if ($LASTEXITCODE -ne 0) { throw 'The config check failed (see above). Nothing was installed.' }

New-Item -ItemType Directory -Force (Join-Path $here 'logs') | Out-Null
$log = Join-Path $here 'logs\bridge.log'
$cmd = "/c `"`"$node`" `"$here\bridge.mjs`" >> `"$log`" 2>&1`""

$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument $cmd -WorkingDirectory $here
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 9999 `
	-RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable -AllowStartIfOnBatteries `
	-DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew

Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal `
	-Settings $settings -Description 'Reads OBS, ProPresenter and the X32 (read only) for the Crestview Media hub.' | Out-Null
Start-ScheduledTask -TaskName $name
Write-Host "Installed and started '$name'. Log: $log"

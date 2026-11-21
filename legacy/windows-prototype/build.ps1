$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Add-Type -AssemblyName System.Drawing
$bitmap = New-Object System.Drawing.Bitmap 64,64
$g = [System.Drawing.Graphics]::FromImage($bitmap)
$g.Clear([System.Drawing.Color]::FromArgb(24,45,53))
$g.FillRectangle([System.Drawing.Brushes]::Ivory,16,20,32,32)
$g.FillRectangle([System.Drawing.Brushes]::Tomato,29,10,9,14)
$g.FillRectangle([System.Drawing.Brushes]::Black,22,29,5,6)
$g.FillRectangle([System.Drawing.Brushes]::Black,38,29,5,6)
$g.FillRectangle([System.Drawing.Brushes]::Gold,29,37,10,8)
$icon = [System.Drawing.Icon]::FromHandle($bitmap.GetHicon())
$stream = [System.IO.File]::Create((Join-Path $PSScriptRoot 'HopMania.ico'))
$icon.Save($stream)
$stream.Close()
$g.Dispose()
$bitmap.Dispose()
New-Item -ItemType Directory -Path 'release' -Force | Out-Null
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize+ '/out:release\Hop Mania Pro Max.exe' /win32icon:HopMania.ico /reference:System.Drawing.dll /reference:System.Windows.Forms.dll HopMania.cs
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
Copy-Item -LiteralPath 'README.txt' -Destination 'release\README.txt'
Write-Output 'Build complete: release\Hop Mania Pro Max.exe'

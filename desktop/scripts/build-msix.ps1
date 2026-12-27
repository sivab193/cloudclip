param([string]$AppDirectory)

$ErrorActionPreference = 'Stop'
$desktop = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $desktop
$identity = $env:STORE_IDENTITY_NAME
$publisher = $env:STORE_PUBLISHER
$displayName = $env:STORE_PUBLISHER_DISPLAY_NAME
$productName = $env:STORE_DISPLAY_NAME
$isTest = -not ($identity -or $publisher -or $displayName)
if ($isTest) {
    $identity = 'CloudClip.LocalTest'
    $publisher = 'CN=CloudClip Local Test'
    $displayName = 'CloudClip Local Test'
    $productName = 'CloudClip'
    Write-Warning 'Test identity only. Set the three STORE_* variables from Partner Center for a submission package.'
} elseif (-not ($identity -and $publisher -and $displayName)) {
    throw 'All three Microsoft Store identity values are required.'
}
if (-not $productName) { $productName = 'CloudClip - Clipboard Sync' }

if (-not $AppDirectory) {
    & npm exec -- electron-builder --win --x64 --dir --config.forceCodeSigning=false
    if ($LASTEXITCODE -ne 0) { throw 'Desktop packaging failed.' }
    $AppDirectory = Join-Path $desktop 'dist/win-unpacked'
}
$AppDirectory = (Resolve-Path -LiteralPath $AppDirectory).Path
$exe = Get-Item -LiteralPath (Join-Path $AppDirectory 'CloudClip.exe')
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ($exe.VersionInfo.ProductVersion -notin @($version, "$version.0")) { throw 'Desktop binary version does not match package.json.' }
$sdk = Get-ChildItem -Path "${env:ProgramFiles(x86)}/Windows Kits/10/bin/*/x64/makeappx.exe" -File |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
if (-not $sdk) { throw 'Install the Windows SDK with MakeAppx.' }

$outputDirectory = Join-Path $desktop 'dist/store'
$stage = Join-Path $outputDirectory ([guid]::NewGuid().ToString())
$null = New-Item -Path $stage -ItemType Directory -Force
$manifest = Join-Path $stage 'AppxManifest.xml'
$identity = [System.Security.SecurityElement]::Escape($identity)
$publisher = [System.Security.SecurityElement]::Escape($publisher)
$displayName = [System.Security.SecurityElement]::Escape($displayName)
$productName = [System.Security.SecurityElement]::Escape($productName)
@"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap rescap">
  <Identity Name="$identity" Publisher="$publisher" Version="$version.0" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>$productName</DisplayName>
    <PublisherDisplayName>$displayName</PublisherDisplayName>
    <Description>Local clipboard history, Android synchronization and encrypted file transfer.</Description>
    <Logo>Assets\StoreLogo.png</Logo>
  </Properties>
  <Resources><Resource Language="en-us" /></Resources>
  <Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" /></Dependencies>
  <Applications>
    <Application Id="CloudClip" Executable="app\CloudClip.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="$productName" Description="Clipboard history and device sync" BackgroundColor="#283449"
        Square150x150Logo="Assets\Square150x150Logo.png" Square44x44Logo="Assets\Square44x44Logo.png" />
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust" /></Capabilities>
</Package>
"@ | Set-Content -LiteralPath $manifest -Encoding utf8

Add-Type -AssemblyName System.Drawing
$icon = [System.Drawing.Image]::FromFile((Resolve-Path '../app/assets/images/icon.png').Path)
$mapping = [System.Collections.Generic.List[string]]::new()
$mapping.Add('[Files]')
$mapping.Add('"' + $manifest + '" "AppxManifest.xml"')
$license = (Resolve-Path '../LICENSE').Path
$mapping.Add('"' + $license + '" "app\CloudClip-LICENSE.txt"')
try {
    foreach ($asset in @(@('StoreLogo.png', 50), @('Square150x150Logo.png', 150), @('Square44x44Logo.png', 44))) {
        $file = Join-Path $stage $asset[0]
        $bitmap = [System.Drawing.Bitmap]::new($icon, [int]$asset[1], [int]$asset[1])
        try { $bitmap.Save($file, [System.Drawing.Imaging.ImageFormat]::Png) } finally { $bitmap.Dispose() }
        $mapping.Add('"' + $file + '" "Assets\' + $asset[0] + '"')
    }
} finally { $icon.Dispose() }
foreach ($file in Get-ChildItem -LiteralPath $AppDirectory -File -Recurse) {
    $relative = [System.IO.Path]::GetRelativePath($AppDirectory, $file.FullName)
    $mapping.Add('"' + $file.FullName + '" "app\' + $relative + '"')
}
$mappingFile = Join-Path $stage 'mapping.txt'
$mapping | Set-Content -LiteralPath $mappingFile -Encoding Unicode
$suffix = if ($isTest) { 'test' } else { 'store' }
$package = Join-Path $outputDirectory "CloudClip-$version-x64-$suffix.msix"
& $sdk.FullName pack /o /f $mappingFile /p $package
if ($LASTEXITCODE -ne 0) { throw 'MSIX packaging or validation failed.' }
& $sdk.FullName unpack /p $package /d (Join-Path $stage 'verified') /o
if ($LASTEXITCODE -ne 0) { throw 'MSIX unpack validation failed.' }
if (-not (Test-Path -LiteralPath (Join-Path $stage 'verified/app/resources/app.asar'))) {
    throw 'MSIX is missing the packaged application.'
}
Write-Host "Validated MSIX: $package"

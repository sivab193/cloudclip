$ErrorActionPreference = 'Stop'

$certificate = @($env:WIN_CSC_LINK, $env:WIN_CSC_KEY_PASSWORD)
$azure = @($env:AZURE_TENANT_ID, $env:AZURE_CLIENT_ID, $env:AZURE_CLIENT_SECRET,
    $env:WINDOWS_SIGNING_ENDPOINT, $env:WINDOWS_SIGNING_ACCOUNT,
    $env:WINDOWS_SIGNING_PROFILE, $env:WINDOWS_SIGNING_PUBLISHER)
$hasCertificate = @($certificate | Where-Object { $_ }).Count -gt 0
$hasAzure = @($azure | Where-Object { $_ }).Count -gt 0
$buildArgs = @('--config.forceCodeSigning=true')

if ($hasCertificate -and $hasAzure) {
    throw 'Configure exactly one Windows signing provider.'
}
if ($hasCertificate) {
    if (@($certificate | Where-Object { $_ }).Count -ne $certificate.Count) {
        throw 'Both Windows certificate signing secrets are required.'
    }
} elseif ($hasAzure) {
    if (@($azure | Where-Object { $_ }).Count -ne $azure.Count) {
        throw 'All Artifact Signing credentials and profile variables are required.'
    }
    $buildArgs += @(
        "--config.win.azureSignOptions.endpoint=$env:WINDOWS_SIGNING_ENDPOINT",
        "--config.win.azureSignOptions.codeSigningAccountName=$env:WINDOWS_SIGNING_ACCOUNT",
        "--config.win.azureSignOptions.certificateProfileName=$env:WINDOWS_SIGNING_PROFILE",
        "--config.win.azureSignOptions.publisherName=$env:WINDOWS_SIGNING_PUBLISHER"
    )
} else {
    throw 'Windows release signing is required. Configure a trusted code-signing certificate or Microsoft Artifact Signing.'
}

& npm run build:win -- @buildArgs
if ($LASTEXITCODE -ne 0) { throw 'Windows release build failed.' }

$installer = @(Get-ChildItem dist -File -Filter 'CloudClip Setup *.exe')
$archive = @(Get-ChildItem dist -File -Filter 'CloudClip-*-win.zip')
if ($installer.Count -ne 1 -or $archive.Count -ne 1) {
    throw 'Expected exactly one Windows installer and one portable ZIP.'
}

$verifyDirectory = Join-Path ([System.IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
try {
    Expand-Archive -LiteralPath $archive[0].FullName -DestinationPath $verifyDirectory
    $executables = @(Get-ChildItem -LiteralPath $verifyDirectory -File -Recurse |
        Where-Object { $_.Extension -in '.exe', '.dll', '.node' })
    if (-not ($executables | Where-Object { $_.Name -eq 'CloudClip.exe' })) {
        throw 'Portable ZIP is missing CloudClip.exe.'
    }
    foreach ($file in ($installer + $executables)) {
        $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
        if ($signature.Status -ne 'Valid' -or -not $signature.SignerCertificate) {
            throw "Invalid Authenticode signature on $($file.Name): $($signature.Status)"
        }
    }
    Write-Host 'Windows installer and portable binaries passed Authenticode verification.'
} finally {
    if (Test-Path -LiteralPath $verifyDirectory) {
        Remove-Item -LiteralPath $verifyDirectory -Recurse -Force
    }
}

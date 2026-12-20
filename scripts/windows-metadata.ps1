param([Parameter(Mandatory=$true)][string]$Executable)

$ErrorActionPreference = 'Stop'
$stage = 'Read executable version information'
try {
    $item = Get-Item -LiteralPath $Executable
    $version = $item.VersionInfo
    $stage = 'Read Authenticode status'
    $signature = Get-AuthenticodeSignature -LiteralPath $item.FullName
    $stage = 'Serialize executable version and signature'
    [ordered]@{
        name = $version.ProductName
        version = $version.FileVersion
        company = $version.CompanyName
        signature = $signature.Status.ToString()
    } | ConvertTo-Json -Compress
} catch {
    if ($env:GITHUB_ACTIONS -eq 'true') {
        [Console]::Error.WriteLine("::error title=Windows metadata check failed::$stage")
    } else {
        [Console]::Error.WriteLine($_.Exception.Message)
    }
    exit 1
}

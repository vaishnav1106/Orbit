param([switch]$PrepareOnly)
$ErrorActionPreference='Stop'
$mobile=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$repo=(Resolve-Path (Join-Path $mobile '../..')).Path
$private=Join-Path $repo '.orbit-signing'
$store=Join-Path $private 'personal.p12'
$sealed=Join-Path $private 'personal.dpapi'
$env:DEBUG=$null
if($env:ORBIT_PERSONAL_PASSWORD){throw 'Signing environment already populated'}
Add-Type -AssemblyName System.Security
$account=[Security.Cryptography.DataProtectionScope]::CurrentUser
$path=Join-Path $env:ANDROID_HOME 'build-tools/36.0.0/apksigner.bat'
if((Test-Path $store) -xor (Test-Path $sealed)){throw 'Incomplete signing material. Restore the original pair from backup.'}
try{
    if(!(Test-Path -LiteralPath $store)){
        New-Item -ItemType Directory -Path $private -Force | Out-Null
        $random=New-Object byte[] 32
        $generator=[Security.Cryptography.RandomNumberGenerator]::Create()
        try{$generator.GetBytes($random)}finally{$generator.Dispose()}
        $env:ORBIT_PERSONAL_PASSWORD=[Convert]::ToBase64String($random)
        [IO.File]::WriteAllBytes($sealed,[Security.Cryptography.ProtectedData]::Protect($random,$null,$account))
        [Array]::Clear($random,0,$random.Length)
        & "$env:JAVA_HOME/bin/keytool.exe" -genkeypair -alias orbit-personal -keystore $store -storetype PKCS12 -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=ORBIT Personal Alpha' -storepass:env ORBIT_PERSONAL_PASSWORD -noprompt
        if($LASTEXITCODE){throw 'Key generation failed. Preserve any existing key files.'}
    }else{
        $data=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($sealed),$null,$account)
        $env:ORBIT_PERSONAL_PASSWORD=[Convert]::ToBase64String($data)
        [Array]::Clear($data,0,$data.Length)
    }
    if($PrepareOnly){Write-Output 'Personal signing material ready.';return}
    $version=(Get-Content (Join-Path $mobile 'package.json') -Raw | ConvertFrom-Json).version
    $inputApk=Join-Path $mobile 'android/app/build/outputs/apk/release/app-release-unsigned.apk'
    $destination=Join-Path $repo "release/ORBIT-Mobile-$version.apk"
    New-Item -ItemType Directory -Path (Split-Path $destination) -Force|Out-Null
    & $path sign --ks $store --ks-key-alias orbit-personal --ks-pass env:ORBIT_PERSONAL_PASSWORD --v4-signing-enabled false --out $destination $inputApk
    if($LASTEXITCODE){throw 'Signing failed'}
    & $path verify --verbose --print-certs $destination
    if($LASTEXITCODE){throw 'Verification failed'}
}finally{Remove-Item Env:ORBIT_PERSONAL_PASSWORD -ErrorAction SilentlyContinue}

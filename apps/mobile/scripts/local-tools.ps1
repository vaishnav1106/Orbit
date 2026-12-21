# Dot-source this file for the private checkout when the tools were installed locally.
$repo=(Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$base=Join-Path $repo '.cache/p10'
if(Test-Path -LiteralPath "$base/java"){
    $env:JAVA_HOME=(Get-ChildItem "$base/java" -Directory | Select-Object -First 1).FullName
    $env:ANDROID_HOME=Join-Path $base 'sdk'
    $env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
    $env:ANDROID_USER_HOME=Join-Path $base 'user'
    $env:GRADLE_USER_HOME=Join-Path $base 'g'
    $env:KOTLIN_USER_HOME=Join-Path $base 'kotlin'
    $env:Path="$env:JAVA_HOME\bin;$base\gradle\gradle-9.3.1\bin;$env:ANDROID_HOME\platform-tools;$base\android\tools\cmdline-tools\bin;$env:Path"
}
if(!$env:ANDROID_HOME -or !$env:JAVA_HOME){throw 'Set ANDROID_HOME and JAVA_HOME in this session first.'}

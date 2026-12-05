param(
    [ValidateSet('arm64-v8a', 'x86_64', 'armeabi-v7a')]
    [string]$Architecture = 'arm64-v8a',
    [ValidateRange(1, 8)]
    [int]$Workers = 1
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$qstrideApi = $env:EXPO_PUBLIC_QSTRIDE_API_URL
if ($env:QSTRIDE_ANDROID_USB -eq '1') {
    if ($qstrideApi -ne 'http://127.0.0.1:8787') {
        throw 'Set EXPO_PUBLIC_QSTRIDE_API_URL=http://127.0.0.1:8787 for a USB test build.'
    }
} elseif ($qstrideApi -notmatch '^https://[^/]+/?$') {
    throw 'Set EXPO_PUBLIC_QSTRIDE_API_URL to the shared HTTPS QSTRide server before building the APK.'
} else {
    $qstrideConfig = Invoke-RestMethod -Uri ($qstrideApi.TrimEnd('/') + '/api/config') -TimeoutSec 15
    if ($qstrideConfig.google -isnot [bool] -or $qstrideConfig.push -isnot [bool]) {
        throw 'The shared HTTPS server did not return the QSTRide account configuration.'
    }
}
if (-not $env:JAVA_HOME -or -not (Test-Path -LiteralPath "$env:JAVA_HOME/bin/java.exe")) {
    throw 'Set JAVA_HOME to a JDK 17 installation.'
}
if (-not $env:ANDROID_HOME -or -not (Test-Path -LiteralPath "$env:ANDROID_HOME/platforms/android-36")) {
    throw 'Set ANDROID_HOME to an Android SDK containing platform 36.'
}
if ([IO.Path]::GetPathRoot($projectRoot).TrimEnd('\') -eq $projectRoot.TrimEnd('\')) {
    throw 'Build from a project subfolder, not a filesystem root. Map its parent when using subst.'
}
$previousNodeEnv = $env:NODE_ENV
$previousJavaOptions = $env:JAVA_TOOL_OPTIONS
Push-Location $projectRoot
try {
    & node.exe -e "const path = process.cwd(); process.exit(Number(path.toLowerCase() !== require('node:fs').realpathSync.native(path).toLowerCase()))"
    if ($LASTEXITCODE -ne 0) {
        throw 'Build from a canonical path. A subst drive or junction can mix filesystem roots during React Native codegen. Use a separate checkout in a regular ASCII directory.'
    }
    $env:NODE_ENV = 'production'
    $env:JAVA_TOOL_OPTIONS = "$previousJavaOptions -Dfile.encoding=UTF-8".Trim()
    & npx.cmd expo prebuild --platform android --no-install
    if ($LASTEXITCODE -ne 0) { throw 'Android prebuild failed.' }
    # Refresh Gradle's generated paths after a project move or an encoding change.
    $autolinking = 'android/build/generated/autolinking/autolinking.json'
    if (Test-Path -LiteralPath $autolinking) {
        Remove-Item -LiteralPath $autolinking
    }
    Push-Location android
    try {
        & .\gradlew.bat assembleRelease "-PreactNativeArchitectures=$Architecture" "--max-workers=$Workers" --no-daemon --console=plain '-Pkotlin.compiler.execution.strategy=in-process' '-Pandroid.overridePathCheck=true'
        if ($LASTEXITCODE -ne 0) { throw "Gradle failed with exit code $LASTEXITCODE." }
    } finally { Pop-Location }
    $apk = Join-Path $projectRoot "QSTRide-$Architecture.apk"
    Copy-Item -LiteralPath 'android/app/build/outputs/apk/release/app-release.apk' -Destination $apk
    Get-FileHash -Algorithm SHA256 -LiteralPath $apk
} finally {
    Pop-Location
    $env:NODE_ENV = $previousNodeEnv
    $env:JAVA_TOOL_OPTIONS = $previousJavaOptions
}

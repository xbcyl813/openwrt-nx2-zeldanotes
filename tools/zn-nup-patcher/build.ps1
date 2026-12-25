$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $dir
dotnet publish ZnNupPatcher.csproj -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -o dist
Get-Item (Join-Path $dir 'dist\ZnNupPatcher.exe') | Select-Object FullName, Length

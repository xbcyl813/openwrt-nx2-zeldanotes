@echo off
cd /d "%~dp0"
dotnet publish ZnNupPatcher.csproj -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -o dist
if errorlevel 1 exit /b 1
echo Built: "%~dp0dist\ZnNupPatcher.exe"

@echo off
REM Build the thin Blood IDM desktop shell (WinForms + evergreen WebView2) -> build\BloodIDM-Shell.exe
REM ADR 0001 exception: .NET host approved by owner; engine/nmh/api remain 100%% Blood.
REM Publish to %TEMP% because MSBuild single-file copy breaks when the output path contains "!" (Dont Sleep path).
setlocal
set ROOT=%~dp0..
set STAGE=%TEMP%\blood-shell-pub
dotnet publish "%ROOT%\ui\shell\BloodIDM.Shell.csproj" -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -o "%STAGE%" -v quiet -p:WarningLevel=0
if errorlevel 1 exit /b 1
copy /Y "%STAGE%\BloodIDM-Shell.exe" "%ROOT%\build\BloodIDM-Shell.exe" >nul
if errorlevel 1 exit /b 1
echo Built %ROOT%\build\BloodIDM-Shell.exe

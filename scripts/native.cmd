@echo off
setlocal EnableExtensions
REM Native test/build wrapper: vendored CRT shim + Windows SDK + clang.
REM No Visual Studio Build Tools or caller LIB/INCLUDE/BLOOD_* are required.
REM Cohorting spawns a helper process from a temp dir; Windows Firewall
REM prompts for it every run (new path = new app). BLOOD_TEST_COHORT=0
REM keeps tests single-process. BLOOD_NO_VERDICT_CACHE=1 forces every test
REM to re-execute under the currently installed compiler.
pushd "%~dp0.." >nul || exit /b 1
if not defined ProgramFiles(x86) set "ProgramFiles(x86)=C:\Program Files (x86)"
if not defined ProgramFiles set "ProgramFiles=C:\Program Files"
set "SHIM=%CD%\tools\crt-shim"
set "LIB="
set "INCLUDE="
set "BLOOD_CC="
set "BLOOD_TEST_COHORT=0"
set "BLOOD_NO_VERDICT_CACHE=1"
if not exist "%SHIM%\msvcrt.lib" goto :noshim
set "SDKROOT=%ProgramFiles(x86)%\Windows Kits\10"
set "SDKVER="
if exist "%SDKROOT%\Lib" for /f "delims=" %%V in ('dir /b /ad /o-n "%SDKROOT%\Lib" 2^>nul') do if not defined SDKVER if exist "%SDKROOT%\Lib\%%V\um\x64\kernel32.lib" if exist "%SDKROOT%\Lib\%%V\ucrt\x64\libucrt.lib" set "SDKVER=%%V"
set "LIB=%SHIM%;%LIB%"
set "INCLUDE=%SHIM%;%INCLUDE%"
if not defined SDKVER goto :nosdk
set "LIB=%LIB%;%SDKROOT%\Lib\%SDKVER%\um\x64;%SDKROOT%\Lib\%SDKVER%\ucrt\x64"
set "INCLUDE=%INCLUDE%;%SDKROOT%\Include\%SDKVER%\ucrt;%SDKROOT%\Include\%SDKVER%\um;%SDKROOT%\Include\%SDKVER%\shared"
goto :tools
:nosdk
echo native.cmd: Windows SDK 10 x64 libs not found under "%SDKROOT%" 1>&2
:tools
if exist "%ProgramFiles%\LLVM\bin\clang.exe" set "BLOOD_CC=%ProgramFiles%\LLVM\bin\clang.exe"
where blood >nul 2>nul
if errorlevel 1 if exist "%LOCALAPPDATA%\Programs\Blood\bin\blood.exe" set "PATH=%LOCALAPPDATA%\Programs\Blood\bin;%PATH%"
blood %*
set "RC=%ERRORLEVEL%"
popd
exit /b %RC%
:noshim
echo native.cmd: missing vendored CRT shim at "%SHIM%" 1>&2
popd
exit /b 2

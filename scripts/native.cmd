@echo off
REM Native test/build wrapper: vcvars64 + clang, and cohorting disabled.
REM Cohorting spawns a helper `cohort` process from a temp dir; Windows
REM Firewall prompts for it every run (new path = new app), which the user
REM does not want. BLOOD_TEST_COHORT=0 keeps tests single-process.
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
set BLOOD_CC=C:\Program Files\LLVM\bin\clang.exe
set BLOOD_TEST_COHORT=0
blood %*

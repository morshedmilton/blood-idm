@echo off
REM Native test/build wrapper: vcvars64 + clang, cohorting off, cold verdicts.
REM Cohorting spawns a helper `cohort` process from a temp dir; Windows
REM Firewall prompts for it every run (new path = new app), which the user
REM does not want. BLOOD_TEST_COHORT=0 keeps tests single-process.
REM BLOOD_NO_VERDICT_CACHE=1 forces every test to re-execute under the
REM currently installed compiler, so no verdict cached under an older Blood
REM version (0.0.19 -> 0.0.22 mid-project) can be reused as a false pass.
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
set BLOOD_CC=C:\Program Files\LLVM\bin\clang.exe
set BLOOD_TEST_COHORT=0
set BLOOD_NO_VERDICT_CACHE=1
blood %*

@echo off
setlocal
pushd "%~dp0.."
if not exist build mkdir build
if not exist logs mkdir logs
call scripts\native.cmd build engine.gate.main -o build\pd_gate.exe
if errorlevel 1 (
  popd
  exit /b 1
)
python tests\pd_gate.py build\pd_gate.exe --tls-pem tests\fixtures\tls\ca.pem --tls-cert tests\fixtures\tls\server-chain.pem --tls-key tests\fixtures\tls\server.key > logs\pd-gate.md
set RC=%errorlevel%
type logs\pd-gate.md
popd
exit /b %RC%

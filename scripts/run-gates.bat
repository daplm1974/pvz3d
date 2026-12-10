@echo off
cd /d D:\xx\pvz3d
rem screenshot receiver for page-pushed QA captures (ignores bind errors if already up)
start "" /b node qa\cap_server.js > qa_out\cap_log.txt 2>&1
set PY=python
where python >nul 2>nul
if errorlevel 1 set PY=C:\Users\dap_c\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe
echo === build check ===
%PY% scripts\build.py --check
if errorlevel 1 goto :fail
for %%t in (slice2_test slice5_test slice6_test slice10_test slice11_test slice14_test slice41_test perf_test) do (
  echo === %%t ===
  node qa\%%t.js
  if errorlevel 1 goto :fail
)
echo === ALL GATES PASS ===
exit /b 0
:fail
echo === GATE FAILED ===
exit /b 1
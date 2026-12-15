@echo off
chcp 936 >nul
setlocal enabledelayedexpansion
set "GIT_PAGER=cat"
set "PAGER=cat"
title 推送 GitHub - 押韵分析平台 Wrinh
cd /d "%~dp0"

set "API_PUSH=%~dp0tools\push_api.py"

echo ==========================================
echo    推送到 GitHub   tjuchq/Wrinh
echo ==========================================
echo.

rem ---------- 0. 找 git ----------
set "GITEXE=git"
git --version >/dev/null 2>&1
if errorlevel 1 (
  set "GITDIR="
  if exist "C:/Program Files/Git/cmd/git.exe" set "GITDIR=C:/Program Files\Git\cmd"
  if not defined GITDIR if exist "C:/Program Files (x86)/Git/cmd/git.exe" set "GITDIR=C:/Program Files (x86)\Git\cmd"
  if not defined GITDIR if exist "%LOCALAPPDATA%\Programs\Git\cmd\git.exe" set "GITDIR=%LOCALAPPDATA%\Programs\Git\cmd"
  if not defined GITDIR if exist "D:/workbuddy/resources/vendor/PortableGit/cmd/git.exe" set "GITDIR=D:/workbuddy/resources/vendor/PortableGit/cmd"
  if not defined GITDIR (
    echo [FAIL] 找不到 git.exe，请先安装 Git for Windows 或把 git 加进 PATH。
    goto fail
  )
  set "PATH=!GITDIR!;!PATH!"
  echo 使用 git：!GITDIR!
)

rem ---------- 0b. 找 python（API 兜底用）----------
set "PY="
python -c "import sys" >/dev/null 2>&1
if not errorlevel 1 set "PY=python"
if not defined PY if exist "D:/python38/python/python.exe" set "PY=D:/python38/python/python.exe"

rem ---------- 1. 确认是仓库 ----------
git rev-parse --is-inside-work-tree >/dev/null 2>&1
if errorlevel 1 (
  echo [FAIL] 当前目录不是 git 仓库：
  echo        %CD%
  goto fail
)
for /f %%i in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%i"

rem ---------- 2. 看状态（这台机器上 git fetch 会挂，改用 ls-remote 问远端）----------
echo 查询远端 %BRANCH% ...
set "REMOTE_SHA="
for /f "delims=" %%i in ('git -c credential.interactive=false ls-remote origin refs/heads/%BRANCH% 2^>nul') do set "REMOTE_SHA=%%i"
if defined REMOTE_SHA for /f "delims=	" %%i in ("!REMOTE_SHA!") do set "REMOTE_SHA=%%i"
if not defined REMOTE_SHA echo   没问到远端提交（网络或凭据问题），稍后走 API 兜底

set "CHANGES=0"
for /f "delims=" %%i in ('git status --porcelain') do set /a CHANGES+=1
for /f %%i in ('git rev-parse HEAD') do set "HEAD_SHA=%%i"
echo.
echo 分支：%BRANCH%
if defined REMOTE_SHA (echo 远端：!REMOTE_SHA:~0,8!) else echo 远端：未知
echo 本地：%HEAD_SHA:~0,8%
if "%CHANGES%"=="0" (echo 未提交改动：无) else (echo 未提交改动：%CHANGES% 个文件)
echo.

if "%~1"=="--check" (
  if not "%CHANGES%"=="0" (echo 未提交的文件： & git status --short)
  echo [CHECK] 只检查不推送。去掉 --check 双击即完成提交＋推送。
  goto done
)

rem ---------- 3. 提交 ----------
if not "%CHANGES%"=="0" (
  echo 未提交的文件：
  git status --short
  set "MSG=%~1"
  if "!MSG!"=="" set "MSG=一键同步"
  echo.
  echo 将全部提交并推送（要取消请直接关窗口）...
  pause >nul
  git add -A
  git commit -q -m "!MSG!"
  if errorlevel 1 (
    echo [FAIL] 提交失败，请看上面的 git 报错。
    goto fail
  )
  for /f %%i in ('git rev-parse HEAD') do set "HEAD_SHA=%%i"
  echo [OK] 已提交：!MSG!
  echo.
)

rem ---------- 4. 推送 ----------
if not defined REMOTE_SHA goto apipush
set "FF=0"
git merge-base --is-ancestor !REMOTE_SHA! HEAD >/dev/null 2>&1
if not errorlevel 1 set "FF=1"

if "%FF%"=="1" (
  echo 推送到 GitHub ...
  git -c credential.interactive=false -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=20 push origin %BRANCH%
  if not errorlevel 1 goto verify
  echo   git push 失败，改用 GitHub API 推送 ...
) else (
  echo 远端有本地没有的提交（历史分叉），改用 GitHub API 推送 ...
)

:apipush
if not defined PY (
  echo [FAIL] 找不到 python，无法用 API 推送。
  echo        请在能联网的终端手动 git push。
  goto fail
)
if not exist "%API_PUSH%" (
  echo [FAIL] 找不到推送脚本：%API_PUSH%
  goto fail
)
"%PY%" "%API_PUSH%" "%CD%" --align
if errorlevel 1 (
  echo [FAIL] API 推送失败，请检查 GitHub 凭据（控制面板 → 凭据管理器）。
  goto fail
)

rem ---------- 5. 核对 ----------
:verify
echo.
echo 核对远端 ...
set "NOW_SHA="
for /f "delims=" %%i in ('git -c credential.interactive=false ls-remote origin refs/heads/%BRANCH% 2^>nul') do set "NOW_SHA=%%i"
if defined NOW_SHA for /f "delims=	" %%i in ("!NOW_SHA!") do set "NOW_SHA=%%i"
if not defined NOW_SHA (
  echo [OK] 推送完成（远端暂问不到，稍后可再双击一次核对）。
  goto pages
)
if not "!NOW_SHA!"=="%HEAD_SHA%" (
  echo [WARN] 远端 !NOW_SHA:~0,8! 与本地 %HEAD_SHA:~0,8! 不一致，请再运行一次。
  goto fail
)
echo [OK] 同步完成：远端与本地一致（!NOW_SHA:~0,8!）

:pages
echo.
echo GitHub Pages 约 60-90 秒后生效：https://tjuchq.github.io/Wrinh/
echo 手机上看没变化，请按 Ctrl+Shift+R 强刷（或清一下浏览器缓存）。
goto done

:fail
echo.
pause
exit /b 1

:done
echo.
pause
exit /b 0

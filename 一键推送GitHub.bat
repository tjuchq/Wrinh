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
echo    线上地址 https://tjuchq.github.io/Wrinh/
echo ==========================================
echo.

rem ---------- 0. 找 git ----------
git --version >nul 2>nul
if errorlevel 1 (
  set "GITDIR="
  if exist "C:/Program Files/Git/cmd/git.exe" set "GITDIR=C:/Program Files\Git\cmd"
  if not defined GITDIR if exist "C:/Program Files (x86)/Git/cmd/git.exe" set "GITDIR=C:/Program Files (x86)\Git\cmd"
  if not defined GITDIR if exist "%LOCALAPPDATA%\Programs\Git\cmd\git.exe" set "GITDIR=%LOCALAPPDATA%\Programs\Git\cmd"
  if not defined GITDIR if exist "%LOCALAPPDATA%\Programs\Git\bin\git.exe" set "GITDIR=%LOCALAPPDATA%\Programs\Git\bin"
  if not defined GITDIR if exist "D:/workbuddy/resources/vendor/PortableGit/cmd/git.exe" set "GITDIR=D:/workbuddy/resources/vendor/PortableGit/cmd"
  if not defined GITDIR if exist "D:/workbuddy/resources/vendor/PortableGit/mingw64/bin/git.exe" set "GITDIR=D:/workbuddy/resources/vendor/PortableGit/mingw64/bin"
  if not defined GITDIR if exist "%USERPROFILE%\.qoder-cn\bin\git\cmd\git.exe" set "GITDIR=%USERPROFILE%\.qoder-cn\bin\git\cmd"
  if not defined GITDIR if exist "%USERPROFILE%\.qoder-cn\bin\git\mingw64\bin\git.exe" set "GITDIR=%USERPROFILE%\.qoder-cn\bin\git\mingw64\bin"
  if not defined GITDIR (
    echo [FAIL] 找不到 git.exe，请先装 Git for Windows 或把 git 加进 PATH。
    goto fail
  )
  set "PATH=!GITDIR!;!PATH!"
  echo 使用 git：!GITDIR!
)

rem ---------- 0b. 找 python（API 兜底用）----------
set "PY="
python -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY=python"
if not defined PY if exist "D:/python38/python/python.exe" set "PY=D:/python38/python/python.exe"

rem ---------- 1. 确认是仓库 ----------
git rev-parse --is-inside-work-tree >nul 2>nul
if errorlevel 1 (
  echo [FAIL] 当前目录不是 git 仓库：
  echo        %CD%
  goto fail
)
for /f %%i in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%i"
rem ---------- 1b. 网络：先直连，通不了再试系统里登记的代理（如 Clash 127.0.0.1:7897） ----------
if not defined http_proxy if not defined https_proxy (
  git -c credential.interactive=false ls-remote origin refs/heads/%BRANCH% >nul 2>nul
  if errorlevel 1 (
    set "PSRV="
    for /f "tokens=2,*" %%a in ('reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyServer 2^>nul ^| findstr /i ProxyServer') do set "PSRV=%%b"
    if defined PSRV (
      echo GitHub 直连不通，改用系统代理 !PSRV! 重试 ...
      set "http_proxy=http://!PSRV!"
      set "https_proxy=http://!PSRV!"
      git -c credential.interactive=false ls-remote origin refs/heads/%BRANCH% >nul 2>nul
      if errorlevel 1 (
        echo 代理 !PSRV! 也不通，改回直连（稍后走 API 兜底）...
        set "http_proxy="
        set "https_proxy="
      )
    ) else (
      echo [WARN] GitHub 直连不通，系统里也没有登记代理——若平时用 Clash 等代理，请先启动再运行本程序。
    )
  )
)

rem ---------- 2. 看状态 ----------
rem 必须带 credential.interactive=false：这台机器上 git 一旦让凭据管理器走交互界面就会挂住
echo 查询远端 %BRANCH% ...
git -c credential.interactive=false fetch origin %BRANCH% >nul 2>nul
if errorlevel 1 echo   fetch 失败（网络？），先按本地记录判断状态
set "REMOTE_SHA="
for /f %%i in ('git rev-parse -q --verify origin/%BRANCH% 2^>nul') do set "REMOTE_SHA=%%i"
for /f %%i in ('git rev-parse HEAD') do set "HEAD_SHA=%%i"

set "CHANGES=0"
for /f "delims=" %%i in ('git status --porcelain') do set /a CHANGES+=1

set "CONTENT_DIFF=0"
if defined REMOTE_SHA (
  git diff --quiet origin/%BRANCH% HEAD >nul 2>nul
  if errorlevel 1 set "CONTENT_DIFF=1"
) else set "CONTENT_DIFF=1"

echo.
echo 分支：%BRANCH%
if defined REMOTE_SHA (echo 远端：!REMOTE_SHA:~0,8!) else echo 远端：未知
echo 本地：%HEAD_SHA:~0,8%
if "%CHANGES%"=="0" (echo 未提交改动：无) else (echo 未提交改动：%CHANGES% 个文件)
if "%CONTENT_DIFF%"=="0" (echo 与线上内容：一致) else (echo 与线上内容：有差异)
echo.

if "%CHANGES%"=="0" if "%CONTENT_DIFF%"=="0" if "!REMOTE_SHA!"=="!HEAD_SHA!" (
  echo [OK] 已是最新，无需推送。
  goto done
)

if not "%CONTENT_DIFF%"=="0" (
  echo 与线上不同的文件：
  if defined PY (
    "%PY%" "%API_PUSH%" "%CD%" --list diff
  ) else (
    git --no-pager diff --name-status origin/%BRANCH% HEAD
  )
  echo.
)
if not "%CHANGES%"=="0" (
  echo 未提交的文件：
  if defined PY (
    "%PY%" "%API_PUSH%" "%CD%" --list status
  ) else (
    git status --short
  )
  echo.
)

if /i "%~1"=="--check" (
  echo [CHECK] 只检查不推送。去掉 --check 双击即完成提交＋推送。
  goto done
)

rem ---------- 3. 提交 ----------
if not "%CHANGES%"=="0" (
  set "MSG=%~1"
  if /i "!MSG!"=="--yes" set "MSG="
  if "!MSG!"=="" set "MSG=一键同步"
  if /i not "%~1"=="--yes" if /i not "%~2"=="--yes" (
    echo 按任意键开始提交并推送（要取消请直接关窗口）...
    pause >nul
  )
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
set "FF=0"
if defined REMOTE_SHA (
  git merge-base --is-ancestor !REMOTE_SHA! HEAD >nul 2>nul
  if not errorlevel 1 set "FF=1"
)

set "PUSHED=0"
if "%FF%"=="1" (
  echo 推送到 GitHub ...
  echo   这台机器连 GitHub 慢，卡一两分钟属正常，别关窗口。
  git -c credential.interactive=false push origin %BRANCH%
  if not errorlevel 1 set "PUSHED=1"
  if "!PUSHED!"=="0" echo   git push 没成功，改用 GitHub API 推送 ...
) else (
  echo 远端有本地没有的提交（历史分叉），改用 GitHub API 推送 ...
)

if "%PUSHED%"=="1" goto verify

rem ---------- 4b. API 兜底 ----------
if not defined PY (
  echo [FAIL] 找不到 python，无法用 API 兜底推送。
  echo        请在能联网的终端手动执行：git push origin %BRANCH%
  goto fail
)
if not exist "%API_PUSH%" (
  echo [FAIL] 找不到推送脚本：
  echo        %API_PUSH%
  goto fail
)
echo 用 GitHub API 推送 ...
"%PY%" "%API_PUSH%" "%CD%" --align
if errorlevel 1 (
  echo [FAIL] API 推送失败，请检查 GitHub 凭据（控制面板 - 凭据管理器 - windows 凭据 - github.com）。
  goto fail
)

rem ---------- 5. 核对 ----------
:verify
echo.
echo 核对远端 ...
git -c credential.interactive=false fetch origin %BRANCH% >nul 2>nul
set "NOW_SHA="
for /f %%i in ('git rev-parse -q --verify origin/%BRANCH% 2^>nul') do set "NOW_SHA=%%i"
if not defined NOW_SHA (
  echo [OK] 推送完成（远端暂时问不到，稍后再双击一次即可核对）。
  goto pages
)
if "!NOW_SHA!"=="!HEAD_SHA!" (
  echo [OK] 同步完成：远端与本地一致（!NOW_SHA:~0,8!）
  goto pages
)
git diff --quiet origin/%BRANCH% HEAD >nul 2>nul
if errorlevel 1 (
  echo [WARN] 远端 !NOW_SHA:~0,8! 与本地 %HEAD_SHA:~0,8! 内容有差异，请再运行一次。
  goto fail
)
echo [OK] 内容已同步（提交号不同：远端 !NOW_SHA:~0,8!），再双击一次即可对齐历史。

:pages
echo.
echo GitHub Pages 约 60-90 秒后生效：https://tjuchq.github.io/Wrinh/
echo 手机上看没变化，请按 Ctrl+Shift+R 强刷，或在地址后加 ?v=数字 绕开缓存。
goto done

:fail
echo.
pause
exit /b 1

:done
echo.
pause
exit /b 0

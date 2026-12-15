"""用 GitHub Git Data API 把本地 HEAD 推到远端（git push 走不通 / 历史分叉时的兜底）

用法：
    python tools/push_api.py [项目路径] [--align]
    python tools/push_api.py [项目路径] --list status|diff

抄自三百首项目同名脚本（tjuchq/GF300 在用）。2026-12-15 移植到押韵项目时改四处：
  1. 仓库换成 tjuchq/Wrinh，根目录可用环境变量 YAYUN_ROOT 覆盖；
  2. 走网络的 git 命令统一加 -c credential.interactive=false —— 这台机器上 GCM 一旦
     尝试交互就挂住，加了它直接吃凭据管理器里那份 PAT；
  3. 凭据仍优先 git credential-manager get（git credential fill 会挂）；
  4. 对齐走 git fetch（同样要带 credential.interactive=false），线上内容一致时把本地
     main 软重置到线上提交，之后 git push 又是快进。

与旧版的区别（2026-11-15 重写）：
  1. 上传的是 **git 对象里的字节**（`git cat-file blob <sha>`），不是工作区文件。
     旧版直接读工作区，CRLF 被打包进远端，导致远端 tree 与本地永远差一个换行，
     `git diff origin/main HEAD` 显示"每个文件全改"。
  2. 用 `git ls-tree -r HEAD` 生成**完整 tree**（不再基于远端 tree 打补丁），
     远端多出来的旧文件会自动消失。
  3. 远端已有同 sha 的 blob 直接复用，不重复上传；内容一致时 tree 也会一致，
     本地历史可安全对齐回远端。

注意：HTTP 用 curl 而不是 urllib——同一台机器上 urllib 的 POST 会被服务端回 500，
curl 正常（2026-11-04 实测）。
"""
import subprocess, json, base64, sys, os, tempfile, time

def _init_console():
    """把 stdout 固定成控制台代码页，避免 python 用 UTF-8 输出、cmd 按 GBK 显示成乱码"""
    try:
        import ctypes
        cp = ctypes.windll.kernel32.GetConsoleOutputCP()
    except Exception:
        cp = 0
    enc = 'utf-8' if cp == 65001 else 'gbk'
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding=enc, errors='replace')
        except Exception:
            pass


_init_console()

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
ALIGN = '--align' in sys.argv
ROOT = ARGS[0] if ARGS else os.environ.get('YAYUN_ROOT', r'D:\本科文件\新资料\押韵开发')
API = "https://api.github.com"
REPO = "tjuchq/Wrinh"
BRANCH = "main"
NO_PROMPT = ["-c", "credential.interactive=false"]


def git(*args, binary=False):
    r = subprocess.run(["git"] + list(args), cwd=ROOT, capture_output=True)
    if r.returncode != 0:
        raise SystemExit("git %s 失败：%s" % (" ".join(args),
                                              r.stderr.decode("utf-8", "replace")[:400]))
    return r.stdout if binary else r.stdout.decode("utf-8", "replace").strip()


def cred():
    """读 GitHub 凭据。

    2026-11-28 实测：`git credential fill` 在这台机器上会挂住（GCM 走 fill 协议时
    迟迟不返回，20 秒无输出），而直接调 `git credential-manager get` 立刻返回。
    所以先试后者，再回落 fill。
    """
    for args in (["git", "credential-manager", "get"], ["git"] + NO_PROMPT + ["credential", "fill"]):
        try:
            r = subprocess.run(args,
                               input="protocol=https\nhost=github.com\n\n",
                               capture_output=True, text=True, encoding="utf-8",
                               errors="replace", cwd=ROOT, timeout=25)
        except Exception:
            continue
        for line in r.stdout.splitlines():
            if line.startswith("password="):
                return line[9:]
    raise SystemExit("读不到 GitHub 凭据（凭据管理器里没有 github.com 条目？）")


_TOK = None


def token():
    global _TOK
    if _TOK is None:
        _TOK = cred()
    return _TOK


def call(method, path, body=None):
    args = ["curl", "-sS", "-X", method, API + path,
            "-H", "Authorization: Bearer " + token(),
            "-H", "Accept: application/vnd.github+json",
            "-H", "User-Agent: wb-push",
            "-H", "Content-Type: application/json",
            "--max-time", "90",
            "-w", "\n%{http_code}"]
    tmpname = None
    if body is not None:
        fd, tmpname = tempfile.mkstemp(suffix=".json")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(body, f)
        args += ["--data-binary", "@" + tmpname]
    try:
        out = subprocess.run(args, capture_output=True, text=True,
                             encoding="utf-8", errors="replace").stdout
    finally:
        if tmpname and os.path.exists(tmpname):
            os.unlink(tmpname)
    if "\n" not in out:
        raise SystemExit("curl 异常输出：" + out[:200])
    payload, code = out.rsplit("\n", 1)
    if not code.startswith("2"):
        raise SystemExit("%s %s -> HTTP %s\n%s" % (method, path, code, payload[:400]))
    return json.loads(payload) if payload.strip() else {}


def call_retry(method, path, body=None, tries=5):
    """代理偶发 502/500，重试即可（2026-11-04 实测三次里有一次失败）"""
    last = None
    for i in range(tries):
        try:
            return call(method, path, body)
        except SystemExit as e:
            last = e
            if "HTTP 5" not in str(e) and "HTTP 4" not in str(e):
                raise
            time.sleep(1.5 * (i + 1))
    raise last


def main():
    head = git("rev-parse", "HEAD")
    msg = git("log", "-1", "--pretty=%s") or "同步"
    local_tree = git("rev-parse", "HEAD^{tree}")

    ref = call("GET", "/repos/%s/git/ref/heads/%s" % (REPO, BRANCH))
    remote_head = ref["object"]["sha"]
    remote_tree = call("GET", "/repos/%s/git/commits/%s" % (REPO, remote_head))["tree"]["sha"]
    print("远端 %s  tree %s" % (remote_head[:8], remote_tree[:8]))
    print("本地 %s  tree %s" % (head[:8], local_tree[:8]))

    if remote_tree == local_tree:
        print("内容完全一致，无需推送。")
        align(remote_head, local_tree)
        return 0

    # 远端现有文件（path -> sha），用于复用未改动的 blob
    seen = {}
    page = call("GET", "/repos/%s/git/trees/%s?recursive=1" % (REPO, remote_tree))
    while True:
        for e in page.get("tree", []):
            if e["type"] == "blob":
                seen[e["path"]] = e["sha"]
        if not page.get("truncated"):
            break
        page = call("GET", "/repos/%s/git/trees/%s?recursive=1" % (REPO, remote_tree))

    raw = git("ls-tree", "-r", "-z", "HEAD", binary=True).split(b"\0")
    tree, upload, reuse = [], 0, 0
    for rec in raw:
        if not rec.strip():
            continue
        meta, path = rec.split(b"\t", 1)
        mode, typ, sha = meta.decode().split()
        path = path.decode("utf-8", "replace")
        if typ != "blob":                       # 子模块之类，跳过
            continue
        if seen.get(path) == sha:
            reuse += 1
        else:
            content = git("cat-file", "blob", sha, binary=True)
            blob = call_retry("POST", "/repos/%s/git/blobs" % REPO, {
                "content": base64.b64encode(content).decode(), "encoding": "base64"})
            sha = blob["sha"]
            upload += 1
            print("  上传 %-28s %6d B  %s" % (path, len(content), sha[:8]))
        tree.append({"path": path, "mode": mode, "type": "blob", "sha": sha})
    print("文件 %d 个：复用 %d，上传 %d" % (len(tree), reuse, upload))

    # 不带 base_tree：生成完整 tree，远端多余文件自动消失
    new_tree = call_retry("POST", "/repos/%s/git/trees" % REPO, {"tree": tree})
    print("新 tree %s（本地 %s）" % (new_tree["sha"][:8], local_tree[:8]))
    if new_tree["sha"] != local_tree:
        print("注意：远端生成的 tree 与本地不同（可能含子模块/特殊模式），内容按上传结果为准。")

    body = {"message": msg, "tree": new_tree["sha"], "parents": [remote_head]}
    who = local_identity()
    if who:
        body["author"] = who
    commit = call_retry("POST", "/repos/%s/git/commits" % REPO, body)
    call_retry("PATCH", "/repos/%s/git/refs/heads/%s" % (REPO, BRANCH),
               {"sha": commit["sha"]})
    print("已推送 %s  「%s」" % (commit["sha"][:8], msg[:40]))
    align(commit["sha"], local_tree)
    return 0


def fetch_remote():
    """拉回线上引用。

    必须带 -c credential.interactive=false：这台机器上 git 一旦让 GCM 走交互就会挂住
    （2026-12-15 实测 fetch 无该参数 180 秒无输出，加了秒回）。
    """
    try:
        r = subprocess.run(["git"] + NO_PROMPT + ["fetch", "origin", BRANCH],
                           cwd=ROOT, capture_output=True, timeout=180)
    except subprocess.TimeoutExpired:
        return False
    return r.returncode == 0


def local_identity():
    def cfg(key):
        r = subprocess.run(["git", "config", "--get", key], cwd=ROOT, capture_output=True)
        return r.stdout.decode("utf-8", "replace").strip()
    name, email = cfg("user.name"), cfg("user.email")
    if not name or not email:
        return None
    date = git("log", "-1", "--pretty=%cI")
    return {"name": name, "email": email, "date": date} if date else None


def align(remote_sha, local_tree):
    """把本地 main 与 origin-main 对齐到线上，文件内容一字不改。"""
    if not fetch_remote():
        print("origin/%s 引用未更新（fetch 失败），下次运行会自动重试。" % BRANCH)
        return
    if git("rev-parse", "HEAD") == remote_sha:
        return
    if git("rev-parse", "HEAD^{tree}") != git("rev-parse", "%s^{tree}" % remote_sha):
        print("本地与线上内容仍有差异，未对齐历史。")
        return
    if ALIGN:
        git("reset", "--soft", remote_sha)
        print("本地历史已对齐到线上 %s（文件内容一字未改）" % remote_sha[:8])
    else:
        print("本地与线上内容一致（提交历史不同，加 --align 可对齐）")


def show_list(kind):
    """给 BAT 用：打印 git 的改动清单（git 吐 UTF-8，这里按控制台编码输出）"""
    args = ["git", "diff", "--name-status", "origin/" + BRANCH, "HEAD"]
    if kind != 'diff':
        args = ["git", "status", "--short"]
    out = subprocess.run(args, cwd=ROOT, capture_output=True).stdout.decode("utf-8", "replace").rstrip()
    print(out if out.strip() else "（无）")


if __name__ == "__main__":
    if '--list' in sys.argv:
        i = sys.argv.index('--list')
        show_list(sys.argv[i + 1] if i + 1 < len(sys.argv) else 'status')
        sys.exit(0)
    sys.exit(main())

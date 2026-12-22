#!/bin/zsh
# Keep this Terminal window open while using the local game.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

if ! command -v node >/dev/null 2>&1; then
  print '需要 Node.js 24 或更高版本。请安装后重新运行。'
  read '?按回车关闭窗口…'
  exit 1
fi

# 注意：zsh 内置 $HOST 变量默认为本机主机名，不能用 ${HOST:-0.0.0.0}，改用 BIND_HOST
BIND_HOST="${BIND_HOST:-0.0.0.0}"
PORT="${PORT:-8767}"

print "电脑访问地址：http://127.0.0.1:${PORT}"
print '请保持此终端窗口开启；关闭窗口或按 Ctrl+C 会停止本机服务。'
print '（服务就绪后将自动在浏览器打开游戏页面）'

(
  for _ in {1..75}; do
    if curl -sf --noproxy '*' "http://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1; then
      open "http://127.0.0.1:${PORT}"
      exit 0
    fi
    sleep 0.2
  done
) &

BIND_HOST="$BIND_HOST" PORT="$PORT" node server/start.cjs
result=$?

if [[ $result -ne 0 ]]; then
  print '启动未完成。请查看上方错误信息，确认 Node 版本和端口状态。'
  read '?按回车关闭窗口…'
fi
exit $result

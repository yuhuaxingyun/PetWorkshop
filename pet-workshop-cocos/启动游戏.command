#!/bin/zsh
# Keep this Terminal window open while using the local game.
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  print '需要 Node.js 24 或更高版本。请安装后重新运行。'
  read '?按回车关闭窗口…'
  exit 1
fi

print '构建 web-mobile 后访问 http://127.0.0.1:8765/play/'
print '请保持此终端窗口开启；关闭窗口或按 Ctrl+C 会停止本机服务。'
print '如果端口已被占用，请直接打开上面的地址。'
node server/start.cjs
result=$?

if [[ $result -ne 0 ]]; then
  print '启动未完成。请查看上方错误信息，确认 Node 版本和端口状态。'
  read '?按回车关闭窗口…'
fi
exit $result

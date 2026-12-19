#!/bin/sh
set -e

# 容器默认以 root 启动：
# 1. 修正挂载数据目录权限；
# 2. 尝试降权为 node 运行；
# 3. 如果挂了 Docker socket 但 node 用户读不到，尝试用 socket 所属组的权限运行；
# 4. 如果挂载源码/镜像文件权限导致 node 读不到应用，自动回退 root 启动，
#    避免容器因 EACCES 无限重启。
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR/uploads"
  chmod -R a+rX /app/server /app/web 2>/dev/null || true

  data_ok=0
  if chown -R node:node "$DATA_DIR" 2>/dev/null; then
    data_ok=1
  fi

  if [ "${RUN_AS_NODE:-1}" = "1" ] && [ "$data_ok" = "1" ]; then
    if su-exec node node -e "const fs=require('node:fs');fs.accessSync('/app/server/package.json',fs.constants.R_OK);require('/app/server/node_modules/express')" 2>/dev/null; then
      # Docker socket 可访问性：默认 /var/run/docker.sock，或 DOCKER_HOST=unix:///path
      docker_sock="/var/run/docker.sock"
      case "${DOCKER_HOST:-}" in
        unix://*) docker_sock="${DOCKER_HOST#unix://}" ;;
      esac
      run_as="node"
      if [ -S "$docker_sock" ]; then
        if ! su-exec node node -e "const fs=require('node:fs');fs.accessSync(process.argv[1],fs.constants.R_OK|fs.constants.W_OK)" "$docker_sock" 2>/dev/null; then
          sock_gid=$(stat -c %g "$docker_sock" 2>/dev/null || echo "")
          if [ -n "$sock_gid" ] && su-exec "node:$sock_gid" node -e "const fs=require('node:fs');fs.accessSync(process.argv[1],fs.constants.R_OK|fs.constants.W_OK)" "$docker_sock" 2>/dev/null; then
            run_as="node:$sock_gid"
            echo "[navhub] Docker socket 使用组 $sock_gid 访问"
          else
            echo "[navhub] 警告：node 用户无法访问 Docker socket（$docker_sock），回退为 root 运行以便服务发现识别容器。"
            exec "$@"
          fi
        fi
      fi
      exec su-exec "$run_as" "$@"
    fi
  fi

  echo "[navhub] 警告：无法以 node 用户读取应用文件或数据目录，回退为 root 运行。"
  echo "[navhub] 可设置 RUN_AS_NODE=0 直接使用 root；修复目录权限后可改回 1。"
fi

exec "$@"

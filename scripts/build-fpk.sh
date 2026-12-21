#!/bin/bash
# 把 NavHub 打包成飞牛 fnOS Native 应用包（.fpk，使用应用商店 nodejs_v22 运行时）
# 用法：
#   bash scripts/build-fpk.sh                                         # 签名打包（使用已导入的开发者证书）
#   bash scripts/build-fpk.sh --key ./developer.key --cert ./developer.crt  # 指定签名材料
#   bash scripts/build-fpk.sh --nosign                                # 本地调试，不打签名
# 环境变量：FNPACK、FNPACK_KEY、FNPACK_CERT
set -euo pipefail

ORIG_PWD="$PWD"
KEY="${FNPACK_KEY:-}"
CERT="${FNPACK_CERT:-}"
NOSIGN=0

abspath() {
  case "$1" in
    /*|[A-Za-z]:[\\/]*) printf '%s\n' "$1" ;;
    *) printf '%s/%s\n' "$ORIG_PWD" "$1" ;;
  esac
}

while [ $# -gt 0 ]; do
  case "$1" in
    --nosign|--no-sign) NOSIGN=1 ;;
    --key)
      [ $# -ge 2 ] || { echo "--key 需要文件路径" >&2; exit 1; }
      KEY="$2"; shift ;;
    --key=*) KEY="${1#*=}" ;;
    --cert)
      [ $# -ge 2 ] || { echo "--cert 需要文件路径" >&2; exit 1; }
      CERT="$2"; shift ;;
    --cert=*) CERT="${1#*=}" ;;
    -h|--help)
      sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    *) echo "未知参数：$1（--help 查看用法）" >&2; exit 1 ;;
  esac
  shift
done

if [ "$NOSIGN" = "1" ] && { [ -n "$KEY" ] || [ -n "$CERT" ]; }; then
  echo "--nosign 不能与 --key/--cert 同时使用" >&2
  exit 1
fi
if { [ -n "$KEY" ] && [ -z "$CERT" ]; } || { [ -z "$KEY" ] && [ -n "$CERT" ]; }; then
  echo "--key 和 --cert 需要同时提供" >&2
  exit 1
fi
if [ -n "$KEY" ]; then
  KEY="$(abspath "$KEY")"
  CERT="$(abspath "$CERT")"
  [ -f "$KEY" ] || { echo "找不到私钥文件：$KEY" >&2; exit 1; }
  [ -f "$CERT" ] || { echo "找不到证书文件：$CERT" >&2; exit 1; }
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

FNPACK="${FNPACK:-}"
if [ -z "$FNPACK" ]; then
  if [ -x ".tools/fnpack.exe" ]; then
    FNPACK=".tools/fnpack.exe"
  elif command -v fnpack >/dev/null 2>&1; then
    FNPACK="fnpack"
  else
    echo "未找到 fnpack，请先下载 1.3.4 到 .tools/fnpack.exe 或加入 PATH" >&2
    exit 1
  fi
fi

echo "[1/4] 构建前端"
(cd web && pnpm build)

echo "[2/4] 准备服务端文件与生产依赖"
rm -rf fnos/app/server fnos/app/web
mkdir -p fnos/app/server fnos/app/web
cp server/index.js server/db.js server/auth.js server/monitor.js \
   server/weather.js server/system.js server/discovery.js server/package.json \
   fnos/app/server/
(
  cd fnos/app/server
  npm install --omit=dev --no-audit --no-fund --no-package-lock --ignore-scripts \
    --registry="${NPM_REGISTRY:-https://registry.npmmirror.com}" >/dev/null
)

echo "[3/4] 复制前端产物与许可证"
cp -r web/dist fnos/app/web/dist
cp LICENSE fnos/LICENSE

echo "[4/4] 打 fpk"
if [ "$NOSIGN" = "1" ]; then
  echo "模式：无签名（仅用于本地调试）"
  "$FNPACK" build -d fnos --nosign
elif [ -n "$KEY" ]; then
  echo "模式：证书签名（--key / --cert）"
  "$FNPACK" build -d fnos --key "$KEY" --cert "$CERT"
else
  echo "模式：证书签名（使用 fnpack 已导入的开发者证书）"
  "$FNPACK" build -d fnos
fi

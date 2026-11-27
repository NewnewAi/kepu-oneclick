#!/bin/bash
# 在国内 GPU 云机（矩池云 / AutoDL 等，Ubuntu 22.04）上一键装好渲染环境。只用国内能访问的源。
#   bash scripts/cloud_setup.sh            # 渲染 + 配音（Edge TTS）+ 工作台
# 日志看 setup.log。重复跑是安全的（装过的会跳过）。
set -e
R=$(cd "$(dirname "$0")/.." && pwd); cd "$R"
log() { echo "[$(date +%H:%M:%S)] $*"; }
PIPI="-i https://mirrors.aliyun.com/pypi/simple/ --trusted-host mirrors.aliyun.com"

log "1/5 系统包：ffmpeg + 无头浏览器需要的库"
if ! command -v ffmpeg >/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq || true
fi
# 逐个装：有的镜像（开发分支 / 带 NVIDIA 驱动包）个别库会冲突，比如 libgbm1，跳过不影响无头浏览器
for p in ffmpeg python3-pip libnss3 libgbm1 libasound2 libatk1.0-0 libatk-bridge2.0-0 libcups2 libxkbcommon0 \
         libxcomposite1 libxdamage1 libxrandr2 libpango-1.0-0 libcairo2; do
  dpkg -s $p >/dev/null 2>&1 || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq $p >/dev/null 2>&1 || log "  跳过 $p（装不上）"
done
ffmpeg -hide_banner -filters 2>/dev/null | grep -q xstack && log "  ffmpeg OK"

log "2/5 Python 依赖"
python3 -c "import edge_tts, numpy, fontTools" 2>/dev/null || python3 -m pip install -q $PIPI -r requirements.txt

log "3/5 Node 依赖（npmmirror）"
npm config set registry https://registry.npmmirror.com >/dev/null
(cd engine && [ -d node_modules/remotion ] || npm install --no-audit --no-fund --loglevel=error)

log "4/5 渲染用浏览器"
(cd engine && npx remotion browser ensure >/dev/null && log "  浏览器 OK")

log "5/5 字体 + 配乐曲库"
python3 scripts/setup_assets.py | tail -8

log "完成。试跑：python3 make.py examples/gpu-ai-studio   工作台：node platform/server.mjs"

#!/bin/bash
# 一键出片：./make.sh <项目目录> [studio|archive|theater]
# 实际逻辑在 make.py（Windows 直接用 python make.py <项目目录> --style studio）
R=$(cd "$(dirname "$0")" && pwd)
exec python3 "$R/make.py" "$1" ${2:+--style "$2"}

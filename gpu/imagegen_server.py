#!/usr/bin/env python3
"""在自己的显卡机器上起一个生图服务，给 scripts/gen_image.py 的 http provider 用。
  pip install diffusers transformers accelerate sentencepiece torch
  python imagegen_server.py --model black-forest-labs/FLUX.1-schnell --port 7860
  （国内机器：export HF_ENDPOINT=https://hf-mirror.com，或者先用 ModelScope 下到本地目录再 --model 本地路径）
POST /gen  {"prompt": "...", "width": 1920, "height": 1080, "seed": 7}  → 返回 PNG
注意：这个服务没有鉴权，只在内网或 SSH 隧道里用（ssh -L 7860:localhost:7860 ...）。
"""
import argparse, io, json
from http.server import BaseHTTPRequestHandler, HTTPServer
import torch
from diffusers import AutoPipelineForText2Image

ap = argparse.ArgumentParser(); ap.add_argument('--model', default='black-forest-labs/FLUX.1-schnell')
ap.add_argument('--port', type=int, default=7860); ap.add_argument('--steps', type=int, default=4)
A = ap.parse_args()
pipe = AutoPipelineForText2Image.from_pretrained(A.model, torch_dtype=torch.bfloat16).to('cuda')

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        w = min(2048, int(b.get('width', 1920)) // 16 * 16); h = min(2048, int(b.get('height', 1080)) // 16 * 16)
        img = pipe(b['prompt'], width=w, height=h, num_inference_steps=A.steps, guidance_scale=0.0,
                   generator=torch.Generator('cuda').manual_seed(int(b.get('seed', 7)))).images[0]
        buf = io.BytesIO(); img.save(buf, 'PNG')
        self.send_response(200); self.send_header('Content-Type', 'image/png'); self.end_headers(); self.wfile.write(buf.getvalue())

print(f'生图服务 :{A.port}  模型 {A.model}')
HTTPServer(('127.0.0.1', A.port), H).serve_forever()

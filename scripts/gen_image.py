#!/usr/bin/env python3
"""AI 生图（可插拔）。真实图库找不到、或者需要"示意图/场景图"时才用；事实类画面优先用真实照片。

选 provider（环境变量 KEPU_IMG_PROVIDER）：
  pollinations  免费在线接口（默认），不用显卡；免费档宽度约 1024、会限流，水印已自动裁掉。设置 POLLINATIONS_KEY 更稳
  http          自己的 GPU 机器：跑 gpu/imagegen_server.py（FLUX.1-schnell / Z-Image），
                设置 KEPU_IMG_URL=http://<机器>:7860/gen
  openai        任意 OpenAI 兼容的 images 接口：KEPU_IMG_URL=<base>/v1/images/generations，KEPU_IMG_KEY=<key>，KEPU_IMG_MODEL=<模型名>
                国内可用火山方舟的豆包 Seedream（OpenAI 兼容格式，未实测）：
                KEPU_IMG_URL=https://ark.cn-beijing.volces.com/api/v3/images/generations，KEPU_IMG_MODEL=<方舟里的模型 ID>

  gen_image.py "<英文提示词>" out.png [w h]
"""
import base64, json, os, sys, time, urllib.parse, urllib.request


def _post(url, body, headers=None):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', **(headers or {})})
    with urllib.request.urlopen(req, timeout=300) as r:
        return r.read(), r.headers.get('Content-Type', '')


def generate(prompt, out, w=1920, h=1080, seed=7):
    pv = os.environ.get('KEPU_IMG_PROVIDER', 'pollinations')
    if pv == 'pollinations':
        # 免费档：宽度上限约 1024，而且右下角会加 pollinations 水印（nologo 不再生效）。
        # 办法：按比例缩到 1024 宽、多要 9% 高度，下载后裁掉底部那条（水印在里面）。
        k = min(1.0, 1024 / w); w2, h2 = int(w * k), int(h * k * 1.09)
        q = {'width': w2, 'height': h2, 'seed': seed, 'nologo': 'true'}
        url = 'https://image.pollinations.ai/prompt/' + urllib.parse.quote(prompt) + '?' + urllib.parse.urlencode(q)
        hd = {'User-Agent': 'kepu-oneclick/0.1'}
        if os.environ.get('POLLINATIONS_KEY'):
            hd['Authorization'] = 'Bearer ' + os.environ['POLLINATIONS_KEY']
        for k in range(6):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers=hd), timeout=180) as r:
                    data = r.read()
                if data[:1] in (b'\xff', b'\x89'):
                    raw = out + '.dl'
                    open(raw, 'wb').write(data)
                    import subprocess
                    subprocess.run([os.environ.get('FFMPEG', 'ffmpeg'), '-v', 'error', '-y', '-i', raw, '-vf', 'crop=iw:ih/1.09:0:0', out], check=True)
                    os.remove(raw); return out
            except Exception as e:
                print('  生图重试', k + 1, e)
            time.sleep(8 * (k + 1))
        sys.exit('pollinations 一直限流：换 http（自己的显卡）或设置 POLLINATIONS_KEY')
    if pv == 'http':
        data, ct = _post(os.environ['KEPU_IMG_URL'], {'prompt': prompt, 'width': w, 'height': h, 'seed': seed})
        open(out, 'wb').write(data); return out
    if pv == 'openai':
        data, _ = _post(os.environ['KEPU_IMG_URL'], {'model': os.environ.get('KEPU_IMG_MODEL', ''), 'prompt': prompt,
                                                     'size': f'{w}x{h}', 'response_format': 'b64_json'},
                        {'Authorization': 'Bearer ' + os.environ.get('KEPU_IMG_KEY', '')})
        open(out, 'wb').write(base64.b64decode(json.loads(data)['data'][0]['b64_json'])); return out
    sys.exit(f'未知 provider：{pv}')


if __name__ == '__main__':
    a = sys.argv[1:]
    generate(a[0], a[1], *(int(x) for x in a[2:4]))
    print('→', a[1])

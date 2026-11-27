#!/usr/bin/env python3
"""配音：按 storyboard 的每一拍（beat.say）合成语音，同时拿到逐词时间。

  voice.py <项目目录> [--force]
引擎在分镜里选："voice": {"engine": "edge" | "elevenlabs", "name": …}
输出 build/public/voice/b01.mp3 … 和 build/voice.json（每拍时长 + 逐词 [起点秒, 时长, 文字, 字符位置]）。

edge（默认）：微软 Edge 在线 TTS，免费、带逐词时间；文本会发到微软服务器，商用请换授权音色或真人。
elevenlabs：ElevenLabs 付费 TTS，音色更自然、带逐字时间。需要环境变量 ELEVENLABS_API_KEY（只放环境变量，别写进分镜或仓库）。
  "voice": {"engine": "elevenlabs", "name": "<voice_id>", "model": "eleven_multilingual_v2", "speed": 1.0,
            "stability": 0.5, "similarity": 0.75, "style": 0}
  name 是 ElevenLabs 后台的 voice_id（音色库里点 ID 复制）；不写用 ELEVENLABS_VOICE_ID 环境变量。
  想让所有项目默认都用 ElevenLabs：设环境变量 KEPU_VOICE_ENGINE=elevenlabs 和 ELEVENLABS_VOICE_ID，分镜里不用写 voice。
  每拍的 rate（如 "+10%"）会换算成 speed，范围 0.7–1.2。按字符计费，改稿只重配改过的拍。
只重配改过的句子：文本没变的拍会跳过（按文本 hash 缓存）。
"""
import asyncio, base64, hashlib, json, os, subprocess, sys, urllib.error, urllib.request

FFPROBE = os.environ.get('FFPROBE', 'ffprobe')


def dur(p):
    return float(subprocess.run([FFPROBE, '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p],
                                capture_output=True, text=True).stdout.strip())


def locate(text, words):
    """把 TTS 返回的词对回原文字符位置（关键词触发动效要用）。"""
    cur = 0; out = []
    for off, d, w in words:
        i = text.find(w, cur)
        if i < 0:  # TTS 可能把 26.2% 读成别的写法，找不到就沿用当前位置
            i = cur
        out.append([round(off, 3), round(d, 3), w, i]); cur = i + len(w) if i >= cur else cur
    return out


async def edge_one(text, voice, rate, pitch, out):
    import edge_tts
    c = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary='WordBoundary', proxy=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy'))
    words = []
    with open(out, 'wb') as f:
        async for ch in c.stream():
            if ch['type'] == 'audio':
                f.write(ch['data'])
            elif ch['type'] == 'WordBoundary':
                words.append((ch['offset'] / 1e7, ch['duration'] / 1e7, ch['text']))
    return words


def eleven_one(text, v, rate, out):
    """ElevenLabs with-timestamps：返回逐字时间，每个字当一个"词"。"""
    key = os.environ.get('ELEVENLABS_API_KEY')
    if not key:
        sys.exit('✗ 用 elevenlabs 配音要先设环境变量 ELEVENLABS_API_KEY')
    vid = v.get('name') or ''
    if not vid or vid.startswith('zh-'):  # 分镜里是 Edge 音色名（如 zh-CN-YunxiNeural）时改用环境变量里的音色
        vid = os.environ.get('ELEVENLABS_VOICE_ID', '')
    if not vid:
        sys.exit('✗ elevenlabs 需要 voice.name = ElevenLabs 的 voice_id（或设 ELEVENLABS_VOICE_ID）')
    try:
        pct = float(str(rate).strip().rstrip('%') or 0)
    except ValueError:
        pct = 0
    speed = max(0.7, min(1.2, float(v.get('speed', 1.0)) * (1 + pct / 100)))
    body = {'text': text, 'model_id': v.get('model', 'eleven_multilingual_v2'),
            'voice_settings': {'stability': v.get('stability', 0.5), 'similarity_boost': v.get('similarity', 0.75),
                               'style': v.get('style', 0), 'use_speaker_boost': True, 'speed': speed}}
    if v.get('lang'):
        body['language_code'] = v['lang']
    req = urllib.request.Request(
        f'https://api.elevenlabs.io/v1/text-to-speech/{vid}/with-timestamps?output_format=mp3_44100_128',
        data=json.dumps(body).encode(), headers={'xi-api-key': key, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            j = json.load(r)
    except urllib.error.HTTPError as e:
        msg = e.read().decode('utf8', 'replace')[:300]
        if e.code in (401, 403):
            sys.exit(f'✗ ElevenLabs 拒绝（{e.code}）：key 不对或额度用完。{msg}')
        raise RuntimeError(f'HTTP {e.code} {msg}')
    open(out, 'wb').write(base64.b64decode(j['audio_base64']))
    a = j.get('alignment') or j.get('normalized_alignment') or {}
    st, en = a.get('character_start_times_seconds', []), a.get('character_end_times_seconds', [])
    return [(t0, max(0.0, t1 - t0), c) for c, t0, t1 in zip(a.get('characters', []), st, en) if c.strip()]


def main():
    proj = sys.argv[1]; force = '--force' in sys.argv
    sb = json.load(open(os.path.join(proj, 'storyboard.json'), encoding='utf8'))
    vdir = os.path.join(proj, 'build', 'public', 'voice'); os.makedirs(vdir, exist_ok=True)
    vj = os.path.join(proj, 'build', 'voice.json')
    cache = json.load(open(vj, encoding='utf8')) if os.path.exists(vj) and not force else {}
    v = sb.get('voice', {}); eng = v.get('engine') or os.environ.get('KEPU_VOICE_ENGINE', 'edge')
    if eng not in ('edge', 'elevenlabs'):
        sys.exit(f'✗ voice.engine 只支持 edge / elevenlabs，收到 {eng}')
    voice = v.get('name', 'zh-CN-YunxiNeural' if eng == 'edge' else '')
    beats = sb['beats']

    async def run():
        sem = asyncio.Semaphore(4 if eng == 'edge' else 2)

        async def one(i, b):
            bid = f'b{i + 1:02d}'; rate = b.get('rate', v.get('rate', '+0%')); pitch = b.get('pitch', v.get('pitch', '+0Hz'))
            tag = f"{voice}|{rate}|{pitch}" if eng == 'edge' else \
                f"eleven|{voice}|{os.environ.get('ELEVENLABS_VOICE_ID', '')}|{rate}|{v.get('model')}|{v.get('speed')}|{v.get('stability')}|{v.get('similarity')}|{v.get('style')}|{v.get('lang')}"
            h = hashlib.md5(f"{b['say']}|{tag}".encode()).hexdigest()[:10]
            p = os.path.join(vdir, bid + '.mp3')
            if cache.get(bid, {}).get('hash') == h and os.path.exists(p):
                return
            async with sem:
                for k in range(3):
                    try:
                        if eng == 'edge':
                            words = await edge_one(b['say'], voice, rate, pitch, p)
                        else:
                            words = await asyncio.to_thread(eleven_one, b['say'], v, rate, p)
                        break
                    except Exception as e:
                        print(f'  {bid} 重试 {k + 1}: {e}')
                        await asyncio.sleep(2 * (k + 1))
                else:
                    sys.exit(f'{bid} 配音失败')
            cache[bid] = {'hash': h, 'text': b['say'], 'dur': round(dur(p), 3), 'words': locate(b['say'], words)}
            print(f"  {bid} {cache[bid]['dur']:5.2f}s  {b['say']}")
        await asyncio.gather(*(one(i, b) for i, b in enumerate(beats)))
    asyncio.run(run())
    for k in list(cache):
        if int(k[1:]) > len(beats):
            del cache[k]
    json.dump(cache, open(vj, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    tot = sum(c['dur'] for c in cache.values())
    print(f'配音完成：{len(beats)} 拍，纯语音 {tot:.1f}s，约 {sum(len(b["say"]) for b in beats) / tot:.1f} 字/秒')


if __name__ == '__main__':
    main()

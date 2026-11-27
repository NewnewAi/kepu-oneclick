#!/usr/bin/env python3
"""合成 Kenney 包里没有的三个音效（输出 wav，结果固定，可重复生成）：
  whoosh.wav  转场的"嗖"：带通噪声，中心频率 350→2800Hz 扫上去，0.42s
  impact.wav  章节卡 / 开场大字砸出：120→42Hz 下滑的低音 + 一点噪声起音，0.8s
  thud.wav    印章落下：短促闷响，0.28s
  python3 library/sfx/make_sfx.py
这三个文件由本脚本生成，CC0。
"""
import os, wave
import numpy as np

SR = 44100
OUT = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7)


def bandpass(x, f0, q=1.2):
    """逐样本变化中心频率的二阶带通（RBJ biquad），f0 是和 x 等长的数组"""
    y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.0
    for n in range(len(x)):
        w = 2 * np.pi * f0[n] / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
        b0, b2, a0, a1, a2 = al, -al, 1 + al, -2 * c, 1 - al
        yn = (b0 * x[n] + b2 * x2 - a1 * y1 - a2 * y2) / a0
        x2, x1, y2, y1 = x1, x[n], y1, yn
        y[n] = yn
    return y


def lowpass(x, fc):
    a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = 0.0
    for n in range(len(x)):
        s = (1 - a) * x[n] + a * s; y[n] = s
    return y


def env(n, attack, release):
    t = np.arange(n) / SR; T = n / SR
    up = np.clip(t / attack, 0, 1) ** 2
    down = np.clip((T - t) / release, 0, 1) ** 1.5
    return up * down


def save(name, x, peak_db=-3.0):
    x = x / (np.abs(x).max() + 1e-9) * 10 ** (peak_db / 20)
    fade = int(0.004 * SR); x[-fade:] *= np.linspace(1, 0, fade)
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print('→', name, f'{len(x) / SR:.2f}s')


def whoosh():
    n = int(0.42 * SR)
    f0 = 350 * (2800 / 350) ** (np.linspace(0, 1, n) ** 0.8)
    x = bandpass(rng.standard_normal(n), f0, q=1.4)
    return x * env(n, 0.26, 0.16)


def impact():
    n = int(0.8 * SR); t = np.arange(n) / SR
    f = 42 + 78 * np.exp(-t / 0.09)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.28)
    click = lowpass(rng.standard_normal(n), 1800) * np.exp(-t / 0.018) * 2.2
    return np.tanh(1.6 * (body + click))


def thud():
    n = int(0.28 * SR); t = np.arange(n) / SR
    f = 52 + 60 * np.exp(-t / 0.04)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.07)
    knock = lowpass(rng.standard_normal(n), 900) * np.exp(-t / 0.012) * 3
    return np.tanh(1.4 * (body + knock))


if __name__ == '__main__':
    save('whoosh.wav', whoosh(), -4)
    save('impact.wav', impact(), -2)
    save('thud.wav', thud(), -2)

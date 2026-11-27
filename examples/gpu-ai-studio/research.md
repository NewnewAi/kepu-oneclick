# 研究记录：游戏显卡为什么能跑 AI

选题角度：2012 年 AlexNet 用两块游戏显卡赢下 ImageNet，借这个故事讲清"显卡为什么适合 AI"。
核实日期：2026-11-22。

| 事实 | 来源 | 可信度 | 用了吗 |
|---|---|---|---|
| ILSVRC-2012 AlexNet top-5 测试错误率 15.3%，第二名 26.2% | 论文原文 [Krizhevsky et al. 2012](https://papers.nips.cc/paper/4824-imagenet-classification-with-deep-convolutional-neural-networks.pdf)；[CACM 重印版](https://cacm.acm.org/research/imagenet-classification-with-deep-convolutional-neural-networks) | 一手 | ✓ |
| 训练用两块 GTX 580 3GB，耗时 5–6 天 | 同上论文 | 一手 | ✓ |
| 一块 3GB 显存放不下，网络分成两路各占一块 GPU | 同上论文（第 3.2 节）；结构图 [Commons: AlexNet Original block diagram.svg](https://commons.wikimedia.org/wiki/File:AlexNet_Original_block_diagram.svg) | 一手 | ✓ |
| 约 6000 万参数、65 万个神经元；训练集约 120 万张图、1000 类 | 同上论文摘要 | 一手 | ✓ |
| GTX 580：512 个 CUDA 核心，2010-11-09 发布，建议零售价 $499 | [TechPowerUp GPU Database](https://www.techpowerup.com/gpudb/270/geforce-gtx-580)；[AnandTech 评测](https://www.anandtech.com/show/4008) | 一手/专业库 | ✓ |
| 同年高端桌面 CPU i7-980X 为 6 核 | Intel 产品规格（2010 年 3 月发布） | 一手 | ✓（只作对比标注） |
| Hinton 是论文作者之一、Krizhevsky 的导师；2024 年诺贝尔物理学奖 | 论文署名；NobelPrize.org 2024 物理学奖 | 一手 | ✓ |
| Krizhevsky 在父母家卧室训练的 | 仅见于 HandWiki 等二手转述，没找到本人或作者原始表述 | 存疑 | ✗ 不进稿 |
| "从那以后 AI 几乎都跑在显卡上" | 概括性说法，难以给出可核实的口径 | 存疑 | ✗ 改成"同一种活儿"的机制结论 |

## 比喻是否失真

- "CPU=几位大学教授，显卡=几百个小学生"：对应 CPU 少量复杂核心（乱序执行、大缓存）vs GPU 大量简单核心（SIMT 并行）。
  教授"什么难题都能解"对应通用性，小学生"只会加减乘除"对应单核心能力简单——方向正确，未夸大。
- "打游戏是给几百万像素同时算颜色"：1080p 约 207 万像素，着色计算主体是乘加运算——成立。
- "训练 AI 是把几千万个数反复做乘法和加法"：AlexNet 6000 万参数，前向/反向传播主体是矩阵乘加——成立。

## 图片授权

| 画面 | 文件 | 授权 | 作者 |
|---|---|---|---|
| GTX 580 整卡 | File:EVGAGeforceGTX580.jpg | CC BY-SA 4.0 | TheStriker |
| GTX 580 拆开带芯片 | File:NVIDIA@40nm@Fermi@GF110@GeForce GTX 580…DSC04152 | CC0 | Fritzchens Fritz |
| AlexNet 原论文结构图 | File:AlexNet Original block diagram.svg | CC BY-SA 4.0 | Zhang, Lipton, Li, Smola（《动手学深度学习》） |
| Hinton 2024 诺贝尔讲座 | File:Geoffrey Hinton at the 2024 Nobel Lectures.jpg | CC BY-SA 4.0 | Jay Dixit |

配乐：Mixkit #167 "Brainiac"（Mixkit Free License，可商用免署名；仓库不附带音乐文件，`bgm.py` 现下）。

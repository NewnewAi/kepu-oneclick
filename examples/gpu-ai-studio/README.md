# 示例：游戏显卡为什么能跑 AI

studio 风格的合格示例：所有出片门槛不破例通过。新项目（`scripts/new.py`）就是从这份分镜拷的结构。

- `storyboard.json`：口播稿 + 分镜 + 素材清单
- `research.md`：事实核查表（每个上屏的数字都有来源）
- 成片：见 GitHub Release 附件 `示例_游戏显卡为什么能跑AI.mp4`（视频文件不进仓库）

## 自己复现

```bash
python make.py examples/gpu-ai-studio                     # 素材会重新从 Wikimedia Commons 下载
python make.py examples/gpu-ai-studio --stills 8 24 57    # 只看几帧
```

## 成片授权

成片以 **CC BY-SA 4.0** 发布（用到了 CC BY-SA 的图片，改编作品要用同样的授权）。转载请署名"kepu-oneclick 示例"，并保留下面的素材署名。

- 配乐：仓库曲库，CC0
- 音效：Kenney Interface Sounds（CC0）+ 本仓库合成
- 配音：微软 Edge TTS 合成
- 字体：只渲染在画面里，字体文件不随仓库分发（见主 README）

## 素材署名（15 项，全部来自 Wikimedia Commons）

| key | 文件 | 作者 | 授权 |
|---|---|---|---|
| `gtx580` | [EVGAGeforceGTX580.jpg](https://commons.wikimedia.org/wiki/File:EVGAGeforceGTX580.jpg) | TheStriker | CC BY-SA 4.0 |
| `gtx580chip` | [NVIDIA@40nm@Fermi@GF110@GeForce GTX 580@UA10B338 1041A1 N2Y540.000 GF110-375-A1 DSC04152 (27576804994).jpg](https://commons.wikimedia.org/wiki/File:NVIDIA@40nm@Fermi@GF110@GeForce_GTX_580@UA10B338_1041A1_N2Y540.000_GF110-375-A1_DSC04152_(27576804994).jpg) | Fritzchens Fritz from Berlin | CC0 |
| `alexnet` | [AlexNet Original block diagram.svg](https://commons.wikimedia.org/wiki/File:AlexNet_Original_block_diagram.svg) | Zhang, Aston and Lipton, Zachary C. and Li, Mu and Smola, Alexander J. | CC BY-SA 4.0 |
| `hinton` | [Geoffrey Hinton at the 2024 Nobel Lectures.jpg](https://commons.wikimedia.org/wiki/File:Geoffrey_Hinton_at_the_2024_Nobel_Lectures.jpg) | Jay Dixit | CC BY-SA 4.0 |
| `kcomp` | [K computer S0071267.JPG](https://commons.wikimedia.org/wiki/File:K_computer_S0071267.JPG) | 0-0t | CC BY-SA 3.0 |
| `o_cat` | [Felis catus-cat on snow.jpg](https://commons.wikimedia.org/wiki/File:Felis_catus-cat_on_snow.jpg) | Von.grzanka | CC BY-SA 3.0 |
| `o_dog` | [Dülmen, Hausdülmen, Golden Retriever -- 2022 -- 5945.jpg](https://commons.wikimedia.org/wiki/File:D%C3%BClmen,_Hausd%C3%BClmen,_Golden_Retriever_--_2022_--_5945.jpg) | Dietmar Rabich | CC BY-SA 4.0 |
| `o_mush` | [Fly Agaric mushroom 04.jpg](https://commons.wikimedia.org/wiki/File:Fly_Agaric_mushroom_04.jpg) | Tony Wills | CC BY-SA 3.0 |
| `o_straw` | [Still life with strawberries in a crystal bowl.jpg](https://commons.wikimedia.org/wiki/File:Still_life_with_strawberries_in_a_crystal_bowl.jpg) | W.carter | CC BY-SA 4.0 |
| `o_sun` | [Sunflower head 2015 G1.jpg](https://commons.wikimedia.org/wiki/File:Sunflower_head_2015_G1.jpg) | George Chernilevsky | Public domain |
| `o_bus` | [Superior IHC Loadstar school bus in Rodeberg (Be) (2).jpg](https://commons.wikimedia.org/wiki/File:Superior_IHC_Loadstar_school_bus_in_Rodeberg_(Be)_(2).jpg) | Pierre André Leclercq | CC BY 4.0 |
| `o_guitar` | [Man playing an acoustic brazilian guitar (Violão) on Marco Zero Square, Refice, Pernambuco, Brazil.jpg](https://commons.wikimedia.org/wiki/File:Man_playing_an_acoustic_brazilian_guitar_(Viol%C3%A3o)_on_Marco_Zero_Square,_Refice,_Pernambuco,_Brazil.jpg) | Wilfredor | CC0 |
| `o_cup` | [Gray espresso cup with amaretto.jpg](https://commons.wikimedia.org/wiki/File:Gray_espresso_cup_with_amaretto.jpg) | Friedrich Haag | CC BY-SA 4.0 |
| `v_game` | Red Eclipse 1.5 gameplay（视频片段） | Premitre | CC BY 3.0 |
| `v_build` | RTX4090 build（视频片段） | INVADER PC | CC BY 3.0 |

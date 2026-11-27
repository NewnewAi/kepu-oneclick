#!/usr/bin/env python3
"""建一个新项目骨架：
  python <技能目录>/scripts/new.py <项目目录> "<视频标题>"
项目目录建在用户的工作目录里（比如 ./kepu-projects/why-sky-blue），不要建进技能目录。
生成 storyboard.json（从合格示例拷贝的结构，换成你的内容）和 research.md（事实核查表模板）。
"""
import json, os, sys

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

RESEARCH = """# 事实核查：{title}

每个上屏或进口播的事实一行。可信度：一手（论文 / 官方）、二手（百科 / 媒体转述）、存疑（不进稿）。

| 事实 | 来源 URL | 可信度 | 用在第几拍 |
|---|---|---|---|
| | | | |

## 素材计划（真实画面至少 40% 的镜头）

| 素材 key | 画什么 | 来源（commons / openverse / clip / gen / 用户提供） | 用在第几拍 |
|---|---|---|---|
| | | | |
"""


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    P, title = os.path.abspath(sys.argv[1]), sys.argv[2]
    if os.path.exists(os.path.join(P, 'storyboard.json')):
        sys.exit(f'✗ {P} 已经有 storyboard.json，不覆盖')
    os.makedirs(P, exist_ok=True)
    sb = json.load(open(os.path.join(R, 'examples', 'gpu-ai-studio', 'storyboard.json'), encoding='utf8'))
    sb = {'_说明': '这是合格示例（游戏显卡为什么能跑 AI）的拷贝。保留它的结构和节奏：hero 开场 → 照片 / 图表 / 清单交替 → '
                  '章节卡提问 → end 回顾。把 title、tabs、sources、assets 和每一拍的 say / scene 全部换成你的选题，'
                  '然后用技能目录里的 make.py 加 --stills 先抽帧。字段说明见技能目录 pipeline/场景库.md，门槛见 SKILL.md。',
          **{k: v for k, v in sb.items() if k not in ('title',)}, 'title': title}
    json.dump(sb, open(os.path.join(P, 'storyboard.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    open(os.path.join(P, 'research.md'), 'w', encoding='utf8').write(RESEARCH.format(title=title))
    print(f'✓ 新项目 → {P}')
    py = os.path.basename(sys.executable)
    print('  下一步：1) 查资料填 research.md  2) 改 storyboard.json')
    print(f'          3) {py} "{os.path.join(R, "scripts", "lint.py")}" "{P}"')
    print(f'          4) {py} "{os.path.join(R, "make.py")}" "{P}" --stills 2 6 10')


if __name__ == '__main__':
    main()

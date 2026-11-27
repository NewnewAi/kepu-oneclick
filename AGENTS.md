# 给 AI 编导的入口

完整流程在 **`SKILL.md`**，先读它（Claude Code / 豆包等以技能方式拉取的，直接从 SKILL.md 进入；Codex 等在仓库里工作的，读这里再跳过去）。

在本仓库里工作时：`SKILL.md` 里的 `$K`（技能目录）= 本仓库根目录。项目可以建在仓库外的工作目录，也可以放在 `examples/` 下。

最短路径：
```
python scripts/doctor.py                                  # 1. 体检（第一次用先按 SKILL.md「第一次用」装依赖、字体、曲库）
python scripts/new.py ./kepu-projects/<短名> "<标题>"       # 2. 建项目，然后按 SKILL.md 查资料、写稿、分镜、找素材
python scripts/lint.py ./kepu-projects/<短名>               # 3. 过门槛
python make.py ./kepu-projects/<短名> --stills 2 6 10      # 4. 抽帧审版式
python make.py ./kepu-projects/<短名>                       # 5. 出片 + 自检
```
不要手动拼命令代替 make.py；不要用 waive 绕过 media / bgm / text，除非用户同意；看不了图片就把抽帧和素材总览发给用户确认。

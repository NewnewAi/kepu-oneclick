/**
 * 风格包：同一份分镜，换一个 style 字段就是另一种片子。
 * 每个风格是一套「镜头语法」，不是换个配色：背景、字体、照片怎么放、转场怎么走、字幕长什么样都不同。
 * 想加新风格：复制一份，改 tokens + 这几个开关，在 STYLES 里注册即可。
 */
export type Style = {
  id: string;
  name: string;
  /** 这套风格借的是哪种影像语法（写进 README，给使用者理解风格用） */
  grammar: string;
  bg: string;            // 底色
  bg2: string;           // 卡片/纸张
  ink: string;           // 主文字
  mute: string;          // 次要文字
  accent: string;        // 重点色（数字、圈注、印章）
  accent2: string;       // 第二重点色（对比的另一方）
  palette: string[];     // 章节轮换色（剧场风格每一章换一次底色）
  fontTitle: string;
  fontBody: string;
  fontNum: string;
  titleWeight: number;
  /** 照片：print=冲印相纸+胶带+微倾斜，frame=居中画框+双线描边 */
  photo: 'print' | 'frame' | 'card';
  /** 转场：place=新一页纸压上来（旧画面不动），pan=整台机位横移（旧的推出、新的推入） */
  transition: 'place' | 'pan' | 'fade';
  /** 构图：free=允许偏左偏右的不对称构图，center=一切居中对称 */
  layout: 'free' | 'center';
  caption: 'strip' | 'plate' | 'pill';
  texture: 'paper' | 'none';
};

export const archive: Style = {
  id: 'archive',
  name: '档案馆',
  grammar: '纪录片档案语法：照片当证物摆上桌、红笔圈重点、打字机标签、印章落定结论。镜头慢推，像在翻一份卷宗。',
  bg: '#E9E1D0',
  bg2: '#F6F1E6',
  ink: '#1E1B16',
  mute: '#6E6556',
  accent: '#C2361F',
  accent2: '#2C5A86',
  palette: ['#E9E1D0'],
  fontTitle: 'KSerif',
  fontBody: 'KSans',
  fontNum: 'KSerif',
  titleWeight: 900,
  photo: 'print',
  transition: 'place',
  layout: 'free',
  caption: 'strip',
  texture: 'paper',
};

export const theater: Style = {
  id: 'theater',
  name: '对称剧场',
  grammar: '作者电影的对称构图语法：主体永远居中、糖果色平涂背景、画框套画框、章节卡分幕，转场是整台机位横向平移。',
  bg: '#F2D3CB',
  bg2: '#FBF3E8',
  ink: '#2B2220',
  mute: '#7D6660',
  accent: '#B8432F',
  accent2: '#2F6F6B',
  palette: ['#F2D3CB', '#EBCB8B', '#BFD8CF', '#D9CCE6', '#F2D3CB'],
  fontTitle: 'KDisplay',
  fontBody: 'KSerif',
  fontNum: 'KSerif',
  titleWeight: 400,
  photo: 'frame',
  transition: 'pan',
  layout: 'center',
  caption: 'plate',
  texture: 'none',
};

/**
 * 科技卡片：对标头部 AI 科普账号的画风。深色模糊实拍底 / 纯白底交替，白色大圆角卡片 + 柔和大阴影，
 * 方块粗标题字（庞门正道标题体）做数字和标题，得意黑做字幕，等宽字做编号注释，紫色系强调。
 * 这一套的场景组件在 components/Studio.tsx（版式和另外两套完全不同，不是换色）。
 */
export const studio: Style = {
  id: 'studio',
  name: '科技卡片',
  grammar: '产品发布会 / 科技媒体的信息设计语法：卡片承载信息、巨型数字砸结论、深浅场景交替、章节胶囊导航。',
  bg: '#141417',
  bg2: '#FFFFFF',
  ink: '#121216',
  mute: '#8B8B95',
  accent: '#7B5CF0',
  accent2: '#C8B6FF',
  palette: ['#141417'],
  fontTitle: 'KDisplay',
  fontBody: 'KSans',
  fontNum: 'KDisplay',
  titleWeight: 400,
  photo: 'card',
  transition: 'fade',
  layout: 'free',
  caption: 'pill',
  texture: 'none',
};

export const STYLES: Record<string, Style> = {archive, theater, studio};
export const getStyle = (id: string) => STYLES[id] ?? archive;

window.FOUJIE_CONFIG = {
  "game": {
    "title": "旅行否姐",
    "tagline": "把日子折成机票，让否姐替你看世界。",
    "gardenCapacity": 12,
    "gardenRegenMs": 9000,
    "startingClovers": 6,
    "wallLimit": 60,
    "maxPostcards": 80,
    "photoLimit": 1000
  },
  "travel": {
    "home": {
      "name": "新疆",
      "region": "新疆 · 中国",
      "latitude": 43.8256,
      "longitude": 87.6168
    },
    "durationMinSeconds": 1800,
    "durationMaxSeconds": 86400,
    "note": "每次出发的旅行时间在 durationMinSeconds 到 durationMaxSeconds 之间随机；目的地随机，与距离无关。"
  },
  "rarities": {
    "common": {
      "label": "寻常风景",
      "weight": 70,
      "cloverBonus": 1,
      "color": "#6f946c"
    },
    "rare": {
      "label": "稀有小径",
      "weight": 25,
      "cloverBonus": 2,
      "color": "#4f86a6"
    },
    "epic": {
      "label": "梦境尽头",
      "weight": 5,
      "cloverBonus": 4,
      "color": "#b16a90"
    }
  },
  "foods": [
    {
      "id": "riceball",
      "name": "海苔饭团",
      "emoji": "🍙",
      "cost": 2,
      "desc": "简单扎实，适合说走就走。"
    },
    {
      "id": "sandwich",
      "name": "田园三明治",
      "emoji": "🥪",
      "cost": 4,
      "desc": "夹着清晨的蔬菜，脚步轻快一点。"
    },
    {
      "id": "pancake",
      "name": "蜂蜜松饼",
      "emoji": "🥞",
      "cost": 8,
      "desc": "甜滋滋的，连晚风都愿意捎她一程。"
    },
    {
      "id": "swan",
      "name": "天鹅肉",
      "emoji": "🦢",
      "cost": 12,
      "desc": "吃了它，就会变成天鹅，带你飞到世界的尽头。"
    }
  ],
  "charms": [
    {
      "id": "clover",
      "name": "四叶草护身符",
      "emoji": "🍀",
      "cost": 3,
      "rarityBonus": 12,
      "desc": "把一点点好运别在行囊上。"
    },
    {
      "id": "bell",
      "name": "铜铃",
      "emoji": "🔔",
      "cost": 4,
      "rarityBonus": 22,
      "desc": "铃声会替她找到人少的那条路。"
    },
    {
      "id": "lantern",
      "name": "小纸灯",
      "emoji": "🏮",
      "cost": 6,
      "rarityBonus": 36,
      "desc": "夜色越深，远处的灯火越亮。"
    }
  ],
  "destinations": [
    {
      "id": "dali",
      "name": "大理",
      "region": "云南 · 中国",
      "scene": "lake",
      "images": [
        "lake",
        "lake--dusk",
        "lake--night"
      ],
      "rarity": "common",
      "blurb": "苍山把云揉碎，风从洱海慢慢吹过来。",
      "messages": [
        "今天在洱海边坐了很久，风把云影推得好慢。",
        "遇见一只晒太阳的小狗，它分了我半块饼干。",
        "傍晚的湖面像一封没写完的信，我替你多看了一眼。"
      ],
      "souvenir": {
        "id": "dali_windbell",
        "name": "洱海风铃",
        "emoji": "🎐"
      },
      "latitude": 25.6065,
      "longitude": 100.2676
    },
    {
      "id": "lijiang",
      "name": "丽江",
      "region": "云南 · 中国",
      "scene": "lake",
      "images": [
        "lake",
        "lake--dusk",
        "lake--night"
      ],
      "rarity": "common",
      "blurb": "苍山把云揉碎，风从洱海慢慢吹过来。",
      "messages": [
        "爱就像丽江的云和雾，时常随着风发生变幻"
      ],
      "souvenir": {
        "id": "lijiang_souvenir",
        "name": "丽江古城钥匙扣",
        "emoji": "🗝️"
      },
      "latitude": 26.8806477,
      "longitude": 100.2245593
    },
    {
      "id": "kyoto",
      "name": "京都",
      "region": "日本 · 关西",
      "scene": "shrine",
      "images": [
        "shrine",
        "shrine--dusk",
        "shrine--night"
      ],
      "rarity": "common",
      "blurb": "石板路尽头，春天总比别处多停留一会儿。",
      "messages": [
        "拐进一条没有名字的小巷，樱花瓣落进了我的口袋。",
        "在旧书店翻到一本讲云的书，老板请我喝了麦茶。",
        "黄昏时路过一座小桥，水声把一天的疲惫都洗淡了。"
      ],
      "souvenir": {
        "id": "kyoto_sakura",
        "name": "樱吹雪花笺",
        "emoji": "🌸"
      },
      "latitude": 35.0116,
      "longitude": 135.7681
    },
    {
      "id": "jiufen",
      "name": "九份",
      "region": "中国台湾 · 新北",
      "scene": "lantern",
      "images": [
        "lantern",
        "lantern--dusk",
        "lantern--dawn"
      ],
      "rarity": "common",
      "blurb": "山城的灯一盏盏亮起来，像落在雾里的星星。",
      "messages": [
        "雨刚停，红灯笼的光落在湿漉漉的石阶上。",
        "在一家小茶铺喝了热茶，窗外是层层叠叠的山。",
        "夜里起雾了，整座山城像一封被折起来的信。"
      ],
      "souvenir": {
        "id": "jiufen_lantern",
        "name": "红灯笼小挂件",
        "emoji": "🏮"
      },
      "latitude": 25.1094,
      "longitude": 121.8444
    },
    {
      "id": "lisbon",
      "name": "里斯本",
      "region": "葡萄牙",
      "scene": "tram",
      "images": [
        "tram",
        "tram--dusk",
        "tram--night"
      ],
      "rarity": "common",
      "blurb": "黄色电车叮叮当当地爬坡，海风在街角拐了个弯。",
      "messages": [
        "28路电车晃呀晃，我坐在窗边数彩色的房子。",
        "在坡顶买了刚出炉的蛋挞，海风把糖粉吹到了鼻尖。",
        "这里的时间好像走得慢半拍，刚好够看完一场日落。"
      ],
      "souvenir": {
        "id": "lisbon_ticket",
        "name": "28路电车票",
        "emoji": "🚋"
      },
      "latitude": 38.7223,
      "longitude": -9.1393
    },
    {
      "id": "chiangmai",
      "name": "清迈",
      "region": "泰国 · 北部",
      "scene": "lights",
      "images": [
        "lights",
        "lights--dusk",
        "lights--night"
      ],
      "rarity": "rare",
      "blurb": "河水载着成千上万盏小灯，慢慢流向夜色深处。",
      "messages": [
        "我放了一盏水灯，偷偷许了一个关于你的愿望。",
        "夜市里有芒果和糯米饭的香气，我替你尝了一口。",
        "今晚的月亮很低，好像伸手就能碰到河面。"
      ],
      "souvenir": {
        "id": "chiangmai_krathong",
        "name": "水灯小纸船",
        "emoji": "🪷"
      },
      "latitude": 18.7883,
      "longitude": 98.9853
    },
    {
      "id": "hokkaido",
      "name": "北海道",
      "region": "日本 · 北海道",
      "scene": "snowtrain",
      "images": [
        "snowtrain",
        "snowtrain--dawn",
        "snowtrain--night"
      ],
      "rarity": "rare",
      "blurb": "雪把世界按了静音键，只有小火车呼哧呼哧地往前走。",
      "messages": [
        "车窗外的雪原没有尽头，我数到第七棵杉树就睡着了。",
        "车站的关东煮冒着白气，老板多给了我一颗萝卜。",
        "踩在新雪上的声音脆脆的，像咬了一口冻梨。"
      ],
      "souvenir": {
        "id": "hokkaido_snowglobe",
        "name": "雪花水晶球",
        "emoji": "❄️"
      },
      "latitude": 43.0618,
      "longitude": 141.3545
    },
    {
      "id": "venice",
      "name": "威尼斯",
      "region": "意大利 · 威尼托",
      "scene": "canal",
      "images": [
        "canal",
        "canal--dusk",
        "canal--night"
      ],
      "rarity": "rare",
      "blurb": "水路拐过一座又一座桥，每扇窗后都藏着一个故事。",
      "messages": [
        "贡多拉划过窄窄的水巷，船夫哼着我听不懂的歌。",
        "在桥边买了张假面书签，摊主说它会把秘密藏好。",
        "潮水漫上石阶又退回去，像这里的人说再见的样子。"
      ],
      "souvenir": {
        "id": "venice_mask",
        "name": "假面书签",
        "emoji": "🎭"
      },
      "latitude": 45.4408,
      "longitude": 12.3155
    },
    {
      "id": "santorini",
      "name": "圣托里尼",
      "region": "希腊 · 爱琴海",
      "scene": "dome",
      "images": [
        "dome",
        "dome--dusk",
        "dome--night"
      ],
      "rarity": "rare",
      "blurb": "白墙蓝顶被海风晒得发亮，连影子都是淡蓝色的。",
      "messages": [
        "沿着悬崖小径一直走，蓝顶教堂突然就出现在拐角。",
        "爱琴海蓝得不像真的，我盯着看了好久才舍得眨眼。",
        "傍晚的岛上一片橘子色，我想把这片光装进口袋带回去。"
      ],
      "souvenir": {
        "id": "santorini_mini",
        "name": "蓝顶小房子",
        "emoji": "🏠"
      },
      "latitude": 36.4167,
      "longitude": 25.4333
    },
    {
      "id": "iceland",
      "name": "冰岛",
      "region": "冰岛",
      "scene": "aurora",
      "images": [
        "aurora",
        "aurora--night",
        "aurora--rain"
      ],
      "rarity": "epic",
      "blurb": "极光像一条绿色的河，从夜空最远的地方流过来。",
      "messages": [
        "绿色的极光在头顶铺开，我忘了拿相机，只顾着发呆。",
        "黑沙滩上的浪很大，我把脚埋进沙子里许了个愿。",
        "今晚的星星多到数不清，我挑了一颗，当作寄给你的邮戳。"
      ],
      "souvenir": {
        "id": "iceland_black_sand",
        "name": "黑沙玻璃瓶",
        "emoji": "🫙"
      },
      "latitude": 64.1466,
      "longitude": -21.9426
    },
    {
      "id": "sahara",
      "name": "撒哈拉",
      "region": "摩洛哥",
      "scene": "desert",
      "images": [
        "desert",
        "desert--dusk",
        "desert--night"
      ],
      "rarity": "epic",
      "blurb": "沙丘把落日切成两半，夜里只剩下风和整片星空。",
      "messages": [
        "黄昏时爬上沙丘，影子被拉得很长很长，像另一条路。",
        "骆驼商队的铃声从远处经过，我跟着走了好一会儿。",
        "夜里的沙漠凉凉的，我躺在沙子上，看星星一颗一颗亮起来。"
      ],
      "souvenir": {
        "id": "sahara_star_sand",
        "name": "一罐星沙",
        "emoji": "✨"
      },
      "latitude": 31.0801,
      "longitude": -4.0133
    }
  ]
};

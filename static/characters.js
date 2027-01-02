/**
 * 否姐立绘库。
 *
 * 新增立绘时：
 * 1. 把透明底 PNG 放进 static/assets/characters/；
 * 2. 在下面的 CHARACTERS 里加一条 { id, name, image, alt, defaultPetName }；
 * 3. 把图片路径加进 static/sw.js 的 APP_SHELL；
 * 4. 重新运行 npm run build:static。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FoujieCharacters = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DEFAULT_ID = "default";
  const CHARACTERS = [
    {
      id: "default",
      name: "蓝格衬衫",
      image: "assets/1798634192713.png",
      alt: "戴圆眼镜、穿蓝色格子衬衫的小小旅行家",
      defaultPetName: "否姐"
    },
    {
      id: "coral",
      name: "珊瑚红格",
      image: "assets/characters/coral.png",
      alt: "戴圆眼镜、穿珊瑚红格子衬衫的小小旅行家",
      defaultPetName: "否姐"
    },
    {
      id: "mint",
      name: "青草绿格",
      image: "assets/characters/mint.png",
      alt: "戴圆眼镜、穿青草绿格子衬衫的小小旅行家",
      defaultPetName: "否姐"
    },
    {
      id: "yiyuyu",
      name: "呓语语",
      image: "assets/characters/yiyuyu.png",
      alt: "戴彩虹光环、穿粉色裙子的呓语语",
      defaultPetName: "呓语语"
    }
  ];

  function byId(id) {
    return CHARACTERS.find((item) => item.id === id) || CHARACTERS[0];
  }

  function normalizeId(id) {
    return CHARACTERS.some((item) => item.id === id) ? id : DEFAULT_ID;
  }

  return {
    CHARACTERS,
    DEFAULT_ID,
    byId,
    normalizeId
  };
});

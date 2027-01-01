/**
 * 明信片插画：每个目的地对应一张程序化生成的 SVG 风景。
 * 不依赖任何图片或第三方库，离线也能完整显示。
 */
(function (root) {
  "use strict";

  let counter = 0;

  const circle = (cx, cy, r, fill, extra = "") =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;

  function seeded(seed) {
    let value = seed % 2147483647;
    if (value <= 0) value += 2147483646;
    return () => {
      value = (value * 16807) % 2147483647;
      return (value - 1) / 2147483646;
    };
  }

  function stars(seed, count, xMin, xMax, yMin, yMax) {
    const rand = seeded(seed);
    let html = "";
    for (let i = 0; i < count; i += 1) {
      const x = xMin + rand() * (xMax - xMin);
      const y = yMin + rand() * (yMax - yMin);
      const r = 0.6 + rand() * 1.5;
      const opacity = 0.35 + rand() * 0.55;
      html += circle(x.toFixed(1), y.toFixed(1), r.toFixed(1), "#fff6dd", `opacity="${opacity.toFixed(2)}"`);
    }
    return html;
  }

  function clouds(items) {
    return items.map(([cx, cy, scale, opacity]) => `
      <g transform="translate(${cx} ${cy}) scale(${scale})" fill="#fff8ee" opacity="${opacity}">
        <ellipse cx="0" cy="0" rx="56" ry="14"/>
        <ellipse cx="-18" cy="-10" rx="28" ry="14"/>
        <ellipse cx="18" cy="-6" rx="32" ry="15"/>
      </g>`).join("");
  }

  const builders = {
    /* 大理 · 洱海 */
    lake(u) {
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#efb58a"/><stop offset="0.55" stop-color="#f6d8b6"/><stop offset="1" stop-color="#f7ead7"/>
          </linearGradient>
          <linearGradient id="${u}water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#9ec7c1"/><stop offset="1" stop-color="#5e989b"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${circle(462, 108, 92, "#ffe4ae", 'opacity="0.28"')}
        ${circle(462, 108, 52, "#ffe7b2", 'opacity="0.55"')}
        ${circle(462, 108, 37, "#fff0c4")}
        ${clouds([[152, 94, 1.08, 0.68], [342, 142, 0.66, 0.46], [548, 72, 0.8, 0.52]])}
        <g fill="none" stroke="#7d6c5e" stroke-width="2" stroke-linecap="round" opacity="0.55">
          <path d="M384 78q7-8 14 0q7-8 14 0"/><path d="M420 94q5-6 10 0q5-6 10 0"/>
        </g>
        <path d="M0 248L78 188L132 220L204 132L258 190L314 164L376 208L438 174L502 218L600 184V318H0Z" fill="#8ca6a8"/>
        <path d="M178 160L204 132L224 154L210 146L201 158L194 148L185 163Z" fill="#f6eee2" opacity="0.82"/>
        <path d="M414 198L438 174L458 198L442 190L434 200L427 188L420 200Z" fill="#f6eee2" opacity="0.68"/>
        <path d="M0 286L82 246L148 262L218 226L292 272L364 242L438 278L512 248L600 280V330H0Z" fill="#5b8586"/>
        <path d="M0 300C110 286 190 300 300 294C410 288 500 292 600 302V420H0Z" fill="url(#${u}water)"/>
        <path d="M0 306C100 298 170 310 270 304C380 298 460 304 600 308V344H0Z" fill="#dbe7d9" opacity="0.21"/>
        <g fill="none" stroke="#fff5dc" stroke-linecap="round" opacity="0.6">
          <path d="M342 328H416" stroke-width="3"/><path d="M386 346H460" stroke-width="2.4"/>
          <path d="M428 370H506" stroke-width="2"/><path d="M316 382H366" stroke-width="1.8"/>
        </g>
        ${circle(462, 328, 27, "#ffe6b0", 'opacity="0.24"')}
        <g transform="translate(320 300)">
          <path d="M0 33Q45 48 100 33L85 47H14Z" fill="#4e463d"/>
          <path d="M48 6V34H81Z" fill="#faf1df"/>
          <path d="M45 8V34H17Z" fill="#ead3ae"/>
          <path d="M46 2V35" stroke="#5d4c3b" stroke-width="2.4"/>
          <path d="M6 43Q48 55 95 43" fill="none" stroke="#f8e8cf" stroke-width="2" opacity="0.6"/>
        </g>
        <g fill="none" stroke="#2f5c52" stroke-width="3.2" stroke-linecap="round" opacity="0.88">
          <path d="M28 420C32 368 24 342 12 316"/><path d="M46 420C48 378 58 346 70 326"/>
          <path d="M66 420C72 382 79 362 92 348"/>
        </g>
        <g fill="#f7e7c9" opacity="0.9">
          <ellipse cx="10" cy="314" rx="6" ry="13" transform="rotate(-24 10 314)"/>
          <ellipse cx="71" cy="324" rx="6" ry="14" transform="rotate(20 71 324)"/>
          <ellipse cx="94" cy="346" rx="5" ry="11" transform="rotate(28 94 346)"/>
        </g>
        <path d="M0 420V388C34 372 56 388 78 378C106 366 132 390 160 420Z" fill="#3b665c" opacity="0.9"/>
        <rect width="600" height="420" fill="#ffd9ad" opacity="0.05"/>
      `;
    },

    /* 京都 · 鸟居与樱花 */
    shrine(u) {
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#f0cfba"/><stop offset="0.55" stop-color="#f7e5d4"/><stop offset="1" stop-color="#f8eedf"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${circle(126, 100, 70, "#ffe9c7", 'opacity="0.42"')}
        ${circle(126, 100, 36, "#fff0d2")}
        ${clouds([[330, 76, 0.9, 0.45], [520, 122, 0.65, 0.38]])}
        <path d="M0 245C84 200 138 212 196 232C256 200 300 212 350 232C418 194 502 204 600 238V330H0Z" fill="#98b2a4"/>
        <path d="M0 275C94 236 160 250 224 268C286 244 350 248 408 266C468 238 540 242 600 264V344H0Z" fill="#729687"/>
        <g opacity="0.85" transform="translate(472 150)">
          <path d="M42 0L18 42H66Z" fill="#5e514a"/>
          <rect x="22" y="40" width="40" height="12" fill="#6b5a51"/>
          <path d="M10 52H74L68 66H16Z" fill="#5e514a"/>
          <rect x="25" y="64" width="34" height="11" fill="#6b5a51"/>
          <path d="M4 75H80L72 91H12Z" fill="#5e514a"/>
          <rect x="26" y="90" width="32" height="11" fill="#6b5a51"/>
          <path d="M0 101H84L74 119H10Z" fill="#5e514a"/>
          <rect x="38" y="118" width="8" height="25" fill="#544842"/>
        </g>
        <path d="M0 358C150 324 284 330 600 356V420H0Z" fill="#c7b79d"/>
        <path d="M232 420L268 326H344L388 420Z" fill="#e6d9c2"/>
        <path d="M268 326H344L388 420H330L310 350L286 420H232Z" fill="#d4c3a7" opacity="0.6"/>
        <g fill="#c95a42">
          <rect x="152" y="150" width="25" height="202" rx="3"/>
          <rect x="330" y="150" width="25" height="202" rx="3"/>
          <path d="M96 126Q254 88 412 126L406 150Q254 116 102 150Z"/>
          <rect x="124" y="178" width="260" height="15" rx="3"/>
          <rect x="232" y="160" width="46" height="64" rx="3" fill="#f2dfc1"/>
        </g>
        <g fill="#8d3e30" opacity="0.65">
          <rect x="164" y="154" width="6" height="194"/>
          <rect x="342" y="154" width="6" height="194"/>
        </g>
        <rect x="112" y="352" width="106" height="17" rx="4" fill="#8a7a66"/>
        <rect x="304" y="352" width="106" height="17" rx="4" fill="#8a7a66"/>
        <g fill="#6f5d50">
          <rect x="50" y="300" width="34" height="58" rx="4"/>
          <rect x="42" y="291" width="50" height="13" rx="3"/>
          <rect x="55" y="267" width="24" height="28" rx="5" fill="#8f7c6b"/>
          <rect x="49" y="261" width="36" height="9" rx="3" fill="#6f5d50"/>
          <circle cx="67" cy="279" r="5" fill="#f4d99e"/>
        </g>
        <g>
          <path d="M534 420C524 356 508 306 498 260C488 220 476 190 448 160" fill="none" stroke="#5d473b" stroke-width="17" stroke-linecap="round"/>
          <path d="M500 268C512 230 546 210 574 196" fill="none" stroke="#5d473b" stroke-width="10" stroke-linecap="round"/>
          <path d="M490 224C462 204 442 180 430 140" fill="none" stroke="#5d473b" stroke-width="8" stroke-linecap="round"/>
          <g fill="#f1aebe">
            ${[[452, 152, 28], [420, 146, 24], [474, 118, 26], [512, 148, 30], [548, 178, 25], [572, 150, 29], [424, 190, 23], [462, 198, 30], [518, 206, 23], [580, 204, 24], [386, 164, 20], [544, 226, 21], [596, 166, 22]]
              .map(([x, y, r]) => circle(x, y, r, "#f3b6c3")).join("")}
          </g>
          <g fill="#f8d0d8">
            ${[[448, 140, 15], [502, 138, 17], [548, 170, 14], [576, 146, 16], [454, 188, 16], [522, 198, 12], [400, 154, 12], [582, 194, 12]]
              .map(([x, y, r]) => circle(x, y, r, "#f8d0d8")).join("")}
          </g>
          <g fill="#e1819b" opacity="0.55">
            ${[[430, 162, 7], [470, 162, 8], [534, 166, 7], [560, 192, 8], [500, 176, 6], [596, 212, 6]]
              .map(([x, y, r]) => circle(x, y, r, "#e1819b")).join("")}
          </g>
        </g>
        <g fill="#f5bdc7">
          <ellipse cx="352" cy="248" rx="5" ry="3" transform="rotate(-28 352 248)"/>
          <ellipse cx="392" cy="280" rx="4" ry="2.5" transform="rotate(22 392 280)"/>
          <ellipse cx="286" cy="222" rx="4.5" ry="2.5" transform="rotate(-18 286 222)"/>
          <ellipse cx="474" cy="288" rx="4" ry="2.5" transform="rotate(34 474 288)"/>
          <ellipse cx="136" cy="242" rx="4" ry="2.5" transform="rotate(30 136 242)"/>
          <ellipse cx="214" cy="270" rx="3.5" ry="2.2" transform="rotate(-36 214 270)"/>
        </g>
        <rect width="600" height="420" fill="#ffe0c4" opacity="0.05"/>
      `;
    },

    /* 九份 · 雾里的红灯笼 */
    lantern(u) {
      const lanternPositions = [30, 92, 158, 228, 300, 374, 446, 516, 580];
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#3f4c67"/><stop offset="0.55" stop-color="#8b6e7e"/><stop offset="1" stop-color="#e6a482"/>
          </linearGradient>
          <radialGradient id="${u}glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stop-color="#ffb36b" stop-opacity="0.8"/><stop offset="1" stop-color="#ffb36b" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${stars(71, 30, 0, 600, 10, 180)}
        <path d="M0 250C74 204 146 230 214 218C286 206 334 178 408 210C470 238 534 214 600 226V330H0Z" fill="#394d5a" opacity="0.8"/>
        <path d="M0 280C92 250 162 272 240 260C324 246 402 266 476 250C536 238 572 246 600 252V370H0Z" fill="#2c4248"/>
        <g opacity="0.24" fill="#d9b7a7">
          <rect x="0" y="290" width="600" height="16" rx="8"/>
          <rect x="60" y="320" width="460" height="11" rx="5.5"/>
        </g>
        <g>
          ${[
            [42, 268, 96, 78, "#5e4a46", "#3c3438"],
            [126, 236, 92, 110, "#6e5048", "#43383b"],
            [214, 288, 82, 78, "#574746", "#3c3638"],
            [292, 224, 100, 140, "#6f5147", "#453a3b"],
            [388, 250, 86, 112, "#5b4745", "#3a3336"],
            [464, 296, 98, 78, "#674b45", "#3d3638"],
            [528, 232, 72, 130, "#5b4747", "#3e3538"]
          ].map(([x, y, w, h, color, roof]) => `
            <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>
            <path d="M${x - 10} ${y}L${x + w / 2} ${y - 24}L${x + w + 10} ${y}Z" fill="${roof}"/>
            ${[0, 1, 2].map((n) => `<rect x="${x + 14 + (n % 2) * (w - 38)}" y="${y + 18 + Math.floor(n / 2) * 30}" width="16" height="20" rx="1.5" fill="${(n + x) % 3 === 0 ? "#f6cf85" : "#f2bd72"}" opacity="0.92"/>`).join("")}
          `).join("")}
        </g>
        <path d="M0 370C100 340 160 360 238 350C310 340 368 360 436 354C510 346 558 362 600 350V420H0Z" fill="#20363c"/>
        <path d="M246 420L296 348L340 348L406 420Z" fill="#4f5653"/>
        <g fill="#3d4646">
          <path d="M296 348L340 348L336 360H300Z"/>
          <path d="M306 366H330L326 374H310Z"/>
        </g>
        <path d="M-10 62Q290 122 610 58" fill="none" stroke="#2d2a31" stroke-width="3"/>
        ${lanternPositions.map((x, index) => {
          const t = (x + 10) / 620;
          const y = 62 + 120 * t * (1 - t) * 1.65 + 3;
          return `
            <g transform="translate(${x} ${y})">
              ${circle(0, 20, 36, "url(#" + u + "glow)")}
              <rect x="-1" y="-4" width="2" height="12" fill="#2d2a31"/>
              <rect x="-16" y="-5" width="32" height="6" rx="2" fill="#3a2b2d"/>
              <ellipse cx="0" cy="18" rx="19" ry="22" fill="${index % 3 === 0 ? "#f3a354" : "#e45b47"}"/>
              <path d="M-19 18H19M0 0V40" stroke="#b53e31" stroke-width="1.5" opacity="0.55"/>
              <rect x="-12" y="38" width="24" height="5" rx="2" fill="#3a2b2d"/>
              <path d="M-4 43V52M0 43V55M4 43V52" stroke="#e0a95a" stroke-width="1.6" stroke-linecap="round"/>
            </g>`;
        }).join("")}
        <g opacity="0.18" fill="#ffd9a8">
          <ellipse cx="300" cy="88" rx="300" ry="20"/>
        </g>
        <rect width="600" height="420" fill="#1e2d36" opacity="0.05"/>
      `;
    },

    /* 里斯本 · 28 路黄色电车 */
    tram(u) {
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#f0b783"/><stop offset="0.58" stop-color="#f5d8b4"/><stop offset="1" stop-color="#f6ead8"/>
          </linearGradient>
          <linearGradient id="${u}sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#a7c9c7"/><stop offset="1" stop-color="#4f8d96"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${circle(126, 96, 38, "#fff0c4")}
        ${circle(126, 96, 70, "#ffe9b8", 'opacity="0.28"')}
        ${clouds([[360, 76, 0.7, 0.45], [180, 142, 0.52, 0.35]])}
        <rect x="330" y="165" width="270" height="82" fill="url(#${u}sea)"/>
        <path d="M330 165H600V174H330Z" fill="#e7d7bf" opacity="0.55"/>
        <path d="M430 182H560M470 200H600M370 220H488" stroke="#cbe1dc" stroke-width="2" opacity="0.55" stroke-linecap="round"/>
        <path d="M0 160C80 128 150 140 210 156C290 126 360 138 420 160V250H0Z" fill="#8aa698"/>
        <g>
          <rect x="0" y="118" width="132" height="240" fill="#f1dec3"/>
          <path d="M0 118H132L142 102H0Z" fill="#ca7c5b"/>
          <rect x="16" y="144" width="28" height="44" rx="2" fill="#6c9192"/>
          <rect x="66" y="144" width="28" height="44" rx="2" fill="#6c9192"/>
          <rect x="16" y="214" width="28" height="48" rx="2" fill="#6c9192"/>
          <rect x="66" y="214" width="28" height="48" rx="2" fill="#6c9192"/>
          <path d="M16 260V314M92 260V314" stroke="#9a5f4a" stroke-width="4" opacity="0.55"/>
          <rect x="18" y="270" width="72" height="58" rx="3" fill="#9b5c47"/>
          <rect x="72" y="280" width="12" height="12" rx="6" fill="#f1d28f"/>
        </g>
        <g>
          <rect x="480" y="92" width="120" height="276" fill="#e7c880"/>
          <path d="M468 92H600V110H472Z" fill="#b8694f"/>
          <rect x="500" y="128" width="30" height="48" rx="2" fill="#537b7c"/>
          <rect x="550" y="128" width="30" height="48" rx="2" fill="#537b7c"/>
          <rect x="500" y="206" width="30" height="48" rx="2" fill="#537b7c"/>
          <rect x="550" y="206" width="30" height="48" rx="2" fill="#537b7c"/>
          <rect x="510" y="286" width="62" height="60" rx="4" fill="#7b573f"/>
        </g>
        <rect x="0" y="330" width="600" height="90" fill="#cbb79d"/>
        <path d="M0 360C160 342 374 346 600 372" fill="none" stroke="#8c7a67" stroke-width="4" stroke-dasharray="14 10" opacity="0.55"/>
        <g opacity="0.4" stroke="#8c7762" stroke-width="2">
          <path d="M0 392H600M0 408H600"/>
          <path d="M48 352V392M140 350V392M248 350V392M356 353V392M470 360V392M560 366V392"/>
        </g>
        <g transform="translate(174 206) rotate(-4 100 60)">
          <ellipse cx="118" cy="150" rx="156" ry="18" fill="#6b5541" opacity="0.2"/>
          <path d="M110 8L138-40L168 8" fill="none" stroke="#5b4c40" stroke-width="4" stroke-linecap="round"/>
          <path d="M118 4L137-30L156 4" fill="none" stroke="#7d6a58" stroke-width="2"/>
          <rect x="22" y="0" width="186" height="132" rx="19" fill="#e6af39"/>
          <path d="M38 0H192V20H38Z" fill="#f1c65c"/>
          <rect x="40" y="20" width="146" height="64" rx="8" fill="#f6e7c6"/>
          <rect x="48" y="28" width="34" height="48" rx="4" fill="#6e8f95"/>
          <rect x="90" y="28" width="34" height="48" rx="4" fill="#6e8f95"/>
          <rect x="132" y="28" width="44" height="48" rx="4" fill="#6e8f95"/>
          <path d="M57 34L65 44M100 34L108 44M143 34L151 44" stroke="#dbe8df" stroke-width="2" opacity="0.55"/>
          <rect x="38" y="88" width="150" height="20" rx="5" fill="#2e4f49"/>
          <circle cx="58" cy="91" r="8" fill="#fff1c8"/>
          <circle cx="170" cy="91" r="8" fill="#ffd0a0"/>
          <rect x="64" y="112" width="98" height="11" rx="4" fill="#f3cf73"/>
          <circle cx="15" cy="118" r="9" fill="#b7c7c1"/>
          <circle cx="210" cy="118" r="9" fill="#b7c7c1"/>
          <path d="M22 84H208" stroke="#b68322" stroke-width="2" opacity="0.45"/>
          <circle cx="62" cy="139" r="16" fill="#3d3a36"/>
          <circle cx="62" cy="139" r="7" fill="#d8c2a2"/>
          <circle cx="168" cy="139" r="16" fill="#3d3a36"/>
          <circle cx="168" cy="139" r="7" fill="#d8c2a2"/>
          <rect x="86" y="22" width="46" height="16" rx="4" fill="#333a38"/>
          <text x="109" y="35" text-anchor="middle" font-family="Georgia, serif" font-size="12" font-weight="700" fill="#f8e8bd">28</text>
        </g>
        <g fill="none" stroke="#7c6a58" stroke-width="2.2" stroke-linecap="round" opacity="0.55">
          <path d="M284 46q7-7 14 0q7-7 14 0"/><path d="M330 66q5-6 10 0q5-6 10 0"/>
        </g>
        <rect width="600" height="420" fill="#ffd5a6" opacity="0.05"/>
      `;
    },

    /* 清迈 · 水灯与天灯 */
    lights(u) {
      const waterLanterns = [[118, 344, 1], [196, 326, 0.8], [292, 352, 1.1], [376, 330, 0.86], [468, 358, 1.0]];
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#17233f"/><stop offset="0.52" stop-color="#3c3459"/><stop offset="1" stop-color="#925a68"/>
          </linearGradient>
          <linearGradient id="${u}water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#3f3b5c"/><stop offset="1" stop-color="#1f2e47"/>
          </linearGradient>
          <radialGradient id="${u}glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stop-color="#ffd082" stop-opacity="0.95"/><stop offset="0.42" stop-color="#ff9e4f" stop-opacity="0.45"/><stop offset="1" stop-color="#ff8d3d" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${stars(29, 46, 0, 600, 8, 210)}
        ${circle(480, 88, 36, "#fff2c8")}
        ${circle(495, 78, 33, "#2f2c51")}
        ${circle(486, 91, 9, "#f5d9a6", 'opacity="0.38"')}
        <g opacity="0.86">
          <path d="M0 280C88 244 144 252 198 266C266 242 320 256 372 270C438 248 512 254 600 282V320H0Z" fill="#1e2b44"/>
          <g transform="translate(62 172)">
            <path d="M0 72L24 24L48 72Z" fill="#111c2f"/>
            <path d="M-12 38H60L48 58H0Z" fill="#15233a"/>
            <path d="M4 66L20 32L36 66Z" fill="#0d1728"/>
            <path d="M-6 28H56L48 40H2Z" fill="#1c2c44"/>
            <rect x="18" y="70" width="12" height="70" fill="#0d1728"/>
          </g>
        </g>
        <path d="M0 310C120 290 210 304 300 300C400 296 500 300 600 316V420H0Z" fill="url(#${u}water)"/>
        <g stroke="#ffbf70" stroke-width="2" stroke-linecap="round" opacity="0.5">
          <path d="M88 332H148"/><path d="M184 356H236"/><path d="M280 334H344"/><path d="M386 368H462"/><path d="M474 340H536"/>
        </g>
        <g>
          ${waterLanterns.map(([x, y, scale]) => `
            <g transform="translate(${x} ${y}) scale(${scale})">
              ${circle(0, 2, 54, "url(#" + u + "glow)")}
              <ellipse cx="0" cy="8" rx="34" ry="9" fill="#f2b47d" opacity="0.25"/>
              <ellipse cx="0" cy="0" rx="27" ry="8" fill="#6a7b57"/>
              <g fill="#f6b6ba">
                <ellipse cx="-16" cy="-4" rx="13" ry="7" transform="rotate(-28 -16 -4)"/>
                <ellipse cx="16" cy="-4" rx="13" ry="7" transform="rotate(28 16 -4)"/>
                <ellipse cx="0" cy="-12" rx="10" ry="12" fill="#f7c9c4"/>
                <ellipse cx="-9" cy="-9" rx="8" ry="6" fill="#eda5ac"/>
                <ellipse cx="9" cy="-9" rx="8" ry="6" fill="#f3b2b4"/>
              </g>
              ${circle(0, -20, 8, "#ffe3a0")}
              ${circle(0, -20, 19, "#ffbb68", 'opacity="0.33"')}
            </g>`).join("")}
        </g>
        <g fill="#ffbe6f">
          ${[[154, 176, 8], [248, 144, 6], [336, 190, 9], [426, 150, 7], [518, 196, 6], [554, 112, 5], [394, 110, 5]]
            .map(([x, y, r]) => circle(x, y, r, "#ffc47b", 'opacity="0.85"')).join("")}
        </g>
        <g fill="#ffb35c" opacity="0.32">
          ${[[154, 176, 28], [248, 144, 22], [336, 190, 34], [426, 150, 26], [518, 196, 22]].map(([x, y, r]) => circle(x, y, r, "#ffae55")).join("")}
        </g>
        <path d="M0 420V365C42 350 78 368 108 386C138 402 162 412 198 420Z" fill="#0f1e2e"/>
        <path d="M600 420V354C562 356 532 374 504 394C482 408 464 416 448 420Z" fill="#0f1e2e"/>
        <rect width="600" height="420" fill="#142238" opacity="0.07"/>
      `;
    },

    /* 北海道 · 雪国列车 */
    snowtrain(u) {
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#b9d2df"/><stop offset="0.6" stop-color="#dfe9ea"/><stop offset="1" stop-color="#f2f0e8"/>
          </linearGradient>
          <linearGradient id="${u}snow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#eef3f0"/><stop offset="1" stop-color="#cfdedc"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${circle(130, 92, 80, "#fff7df", 'opacity="0.4"')}
        ${circle(130, 92, 40, "#fff8e6")}
        <path d="M0 236L76 162L128 196L206 118L268 180L330 142L392 190L458 150L524 196L600 158V300H0Z" fill="#9ab3bd"/>
        <path d="M188 137L206 118L224 138L212 131L204 142L196 130Z" fill="#f8f7ef"/>
        <path d="M306 168L330 142L352 168L338 160L329 171L320 158L312 170Z" fill="#f8f7ef" opacity="0.9"/>
        <path d="M440 170L458 150L478 172L464 165L456 174L448 163L442 172Z" fill="#f8f7ef" opacity="0.8"/>
        <path d="M0 282C98 246 172 262 244 272C322 250 394 258 462 274C526 256 568 260 600 270V390H0Z" fill="#d7e4e2"/>
        <path d="M0 330C110 304 214 318 312 322C420 312 512 318 600 332V420H0Z" fill="url(#${u}snow)"/>
        <g>
          ${[[72, 300, 1.1], [114, 286, 0.8], [424, 286, 1.0], [470, 300, 1.2], [540, 288, 0.9], [572, 306, 1.0]]
            .map(([x, y, s]) => `
              <g transform="translate(${x} ${y}) scale(${s})">
                <path d="M0 62L-18 26L-8 30L-20 8L-7 14L0 -16L7 14L20 8L8 30L18 26Z" fill="#416d63"/>
                <path d="M-20 28L-8 32L-20 8L-7 14L0 -16L7 14L20 8L8 32L18 28L12 38H-13Z" fill="#f4f8f5" opacity="0.75"/>
              </g>`).join("")}
        </g>
        <g transform="translate(186 232)">
          <ellipse cx="150" cy="106" rx="168" ry="15" fill="#4c6461" opacity="0.18"/>
          <path d="M0 82H286" stroke="#48595b" stroke-width="5"/>
          <path d="M-10 93H300" stroke="#7e8f8d" stroke-width="2" opacity="0.55"/>
          <g transform="translate(0 20)">
            <rect x="0" y="8" width="104" height="58" rx="8" fill="#3d5d59"/>
            <rect x="0" y="12" width="104" height="10" rx="5" fill="#f0a85a"/>
            <rect x="108" y="8" width="84" height="58" rx="8" fill="#f0e8d7"/>
            <rect x="108" y="16" width="84" height="12" fill="#476765"/>
            <rect x="10" y="28" width="23" height="23" rx="3" fill="#f3dca8"/>
            <rect x="42" y="28" width="23" height="23" rx="3" fill="#f3dca8"/>
            <rect x="74" y="28" width="23" height="23" rx="3" fill="#f3dca8"/>
            <rect x="120" y="34" width="21" height="21" rx="3" fill="#f3dca8"/>
            <rect x="149" y="34" width="21" height="21" rx="3" fill="#f3dca8"/>
            <rect x="176" y="34" width="8" height="21" rx="2" fill="#e8d7b6"/>
            <circle cx="14" cy="70" r="9" fill="#333c3a"/><circle cx="46" cy="70" r="9" fill="#333c3a"/><circle cx="78" cy="70" r="9" fill="#333c3a"/>
            <circle cx="134" cy="70" r="9" fill="#333c3a"/><circle cx="170" cy="70" r="9" fill="#333c3a"/>
            <circle cx="14" cy="70" r="4" fill="#c7b59a"/><circle cx="170" cy="70" r="4" fill="#c7b59a"/>
          </g>
          <g fill="#fff9f1" opacity="0.6">
            ${circle(80, 6, 10, "#fbf7ef") + circle(102, -8, 14, "#fbf7ef") + circle(128, -18, 17, "#fbf7ef") + circle(160, -25, 14, "#fbf7ef") + circle(186, -32, 10, "#fbf7ef")}
          </g>
        </g>
        <g transform="translate(86 250)">
          <rect x="0" y="0" width="4" height="86" fill="#635c56"/>
          <rect x="-32" y="-28" width="70" height="34" rx="3" fill="#f8f3e6" stroke="#6e665d" stroke-width="2"/>
          <text x="3" y="-12" text-anchor="middle" font-family="'KaiTi','STKaiti',serif" font-size="12" fill="#4a4b45">雪国站</text>
          <path d="M3 -14V-2" stroke="#4a4b45" stroke-width="1"/>
        </g>
        <g transform="translate(512 298)">
          <path d="M15 82V34" stroke="#4c4a45" stroke-width="4"/>
          <path d="M0 34H30L24 18H6Z" fill="#4c4a45"/>
          ${circle(15, 28, 8, "#ffe7a8", 'opacity="0.95"')}
          ${circle(15, 28, 32, "#ffe2a1", 'opacity="0.22"')}
        </g>
        <g fill="#fffaf2" opacity="0.82">
          ${[[58, 58, 3], [180, 42, 2.4], [290, 86, 2.6], [390, 36, 3], [472, 100, 2.2], [548, 52, 2.6], [128, 168, 2], [320, 182, 2.2], [566, 202, 2.6], [220, 218, 1.8], [480, 214, 2.2]]
            .map(([x, y, r]) => circle(x, y, r, "#fffaf2")).join("")}
        </g>
        <rect width="600" height="420" fill="#cfe0e5" opacity="0.08"/>
      `;
    },

    /* 威尼斯 · 水巷与贡多拉 */
    canal(u) {
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#eeb884"/><stop offset="0.55" stop-color="#f4d8b9"/><stop offset="1" stop-color="#f5e7d8"/>
          </linearGradient>
          <linearGradient id="${u}water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#84aaa6"/><stop offset="1" stop-color="#446e79"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${circle(298, 112, 54, "#ffe8b4", 'opacity="0.55"')}
        ${circle(298, 112, 30, "#fff0c8")}
        ${clouds([[204, 76, 0.64, 0.5], [420, 92, 0.72, 0.45]])}
        <path d="M180 238C222 200 254 212 282 230C318 202 358 202 420 238V300H180Z" fill="#9bb0a8" opacity="0.8"/>
        <path d="M262 238C284 212 300 214 314 230C334 208 356 214 376 242Z" fill="#708f8c"/>
        <g>
          <rect x="0" y="64" width="186" height="272" fill="#d98663"/>
          <path d="M0 64H186V86H0Z" fill="#b9654a"/>
          <rect x="0" y="86" width="186" height="16" fill="#f2d5b3" opacity="0.45"/>
          ${[0, 1, 2, 3].map((row) => [0, 1].map((col) => `
            <g>
              <path d="M${28 + col * 72} ${118 + row * 56}h34v44h-34Z" fill="#5b7b7d"/>
              <path d="M${28 + col * 72} ${118 + row * 56}q17-22 34 0Z" fill="#4d6b6e"/>
              <path d="M${45 + col * 72} ${118 + row * 56}V${162 + row * 56}" stroke="#f0d6b5" stroke-width="2" opacity="0.5"/>
              <rect x="${20 + col * 72}" y="${162 + row * 56}" width="50" height="4" fill="#f4d9b3"/>
            </g>`).join("")).join("")}
          <path d="M88 280H190V318H88Z" fill="#4e3e38"/>
          <path d="M88 280q51-38 102 0Z" fill="#4e3e38"/>
          <path d="M138 240V280" stroke="#3e302d" stroke-width="2"/>
          ${circle(138, 246, 6, "#f9dca0")}
        </g>
        <g>
          <rect x="430" y="46" width="170" height="290" fill="#e0c485"/>
          <path d="M430 46H600V68H430Z" fill="#a95f4b"/>
          <rect x="430" y="68" width="170" height="14" fill="#f4dfbe" opacity="0.55"/>
          ${[0, 1, 2, 3, 4].map((row) => [0, 1].map((col) => `
            <path d="M${450 + col * 66} ${96 + row * 48}h34v36h-34Z" fill="#678388"/>
            <path d="M${450 + col * 66} ${96 + row * 48}h34v36h-34Z" fill="#fff0d5" opacity="0.16"/>
            <path d="M${467 + col * 66} ${96 + row * 48}V${132 + row * 48}" stroke="#f5deb9" stroke-width="2" opacity="0.45"/>
            <rect x="${443 + col * 66}" y="${132 + row * 48}" width="48" height="4" fill="#f4dcb7"/>
          `).join("")).join("")}
        </g>
        <g>
          <path d="M168 260Q300 182 442 260V292Q300 230 168 292Z" fill="#cdb99c"/>
          <path d="M180 268Q300 198 430 268" fill="none" stroke="#f1e2cc" stroke-width="7" opacity="0.85"/>
          <path d="M182 280Q300 218 428 280" fill="none" stroke="#8e7c69" stroke-width="2" opacity="0.45"/>
        </g>
        <path d="M0 330H600V420H0Z" fill="url(#${u}water)"/>
        <path d="M0 334C150 324 416 326 600 336V352C428 342 176 342 0 352Z" fill="#d9e4d9" opacity="0.17"/>
        <g stroke-linecap="round" opacity="0.55">
          <path d="M86 344V400" stroke="#795342" stroke-width="8"/><path d="M86 356H86" stroke="#f0d2a4" stroke-width="10"/>
          <path d="M116 352V406" stroke="#e3d2b6" stroke-width="7"/><path d="M116 372H116" stroke="#c35f4e" stroke-width="9"/>
          <path d="M502 350V414" stroke="#6e4d40" stroke-width="8"/><path d="M502 366H502" stroke="#f1d4a7" stroke-width="10"/>
        </g>
        <g fill="none" stroke="#e9d9c4" stroke-width="2.4" opacity="0.35">
          <path d="M20 372H164"/><path d="M48 390H210"/><path d="M430 378H586"/><path d="M468 398H560"/>
        </g>
        <g fill="#f8efe2" opacity="0.9">
          <ellipse cx="214" cy="72" rx="7" ry="3.5"/><path d="M210 70q-8-8-14-4q7 1 10 6Z"/>
          <ellipse cx="234" cy="82" rx="6" ry="3"/><path d="M230 80q-6-7-12-3q6 1 9 5Z"/>
        </g>
        <g transform="translate(296 360)">
          <path d="M-12 32C26 44 126 40 188 14C170 42 118 58 60 58C24 58 -2 48 -12 32Z" fill="#2e3338"/>
          <path d="M-12 32C-20 20 -34 16 -44 8C-26 6 -8 12 0 22Z" fill="#2e3338"/>
          <rect x="84" y="2" width="4" height="29" fill="#2e3338"/>
          <circle cx="86" cy="-2" r="5" fill="#e9c9a2"/>
          <path d="M86 2L100 -26" stroke="#2e3338" stroke-width="3" stroke-linecap="round"/>
          <path d="M86 4L108 38" stroke="#5f4c3f" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M100 -28L108 -50" stroke="#2e3338" stroke-width="3" stroke-linecap="round"/>
          <path d="M100 -26L112 -20L106 -10" fill="#3c4246"/>
        </g>
        <rect width="600" height="420" fill="#ffd2a4" opacity="0.05"/>
      `;
    },

    /* 圣托里尼 · 蓝顶白墙 */
    dome(u) {
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#76b7d1"/><stop offset="0.6" stop-color="#b6dce1"/><stop offset="1" stop-color="#e7efdd"/>
          </linearGradient>
          <linearGradient id="${u}sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#4b9bb6"/><stop offset="1" stop-color="#2c7092"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${circle(106, 92, 64, "#ffedb8", 'opacity="0.35"')}
        ${circle(106, 92, 32, "#fff1c8")}
        ${clouds([[222, 76, 0.9, 0.65], [462, 124, 0.72, 0.5]])}
        <path d="M0 234H600V282H0Z" fill="url(#${u}sea)"/>
        <path d="M0 232C120 226 222 232 328 230C436 228 522 232 600 228V242H0Z" fill="#e9f1e7" opacity="0.65"/>
        <g stroke="#cbe8e8" stroke-width="2.4" stroke-linecap="round" opacity="0.55">
          <path d="M48 266H144"/><path d="M236 276H342"/><path d="M408 258H500"/><path d="M300 300H370"/>
        </g>
        <g opacity="0.86">
          <path d="M344 242C382 206 438 192 486 202C530 210 560 228 584 244V310H344Z" fill="#8b9b7f"/>
          <path d="M352 248C394 226 458 220 512 238C544 248 566 258 588 270V342H352Z" fill="#b8b595"/>
        </g>
        <g transform="translate(288 146)">
          <path d="M40 134V62Q92 14 144 62V134Z" fill="#f7f2e7"/>
          <path d="M40 62Q92 14 144 62Q92 38 40 62Z" fill="#2b78a0"/>
          <path d="M55 62Q92 30 129 62Z" fill="#3c8eb6"/>
          <path d="M92 24V10" stroke="#e6dbc6" stroke-width="5"/>
          <rect x="86" y="6" width="12" height="6" fill="#e8c16d"/>
          <path d="M78 134V88Q92 70 106 88V134Z" fill="#497a8c"/>
          <rect x="30" y="132" width="126" height="14" rx="2" fill="#e7decc"/>
          <rect x="62" y="78" width="16" height="26" rx="8" fill="#3c8eb6" opacity="0.8"/>
          <rect x="116" y="78" width="16" height="26" rx="8" fill="#3c8eb6" opacity="0.8"/>
          <path d="M156 150V88H196V150Z" fill="#f4eee2"/>
          <path d="M150 88L176 62L202 88Z" fill="#2f7fa6"/>
          <path d="M170 112Q176 102 182 112V132H170Z" fill="#5b8d9d"/>
          <rect x="170" y="44" width="12" height="26" fill="#f4eee2"/>
          <path d="M166 44Q176 30 186 44Z" fill="#2f7fa6"/>
        </g>
        <g>
          <path d="M36 300V212H112V300Z" fill="#f6f1e7"/>
          <path d="M28 212L74 174L120 212Z" fill="#eee7d9"/>
          <rect x="54" y="230" width="18" height="30" rx="9" fill="#4082a1"/>
          <rect x="84" y="230" width="14" height="30" rx="7" fill="#4c8fab" opacity="0.85"/>
          <path d="M128 300V244H182V300Z" fill="#f3eee5"/>
          <path d="M122 244L155 216L188 244Z" fill="#e3d9c8"/>
          <rect x="144" y="258" width="16" height="28" rx="5" fill="#4c8fab"/>
        </g>
        <g>
          <path d="M436 336V262H500V336Z" fill="#f7f2e8"/>
          <path d="M428 262L468 228L508 262Z" fill="#ede4d5"/>
          <rect x="452" y="282" width="18" height="28" rx="9" fill="#3d82a1"/>
          <path d="M508 336V280H566V336Z" fill="#f2ede4"/>
          <path d="M502 280L538 252L574 280Z" fill="#e5dccd"/>
          <rect x="530" y="294" width="16" height="26" rx="8" fill="#4285a4"/>
        </g>
        <g>
          <path d="M198 420C212 370 256 342 306 334C336 328 364 334 384 344" fill="none" stroke="#d7c8af" stroke-width="16" opacity="0.8"/>
          <g fill="#e996b6">
            ${[[205, 360, 14], [224, 344, 12], [244, 332, 16], [268, 324, 13], [288, 330, 10], [236, 352, 9], [260, 340, 9], [326, 332, 11], [346, 330, 12], [364, 338, 9], [194, 382, 10]]
              .map(([x, y, r]) => circle(x, y, r, "#e89ab7")).join("")}
          </g>
          <g fill="#f7c3d2" opacity="0.9">
            ${[[212, 352, 7], [240, 338, 8], [264, 326, 7], [282, 334, 6], [334, 330, 6], [356, 332, 7], [376, 342, 6]]
              .map(([x, y, r]) => circle(x, y, r, "#f7c3d2")).join("")}
          </g>
        </g>
        <path d="M0 420V356C60 338 112 354 154 374C198 394 236 412 274 420Z" fill="#f4efe4"/>
        <path d="M0 420V392C44 380 84 392 120 420Z" fill="#e4d9c7"/>
        <g fill="none" stroke="#7a8b82" stroke-width="2" stroke-linecap="round" opacity="0.6">
          <path d="M420 56q7-7 14 0q7-7 14 0"/><path d="M470 74q5-6 10 0q5-6 10 0"/>
        </g>
        <rect width="600" height="420" fill="#eaf5ee" opacity="0.04"/>
      `;
    },

    /* 冰岛 · 极光与黑沙滩 */
    aurora(u) {
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#0c1a2e"/><stop offset="0.58" stop-color="#17344c"/><stop offset="1" stop-color="#35576b"/>
          </linearGradient>
          <linearGradient id="${u}aurora" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#7de2bc" stop-opacity="0"/><stop offset="0.24" stop-color="#79e4b8" stop-opacity="0.82"/>
            <stop offset="0.55" stop-color="#a8e9d3" stop-opacity="0.55"/><stop offset="0.8" stop-color="#63cac8" stop-opacity="0.7"/><stop offset="1" stop-color="#63cac8" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="${u}aurora2" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#6fb8de" stop-opacity="0"/><stop offset="0.32" stop-color="#86e1cf" stop-opacity="0.58"/>
            <stop offset="0.64" stop-color="#8fcfec" stop-opacity="0.46"/><stop offset="1" stop-color="#7e9fe1" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="${u}lagoon" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#2f5568"/><stop offset="1" stop-color="#0d1e2c"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${stars(103, 70, 0, 600, 8, 260)}
        <path d="M30 78L96 64L158 80L210 70" fill="none" stroke="#fff6de" stroke-width="2" opacity="0.7"/>
        <g opacity="0.9">
          <path d="M-40 190C80 100 130 86 214 58C304 28 382 42 462 78C530 108 582 160 648 150L648 216C564 224 494 164 414 130C338 98 262 84 196 116C130 148 92 188 -40 248Z" fill="url(#${u}aurora)" opacity="0.84"/>
          <path d="M-20 220C104 154 152 110 260 88C360 68 444 104 520 150C574 182 614 200 644 204L644 250C554 238 492 198 424 162C350 124 280 106 218 130C150 156 102 202 -20 266Z" fill="url(#${u}aurora2)" opacity="0.58"/>
          <path d="M30 88C140 42 218 52 306 64C386 76 444 114 520 102C552 96 580 78 610 60L610 92C572 116 540 130 506 130C434 130 376 96 304 84C214 70 140 64 30 112Z" fill="url(#${u}aurora)" opacity="0.36"/>
        </g>
        <g opacity="0.12" fill="#8fe3cf">
          <path d="M96 30C112 120 84 184 108 262C132 194 120 104 132 30Z"/>
          <path d="M262 24C278 132 246 172 264 248C294 170 280 102 292 24Z"/>
          <path d="M432 42C446 122 420 168 440 226C464 160 454 98 460 42Z"/>
        </g>
        <path d="M0 304L78 250L138 276L214 206L274 258L336 222L402 270L478 228L548 266L600 246V336H0Z" fill="#172d3e"/>
        <path d="M198 222L214 206L232 224L220 217L213 226L206 215Z" fill="#c9d9dc" opacity="0.7"/>
        <path d="M466 242L478 228L492 246L482 239L476 248L470 238Z" fill="#c9d9dc" opacity="0.55"/>
        <path d="M0 338C100 316 180 326 268 330C360 320 438 324 520 334C552 338 578 340 600 336V420H0Z" fill="url(#${u}lagoon)"/>
        <g fill="#7ee0c2" opacity="0.19">
          <path d="M96 352H206L178 366H76Z"/><path d="M326 360H454L430 376H306Z"/><path d="M480 344H584L560 356H456Z"/>
        </g>
        <g stroke="#a7e2d5" stroke-width="2.2" opacity="0.4" stroke-linecap="round">
          <path d="M128 382H208"/><path d="M368 390H448"/><path d="M486 378H550"/><path d="M40 404H116"/>
        </g>
        <path d="M0 420V374C50 352 94 364 132 382C172 400 206 412 246 420Z" fill="#0c1721"/>
        <path d="M600 420V366C560 360 520 374 484 394C454 408 426 418 398 420Z" fill="#0c1721"/>
        <g transform="translate(424 362)">
          ${circle(31, 28, 34, "#ffc46e", 'opacity="0.28"')}
          <path d="M0 40L31 0L62 40Z" fill="#d68a45"/>
          <path d="M31 0L62 40H31Z" fill="#c07637"/>
          <path d="M31 40V18L47 40Z" fill="#3b2e27"/>
          ${circle(38, 31, 5, "#ffd68f")}
        </g>
        <rect width="600" height="420" fill="#0b1e31" opacity="0.06"/>
      `;
    },

    /* 撒哈拉 · 星夜与驼队 */
    desert(u) {
      return `
        <defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#252950"/><stop offset="0.42" stop-color="#6d4a6b"/><stop offset="0.76" stop-color="#e2916f"/><stop offset="1" stop-color="#f5ba7e"/>
          </linearGradient>
          <linearGradient id="${u}dune1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#cf8160"/><stop offset="1" stop-color="#9d5b4c"/>
          </linearGradient>
          <linearGradient id="${u}dune2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#a75f4d"/><stop offset="1" stop-color="#5e3c45"/>
          </linearGradient>
          <clipPath id="${u}sunClip"><rect x="90" y="190" width="160" height="58"/></clipPath>
        </defs>
        <rect width="600" height="420" fill="url(#${u}sky)"/>
        ${stars(47, 54, 0, 600, 6, 170)}
        ${circle(470, 68, 30, "#fff1c6")}
        ${circle(483, 60, 27, "#323154")}
        ${circle(170, 258, 98, "#ffd79c", 'opacity="0.28"')}
        ${clouds([[330, 212, 1.1, 0.28], [86, 188, 0.72, 0.23]])}
        <g clip-path="url(#${u}sunClip)">${circle(170, 258, 60, "#ffdd9f")}</g>
        <path d="M0 300C92 250 172 270 252 292C334 268 408 258 488 282C536 294 570 300 600 296V350H0Z" fill="url(#${u}dune1)"/>
        <path d="M0 330C104 292 188 306 278 326C356 306 438 304 512 320C552 328 578 330 600 328V374H0Z" fill="url(#${u}dune2)"/>
        <path d="M0 374C106 340 198 356 286 368C380 352 464 356 540 370C564 374 586 376 600 374V420H0Z" fill="#3c2d3b"/>
        <g fill="none" stroke="#e6aa7b" stroke-width="2.2" stroke-linecap="round" opacity="0.34">
          <path d="M40 380C128 356 204 372 270 382"/><path d="M340 390C410 370 470 372 540 384"/><path d="M94 402C160 386 218 394 266 402"/>
        </g>
        <g transform="translate(250 300)" fill="#2c2839">
          <g>
            <path d="M0 56C4 42 10 34 18 31C18 18 26 16 30 24C36 14 44 16 48 24C56 18 64 24 62 34C70 38 72 48 74 56L82 56L82 62H12L18 48L0 56Z"/>
            <path d="M76 52L88 47L96 49L88 54L82 58Z"/>
            <path d="M20 54L18 70H24L30 56ZM44 54L42 70H48L54 56ZM62 54L60 70H66L70 56Z"/>
          </g>
          <g transform="translate(106 10) scale(0.86)">
            <path d="M0 56C4 42 10 34 18 31C18 18 26 16 30 24C36 14 44 16 48 24C56 18 64 24 62 34C70 38 72 48 74 56L82 56L82 62H12L18 48L0 56Z"/>
            <path d="M76 52L88 47L96 49L88 54L82 58Z"/>
            <path d="M20 54L18 70H24L30 56ZM44 54L42 70H48L54 56ZM62 54L60 70H66L70 56Z"/>
            <path d="M96 52L100 12" stroke="#2c2839" stroke-width="5"/>
            <circle cx="100" cy="10" r="7"/>
          </g>
          <g transform="translate(212 14) scale(0.78)">
            <path d="M0 56C4 42 10 34 18 31C18 18 26 16 30 24C36 14 44 16 48 24C56 18 64 24 62 34C70 38 72 48 74 56L82 56L82 62H12L18 48L0 56Z"/>
            <path d="M76 52L88 47L96 49L88 54L82 58Z"/>
            <path d="M20 54L18 70H24L30 56ZM44 54L42 70H48L54 56ZM62 54L60 70H66L70 56Z"/>
          </g>
        </g>
        <g transform="translate(82 328)" fill="#332c3b">
          <path d="M0 48L58 -28L116 48Z"/>
          <path d="M58 -28L116 48H58Z" opacity="0.6"/>
          <path d="M50 48L58 28L70 48Z" fill="#ffd38d"/>
          <path d="M0 48H122" stroke="#332c3b" stroke-width="4"/>
        </g>
        ${circle(113, 366, 26, "#ffc97d", 'opacity="0.26"')}
        <path d="M0 420V400C58 384 112 392 166 408C206 418 240 420 272 420Z" fill="#261f2c"/>
        <rect width="600" height="420" fill="#f9b47d" opacity="0.04"/>
      `;
    }
  };

  const moods = {
    dawn(u) {
      return `
        <defs>
          <linearGradient id="${u}dawn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ffb18f" stop-opacity=".34"/>
            <stop offset=".55" stop-color="#ffd8b6" stop-opacity=".15"/>
            <stop offset="1" stop-color="#fff0d2" stop-opacity=".04"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}dawn)"/>
        <g fill="none" stroke="#80675a" stroke-width="2.5" stroke-linecap="round" opacity=".5">
          <path d="M420 110q8-9 16 0q8-9 16 0"/><path d="M458 132q6-7 12 0q6-7 12 0"/>
        </g>`;
    },
    dusk(u) {
      return `
        <defs>
          <linearGradient id="${u}dusk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ff9f6d" stop-opacity=".42"/>
            <stop offset=".58" stop-color="#d77d83" stop-opacity=".22"/>
            <stop offset="1" stop-color="#3d3261" stop-opacity=".4"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}dusk)"/>`;
    },
    night(u) {
      const stars = Array.from({ length: 34 }, (_, index) => {
        const x = (index * 137 + 43) % 592 + 4;
        const y = (index * 79 + 29) % 220 + 8;
        const r = index % 5 === 0 ? 2 : 1.1;
        return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff4d0" opacity="${(0.35 + (index % 4) * 0.16).toFixed(2)}"/>`;
      }).join("");
      return `
        <defs>
          <linearGradient id="${u}night" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#172640" stop-opacity=".55"/>
            <stop offset=".65" stop-color="#263b57" stop-opacity=".48"/>
            <stop offset="1" stop-color="#101b2e" stop-opacity=".66"/>
          </linearGradient>
        </defs>
        <rect width="600" height="420" fill="url(#${u}night)"/>
        ${stars}
        <g opacity=".9">
          <circle cx="488" cy="88" r="34" fill="#f3e5ae"/>
          <circle cx="503" cy="76" r="34" fill="#263b57"/>
        </g>`;
    },
    rain(u) {
      const drops = Array.from({ length: 55 }, (_, index) => {
        const x = (index * 71 + 17) % 630 - 15;
        const y = (index * 43 + 11) % 430;
        const length = 16 + (index % 4) * 5;
        return `<path d="M${x} ${y}l-8 ${length}" stroke="#e8f1f6" stroke-width="1.6" stroke-linecap="round" opacity="${(0.27 + (index % 3) * 0.09).toFixed(2)}"/>`;
      }).join("");
      return `
        <rect width="600" height="420" fill="#526878" opacity=".28"/>
        <g>${drops}</g>`;
    }
  };

  function render(scene) {
    counter += 1;
    const uid = `sc${counter}-`;
    const raw = String(scene || "");
    const [base, mood] = raw.split("--");
    const builder = builders[base] || builders.lake;
    const overlay = mood && moods[mood] ? moods[mood](uid) : "";
    return `<svg class="scene-svg" viewBox="0 0 600 420" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${builder(uid)}${overlay}</svg>`;
  }

  root.Scenes = { render, available: Object.keys(builders), moods: Object.keys(moods) };
})(typeof window !== "undefined" ? window : globalThis);

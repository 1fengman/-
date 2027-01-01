/**
 * 立绘装饰。所有装饰都用内联 SVG 画在 569 × 752 的立绘画布上，
 * 不依赖额外图片，离线也能显示。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FoujieDecorations = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const flower = (cx, cy, r, petal, center) => `
    <g>
      ${[0, 72, 144, 216, 288].map((angle) => {
        const x = cx + Math.cos((angle * Math.PI) / 180) * r;
        const y = cy + Math.sin((angle * Math.PI) / 180) * r;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 0.72).toFixed(1)}" fill="${petal}"/>`;
      }).join("")}
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.5).toFixed(1)}" fill="${center}"/>
    </g>`;

  const leaf = (x, y, angle, scale = 1, color = "#78a16a") => `
    <ellipse cx="${x}" cy="${y}" rx="${(15 * scale).toFixed(1)}" ry="${(7 * scale).toFixed(1)}"
      transform="rotate(${angle} ${x} ${y})" fill="${color}" opacity=".88"/>`;

  const SVG_ITEMS = {
    head: [
      {
        id: "",
        name: "清爽",
        emoji: "·",
        svg: ""
      },
      {
        id: "flower-crown",
        name: "花环",
        emoji: "🌸",
        svg: `
          <g class="deco-flower-crown">
            <path d="M105 173 Q190 89 285 66 Q380 89 465 173" fill="none" stroke="#5c8a57" stroke-width="9" stroke-linecap="round" opacity=".72"/>
            ${leaf(153, 128, -38, 1.1)}
            ${leaf(220, 86, -58, 0.9, "#8aae72")}
            ${leaf(350, 86, 58, 0.9, "#8aae72")}
            ${leaf(418, 128, 38, 1.1)}
            ${flower(112, 177, 17, "#f1a5ae", "#f8df86")}
            ${flower(185, 106, 20, "#f7c0bd", "#f4d76e")}
            ${flower(285, 60, 23, "#f2a5aa", "#f7dc78")}
            ${flower(385, 106, 20, "#f8c8b9", "#f4d76e")}
            ${flower(458, 177, 17, "#f1a5ae", "#f8df86")}
          </g>`
      },
      {
        id: "crown",
        name: "小皇冠",
        emoji: "👑",
        svg: `
          <g transform="translate(212 20)">
            <path d="M0 88 L12 21 L43 57 L72 5 L101 57 L132 21 L144 88 Z" fill="#f4ca57" stroke="#b67d29" stroke-width="5" stroke-linejoin="round"/>
            <path d="M2 84 H142" stroke="#fff0a8" stroke-width="4" opacity=".8"/>
            <rect x="-4" y="83" width="152" height="20" rx="8" fill="#e9b240" stroke="#b67d29" stroke-width="4"/>
            <circle cx="20" cy="93" r="4.5" fill="#e78070"/>
            <circle cx="48" cy="69" r="5" fill="#f6e4c1"/>
            <circle cx="72" cy="91" r="5.5" fill="#e78070"/>
            <circle cx="101" cy="69" r="5" fill="#f6e4c1"/>
            <circle cx="126" cy="93" r="4.5" fill="#e78070"/>
            <circle cx="72" cy="12" r="7" fill="#fff2b0" stroke="#b67d29" stroke-width="2"/>
          </g>`
      },
      {
        id: "cat-ears",
        name: "猫耳",
        emoji: "🐱",
        svg: `
          <g class="deco-cat-ears">
            <path d="M112 184 L153 49 L243 137 Z" fill="#343a45" stroke="#252a32" stroke-width="5" stroke-linejoin="round"/>
            <path d="M133 159 L159 83 L214 137 Z" fill="#f0b3b8"/>
            <path d="M458 184 L417 49 L327 137 Z" fill="#343a45" stroke="#252a32" stroke-width="5" stroke-linejoin="round"/>
            <path d="M437 159 L411 83 L356 137 Z" fill="#f0b3b8"/>
          </g>`
      },
      {
        id: "beret",
        name: "贝雷帽",
        emoji: "🎩",
        svg: `
          <g transform="translate(145 23) rotate(-10 145 70)">
            <ellipse cx="145" cy="67" rx="150" ry="48" fill="#c55e5a" stroke="#9e4340" stroke-width="5"/>
            <path d="M12 80 Q140 22 282 78" fill="none" stroke="#e38c83" stroke-width="6" opacity=".6"/>
            <path d="M145 22 Q160 1 179 7" fill="none" stroke="#8b3b39" stroke-width="6" stroke-linecap="round"/>
            <circle cx="181" cy="8" r="7" fill="#8b3b39"/>
          </g>`
      },
      {
        id: "hair-bow",
        name: "蝴蝶结",
        emoji: "🎀",
        svg: `
          <g transform="translate(411 80) rotate(17)">
            <path d="M0 38 C-28 2 -99 -5 -100 48 C-101 92 -26 84 0 38 Z" fill="#e68d8b" stroke="#a75250" stroke-width="4"/>
            <path d="M0 38 C28 2 99 -5 100 48 C101 92 26 84 0 38 Z" fill="#e68d8b" stroke="#a75250" stroke-width="4"/>
            <path d="M0 39 C-15 58 -59 49 -58 32 C-55 20 -21 24 0 39 Z" fill="#f6bcb3" opacity=".75"/>
            <path d="M0 39 C15 58 59 49 58 32 C55 20 21 24 0 39 Z" fill="#f6bcb3" opacity=".75"/>
            <circle cx="0" cy="39" r="16" fill="#f1a5a2" stroke="#a75250" stroke-width="4"/>
          </g>`
      },
      {
        id: "halo",
        name: "小光环",
        emoji: "✨",
        svg: `
          <g>
            <ellipse cx="285" cy="34" rx="92" ry="20" fill="none" stroke="#f0c655" stroke-width="10" opacity=".92"/>
            <ellipse cx="285" cy="34" rx="92" ry="20" fill="none" stroke="#fff4bf" stroke-width="4"/>
          </g>`
      }
    ],
    neck: [
      {
        id: "",
        name: "清爽",
        emoji: "·",
        svg: ""
      },
      {
        id: "scarf",
        name: "针织围巾",
        emoji: "🧣",
        svg: `
          <g>
            <path d="M128 376 Q285 435 442 376 L461 436 Q285 499 109 436 Z" fill="#d98f6e" stroke="#a9644c" stroke-width="5" stroke-linejoin="round"/>
            <path d="M150 395 Q285 447 420 395" fill="none" stroke="#f0b391" stroke-width="5" opacity=".75"/>
            <path d="M355 454 Q405 470 410 573 L465 560 Q457 462 438 431 Z" fill="#df9b79" stroke="#a9644c" stroke-width="5" stroke-linejoin="round"/>
            <path d="M381 476 L433 466 M386 502 L437 491 M391 528 L441 516" stroke="#f1b89b" stroke-width="4" opacity=".72"/>
          </g>`
      },
      {
        id: "bowtie",
        name: "小领结",
        emoji: "🎀",
        svg: `
          <g transform="translate(285 417)">
            <path d="M0 0 L-78 -39 L-78 39 Z" fill="#446f8f" stroke="#2f4d66" stroke-width="4"/>
            <path d="M0 0 L78 -39 L78 39 Z" fill="#446f8f" stroke="#2f4d66" stroke-width="4"/>
            <path d="M0 0 L-58 -22 L-58 22 Z" fill="#6e98b5" opacity=".62"/>
            <path d="M0 0 L58 -22 L58 22 Z" fill="#6e98b5" opacity=".62"/>
            <circle cx="0" cy="0" r="17" fill="#365a75" stroke="#2f4d66" stroke-width="4"/>
          </g>`
      },
      {
        id: "pearls",
        name: "珍珠项链",
        emoji: "📿",
        svg: `
          <g>
            <path d="M154 397 Q285 531 416 397" fill="none" stroke="#d7c49f" stroke-width="4"/>
            ${[[170, 415], [190, 440], [215, 460], [245, 474], [285, 480], [325, 474], [355, 460], [380, 440], [400, 415]]
              .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#f6ead0" stroke="#cbb78c" stroke-width="2"/>`).join("")}
            <circle cx="285" cy="503" r="17" fill="#f5e6c2" stroke="#c2aa77" stroke-width="3"/>
            <circle cx="280" cy="497" r="4" fill="#fffaf0" opacity=".75"/>
          </g>`
      }
    ],
    back: [
      {
        id: "",
        name: "清爽",
        emoji: "·",
        svg: ""
      },
      {
        id: "wings",
        name: "天使翅膀",
        emoji: "🪶",
        svg: `
          <g opacity=".96">
            <path d="M143 360 C105 298 53 267 17 292 C45 313 50 343 63 379 C88 357 85 391 91 429 C112 404 132 407 151 428 C159 402 161 381 143 360 Z" fill="#fff9ec" stroke="#d5c3a2" stroke-width="4" stroke-linejoin="round"/>
            <path d="M427 360 C465 298 517 267 553 292 C525 313 520 343 507 379 C482 357 485 391 479 429 C458 404 438 407 419 428 C411 402 409 381 427 360 Z" fill="#fff9ec" stroke="#d5c3a2" stroke-width="4" stroke-linejoin="round"/>
            <path d="M90 320 C58 326 38 342 30 362 M104 349 C77 357 61 370 55 389 M448 320 C480 326 500 342 508 362 M434 349 C461 357 477 370 483 389" fill="none" stroke="#e5d6b8" stroke-width="3" stroke-linecap="round"/>
          </g>`
      },
      {
        id: "cape",
        name: "小披风",
        emoji: "🧥",
        svg: `
          <g>
            <path d="M170 405 Q81 491 83 657 Q184 629 285 645 Q386 629 487 657 Q489 491 400 405 Z" fill="#b85a57" stroke="#8c403e" stroke-width="5" stroke-linejoin="round"/>
            <path d="M114 548 Q285 591 456 548" fill="none" stroke="#d98378" stroke-width="5" opacity=".65"/>
            <path d="M118 620 Q285 662 452 620" fill="none" stroke="#8c403e" stroke-width="4" opacity=".4"/>
          </g>`
      }
    ]
  };

  const GROUPS = {
    head: { title: "头饰", hint: "花环、皇冠、猫耳、帽子和小光环", items: SVG_ITEMS.head },
    neck: { title: "颈饰", hint: "围巾、领结和珍珠", items: SVG_ITEMS.neck },
    back: { title: "背饰", hint: "翅膀和小披风", items: SVG_ITEMS.back }
  };

  const SLOT_ORIGINS = {
    head: "50% 20%",
    neck: "50% 58%",
    back: "50% 62%"
  };

  function normalize(value) {
    const current = value && typeof value === "object" ? value : {};
    return {
      back: typeof current.back === "string" ? current.back : "",
      head: typeof current.head === "string" ? current.head : "",
      neck: typeof current.neck === "string" ? current.neck : ""
    };
  }

  function itemOf(slot, id) {
    return (SVG_ITEMS[slot] || []).find((item) => item.id === id) || null;
  }

  function normalizeTransform(input) {
    const source = input && typeof input === "object" ? input : {};
    const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
    const read = (key, fallback, minimum, maximum) => {
      const value = Number(source[key]);
      return Number.isFinite(value) ? clamp(value, minimum, maximum) : fallback;
    };
    return {
      x: read("x", 0, -30, 30),
      y: read("y", 0, -30, 30),
      scale: read("scale", 1, 0.4, 2.2)
    };
  }

  function renderSlot(decorations, slot, transform) {
    const current = normalize(decorations);
    const item = itemOf(slot, current[slot]);
    if (!item || !item.svg || !item.svg.trim()) return "";
    const { x, y, scale } = normalizeTransform(transform);
    const origin = SLOT_ORIGINS[slot] || "50% 50%";
    return `<svg class="deco-svg deco-svg--${slot}" data-decoration-layer="${slot}" viewBox="0 0 569 752" aria-hidden="true" focusable="false" style="transform: translate(${x}%, ${y}%) scale(${scale}); transform-origin: ${origin};">${item.svg}</svg>`;
  }

  function renderLayer(decorations, layer, transforms) {
    const nextTransforms = transforms && typeof transforms === "object" ? transforms : {};
    if (layer === "back") return renderSlot(decorations, "back", nextTransforms.back);
    return `${renderSlot(decorations, "head", nextTransforms.head)}${renderSlot(decorations, "neck", nextTransforms.neck)}`;
  }

  function summary(decorations) {
    const current = normalize(decorations);
    return ["head", "neck", "back"]
      .map((slot) => itemOf(slot, current[slot]))
      .filter((item) => item && item.id)
      .map((item) => item.name);
  }

  return {
    SVG_ITEMS,
    GROUPS,
    SLOT_ORIGINS,
    normalize,
    normalizeTransform,
    itemOf,
    renderSlot,
    renderLayer,
    summary
  };
});

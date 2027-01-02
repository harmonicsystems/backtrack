// The banjo lab's folk style (David, 2027-01-01: "Maybe we should have different options for technical manual versus
// skeuomorphic-folk"): the page's own neck as a real banjo. A rosewood board with pearl and nickel, and a calfskin head under
// its hoop. It lies behind the strings and the fingers, which the page draws and lights as in the technical style, so the two
// never disagree about a note. Drawn once: every colour is one of the page's variables (light, dark, Night). No settings.
const HEAD = { x:170, y:409.8, a:165, b:136 };                        // the ellipse the page's own arc follows
const arc = d => { const a = HEAD.a + d, b = HEAD.b + d, x = a * Math.sqrt(1 - ((HEAD.y - 396) / b) ** 2); return `M${(HEAD.x - x).toFixed(1)} 396A${a} ${b} 0 0 1 ${(HEAD.x + x).toFixed(1)} 396`; };
const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };   // (the same grain every time)
const BOARD = 'M100 42H290V330H50V236Q50 226 62 226H100Z', PEGHEAD = 'M97 42C97 28 91 16 90 -6H300C299 16 293 28 293 42Z';
// a pearl star, as inlaid between the middle strings
const star = (x, y, r) => { let d = ''; for(let i = 0; i < 8; i++){ const a = i * Math.PI / 4, k = i % 2 ? r * .36 : r; d += `${i ? 'L' : 'M'}${(x + k * Math.sin(a) * .8).toFixed(1)} ${(y - k * Math.cos(a)).toFixed(1)}`; } return d + 'Z'; };

export function drawBanjo(neck, put, { X, strings }){
  const g = put(neck, 'g', { class:'wood', 'aria-hidden':true }), defs = put(g, 'defs'), rnd = dice(5);
  const fade = (id, at, stops, tag = 'linearGradient') => { const e = put(defs, tag, { id, gradientUnits:'userSpaceOnUse', ...at }); for(const [o, c, a] of stops) put(e, 'stop', { offset:o, style:`stop-color:var(--${c})${a == null ? '' : `;stop-opacity:${a}`}` }); };
  fade('bjwood', { x1:50, x2:290, y1:0, y2:0 }, [[0, 'wood-lo'], [.08, 'wood'], [.45, 'wood-hi'], [.9, 'wood'], [1, 'wood-lo']]);
  fade('bjpeg', { x1:0, x2:0, y1:-6, y2:42 }, [[0, 'wood-lo'], [1, 'peg']]);
  fade('bjnickel', { x1:0, x2:340, y1:0, y2:0 }, [[0, 'metal-lo'], [.1, 'metal-hi'], [.2, 'metal'], [.38, 'metal-hi'], [.55, 'metal'], [.7, 'metal-hi'], [.86, 'metal-lo'], [.94, 'metal-hi'], [1, 'metal-lo']]);
  fade('bjskin', { cx:150, cy:360, r:190 }, [[0, 'skin-hi'], [.55, 'skin'], [1, 'skin-lo']], 'radialGradient');
  fade('bjworn', { cx:232, cy:330, r:60 }, [[0, 'skin-lo', .6], [.35, 'skin-lo', .38], [.7, 'skin-lo', .1], [1, 'skin-lo', 0]], 'radialGradient');
  fade('bjpearl', { x1:184, x2:206, y1:130, y2:236 }, [[0, 'pearl'], [.3, 'pearl2'], [.5, 'pearl'], [.75, 'pearl2'], [1, 'pearl']]);
  // the page's strings: bright over the wood, dark over the skin; a plucked one lights in the chord's own colour there
  fade('bjsteel', { x1:0, x2:0, y1:0, y2:384 }, [[0, 'steel-hi'], [.715, 'steel-hi'], [.745, 'steel-lo'], [1, 'steel-lo']]);
  fade('bjlit', { x1:0, x2:0, y1:0, y2:384 }, [[0, 'lit'], [.715, 'lit'], [.745, 'ci'], [1, 'ci']]);

  put(g, 'path', { d:BOARD, transform:'translate(4 5)', class:'shade' }); put(g, 'path', { d:PEGHEAD, transform:'translate(4 3)', class:'shade' });
  put(g, 'path', { d:PEGHEAD, fill:'url(#bjpeg)' });
  put(g, 'path', { d:'M55 231H44', class:'post' }); put(g, 'ellipse', { class:'knob', cx:34, cy:231, rx:10, ry:12.5 });      // the fifth string's own peg, on the side of the neck
  put(g, 'path', { d:BOARD, fill:'url(#bjwood)' });
  put(put(defs, 'clipPath', { id:'bjclip' }), 'path', { d:BOARD }); const grain = put(g, 'g', { 'clip-path':'url(#bjclip)' });
  for(let i = 0; i < 46; i++){
    const x = 50 + 240 * rnd(), k = () => (x + 9 * (rnd() - .5)).toFixed(1), dark = rnd() < .72;
    put(grain, 'path', { class: dark ? 'gr' : 'gl', d:`M${k()} 40C${k()} 110 ${k()} 170 ${k()} 226S${k()} 290 ${k()} 332`, 'stroke-width':(.5 + 1.5 * rnd()).toFixed(1), opacity:((dark ? .18 : .1) + .28 * rnd()).toFixed(2) });
  }
  put(g, 'path', { class:'bind', d:'M289 42V330M101 42V226H62Q51 226 51 236V330' });
  for(const y of [142, 222]) put(g, 'path', { class:'pearl', d:star(195, y, 11), fill:'url(#bjpearl)' });
  for(let f = 1; f <= 5; f++){ const x = f === 5 ? 52 : 102, y = 42 + f * 40; put(g, 'rect', { class:'shade', x, y:y + 1, width:288 - x, height:3 }); put(g, 'rect', { class:'wire', x, y:y - 2, width:288 - x, height:3.6, rx:1.6 }); put(g, 'rect', { class:'glint', x, y:y - 1.7, width:288 - x, height:1.1, rx:.5 }); }

  put(g, 'path', { d:arc(0) + 'Z', fill:'url(#bjskin)' }); put(g, 'path', { d:arc(0) + 'Z', fill:'url(#bjworn)' });
  for(const s of strings) if(s < 5) put(g, 'line', { class:'above', x1:X(s), y1:40, x2:X(s) + (X(s) - 195) * .07, y2:-6, 'stroke-width': s === 4 ? 2.4 : 1.5 });
  for(const s of strings) put(g, 'line', { class:'cast', x1:X(s) + 3, x2:X(s) + 3, y1: s === 5 ? 224 : 46, y2:333 });
  put(g, 'path', { d:arc(-7), class:'lip' }); put(g, 'path', { d:arc(0), class:'rim' }); put(g, 'path', { d:arc(0), class:'hoop' }); put(g, 'path', { d:arc(2), class:'shine' });
  for(const deg of [8, 20, 32, 148, 160, 172]){                       // the hooks that pull the head tight
    const t = deg * Math.PI / 180, x = HEAD.x + (HEAD.a + 8) * Math.cos(t), y = HEAD.y - (HEAD.b + 8) * Math.sin(t), h = put(g, 'g', { transform:`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(90 - deg).toFixed(0)})` });
    put(h, 'rect', { class:'hook', x:-2.6, y:-8, width:5.2, height:17, rx:2.4 }); put(h, 'rect', { class:'glint', x:-1.2, y:-6, width:1.2, height:13, rx:.6 });
  }
  put(g, 'path', { class:'shade', transform:'translate(2 3)', d:'M57 330H283V334L278 339H262L257 335H183L178 339H162L157 335H83L78 339H62L57 334Z' });
  put(g, 'path', { class:'maple', d:'M57 330H283V334L278 339H262L257 335H183L178 339H162L157 335H83L78 339H62L57 334Z' }); put(g, 'rect', { class:'ebony', x:57, y:328.6, width:226, height:2.8, rx:1 });
  put(g, 'rect', { class:'shade', x:96, y:44, width:198, height:4 }); put(g, 'rect', { class:'bone', x:96, y:37, width:198, height:8, rx:2 }); put(g, 'rect', { class:'bone', x:64, y:219, width:12, height:6, rx:1.5 });
  neck.insertBefore(g, neck.firstChild); return g;
}

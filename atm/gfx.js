// Пиксельная графика: всё рисуется кодом в одной палитре. Спрайты — строки «цвет x y w h» (цифры в base36).
(function (root) {
  'use strict';
  const G = root.Game;

  const PAL = {
    k: '#10151c', K: '#0b0f14', d: '#2b3746', D: '#1a222d', g: '#8b9bab', G: '#5c6b7a',
    w: '#e6edf3', W: '#b9c6d2', y: '#f2b134', Y: '#c9861f', o: '#e8823a', r: '#e5696b', R: '#a83e48',
    n: '#4cc38a', N: '#2e8c62', b: '#5aa9e6', B: '#2f6fb0', c: '#7fd6e0', p: '#b78ae6', P: '#7a56b0',
    t: '#8a5a3c', T: '#5c3b28', s: '#f0c9a0', e: '#d9c9a3', m: '#3f7d4e', M: '#2f5f3c',
  };

  const parsed = {};
  function ops(str) {
    return parsed[str] || (parsed[str] = str.split(' ').filter(Boolean).map(t => {
      const n = [...t.slice(1)].map(ch => parseInt(ch, 36));
      return [PAL[t[0]], n[0], n[1], n[2] || 1, n[3] || 1];
    }));
  }
  // flipW — ширина спрайта, если его надо отразить по горизонтали.
  function put(ctx, str, x, y, flipW) {
    for (const o of ops(str)) {
      ctx.fillStyle = o[0];
      ctx.fillRect(flipW ? x + flipW - o[1] - o[3] : x + o[1], y + o[2], o[3], o[4]);
    }
  }

  const ICONS = {
    pc: 'd11a7 c2285 w333 w342 G5821 g1992 k292 k492 k692 k892',
    kiosk: 'b306a B3061 c4242 k453 w5622 k58 y75 d4a41 d3b61',
    queue: 'd00c5 n1141 n1331 y7212 y9212 s0722 b0923 s5722 o5923 sa722 pa923',
    tablo: 'd01c8 K12a6 y3315 y533 y74 y553 y56 y573 n9313 G2912 G9912',
    psu: 'g12a8 k2366 G3444 g4522 y9313 r98 k1a2 k9a2',
    disk: 'G12a8 W2384 b3362 n98 k282 k582',
    phone: 'K307c B4246 G4642 r5321 d5a21',
    monitor: 'd11a7 K2285 B324 r86 G5822 g3a6',
    input: 'W0486 k15 k35 k55 k17 k37 k57 k284 w9535 ka512 Ga213',
    sound: 'g1424 g3316 g4218 k5216 y7414 y9218',
    atm: 'g208c B2082 c3363 d3733 k772 k792 n7a2',
    pos: 'G317b w5032 c4253 w46 w66 w86 w48 w68 w88 n4a y6a r8a',
    reader: 'd16a5 b3166 K3261 w463 k278',
    dispenser: 'd09c3 k1aa n12a6 N1212 Na212 N1712 Na712 w5422',
    printer: 'w3066 G414 G433 g15a6 k268 n99',
    screen: 'd11a8 c2286 w332 w34 d592 d3a6',
    crack: 'd11a8 c2286 d592 d3a6 k42 k53 k54 k65 k45 k76 k67 k36',
    pinpad: 'd207c n3152 w34 w54 w74 w36 w56 w76 w38 w58 w78 r3a y5a n7a',
    net: 'b5a22 b484 b39 b89 b356 b26 b96 b17 ba7 b228 b13 ba3 b04 bb4',
    wrench: 'g7023 g9332 g6333 g5522 g4622 g3722 g2822 g1922 g0a22 w7112 w5611 w3811 w1a11',
    gear: 'g404c g04c4 g2288 D4444',
    bug: 'g4142 r3367 R5327 g142 g942 g162 g962 g182 g982 w43 w73',
    skimmer: 'r11a6 r2782 r396 r4a4 r5b2 w5324 w582',
    cert: 'b11a6 b2782 b396 b4a4 b5b2 w45 w56 w65 w74 w83',
    plug: 'g3023 g7023 y2384 y3762 d5923',
    signal: 'G0824 G3626 G6428 r80 r91 ra2 rb3 rb0 ra1 r92 r83',
    jam: 'y3165 Y326 d05c3 k16a r39 r4a r59 r6a r79 r8a',
    money: 'y316a y13a6 y2288 Y434 Y44 Y454 Y76 Y474 w322',
    rep: 'y502 y512 y424 y434 y04c y15a y268 y376 y288 y293 y793 y1a3 y8a3 y1b2 y9b2',
    clock: 'w316a w13a6 w2288 k5314 k663',
    fire: 'r5022 r4242 r3463 r2684 r3a62 y5522 y4743 y5a2',
    van: 'w0386 w8544 c9522 o068 G2922 G8922',
    rival: 'P0386 P8544 c9522 y068 y1432 G2922 G8922',
    person: 'y4042 y322 s4234 s552 b2682 b18a4',
    medal: 'r3025 b7025 y3664 y4548 w5722',
    heart: 'r212 r812 r124 r724 r13a3 r268 r376 r484 r592 w23',
    zz: 'c115 c42 c33 c24 c155 c764 c97 c88 c794',
    map: 'm11aa b1142 e16a e611a r8322 r85',
    ticket: 't218b w3269 g4042 G444 G464 G483',
    box: 't13a8 e13a2 y5328',
    firm: 'g218b c3222 c7222 c3522 c7522 t5824',
    log: 'B11aa w2288 G346 G366 G384',
    gas: 'r225a w3332 k73 k8316 k892 d1b7',
    cart: 'w0231 w2395 g3418 g3618 w3917 g3a22 g8a22 n4132 r7132',
    bank: 'g502 g414 g228 g13a w2426 w5426 w8426 g1aa2',
    storm: 'g2173 g12a3 y652 y562 y474 y682 y592 y4a',
    news: 'w11aa k2282 G2544 G753 G773 G793',
    poach: 't14a7 T424 T43 T73 y5622',
    moon: 'y514 y423 y333 y3424 y383 y493 y5a4 w94 wa7',
    check: 'n162 n272 n382 n492 n582 n672 n762 n852 n942 na32',
    med: 'w1199 s1b91 r5227 r2572',
    cross: 'r222 r332 r442 r552 r662 r772 r882 r822 r732 r642 r462 r372 r282',
    warn: 'y5122 y4342 y3562 y2782 y19a2 k5424 k592',
    bang: 'r316a r13a6 r2288 w5225 w582',
    course: 'P3763 p434 p248 p05c p268 p474 ya614 y9a3',
    rest: 'w2466 w852 w9612 w882 t354 g3112 g6112 g1b8',
    lab: 't08c t1913 ta913 g2355 c3432 o863 y83 ya2 yb4',
    dispatcher: 'g218 g1214 ga214 w0534 w9534 g2912 g3a3 r6a',
    gps: 'r3066 r2184 r4642 r5822 w5222 G3b6',
    pin: 'b3066 b2184 b4642 b5822 w5222 G3b6',
    loan: 'n03c6 N03c N08c w5522 N24 N94 N27 N97',
    book: 't02c9 w1257 w6257 g5227 G243 G263 G743 G763 r9214',
    coffee: 'd2182 d23a6 k3341 r7311 k3543 W5521 w5622 n5721 K2981 g2a81',
    sofa: 'P13a4 p15a4 P0525 Pa525 k1a11 kaa11 M3432 M6432 y4422',
    cat: 'o2211 o7211 o2363 k3411 k6411 r5521 o3654 w4633 o8713 o9522 t2a81',
    cal: 'w12a9 r12a2 k3112 k8112 G362 G762 G382 G782',
    info: 'b316a b13a6 b2288 w532 w5524',
    plus: 'n5228 n2582',
    sound: 'w1424 w3316 w4218 w511a y7414 y9218',
    mute: 'g1424 g3316 g4218 g511a r74 r85 r96 ra7 ra4 r95 r86 r77',
    help: 'y316a y13a6 y2288 k434 k7412 k562 k582',
    list: 'w112 g417 w152 g457 w192 g497',
    star0: 'G502 G512 G424 G434 G04c G15a G268 G376 G288 G293 G793 G1a3 G8a3 G1b2 G9b2',
    rain: 'W4141 W2281 w13a2 g15a1 b2712 b5712 b8712 b3a12 b6a12 b9a12',
    snow: 'W4141 W2281 w13a2 g15a1 w27 w57 w87 w49 w79 wa9 w2b w5b w8b',
    ff: 'y1226 y3324 y4422 y6226 y8324 y9422',
    sun: 'y4444 y3562 y5326 y502 y5a2 y052 ya52 y22 y92 y29 y99',
  };

  const urls = {};
  function iconURL(name) {
    if (urls[name]) return urls[name];
    const c = document.createElement('canvas');
    c.width = c.height = 12;
    put(c.getContext('2d'), ICONS[name] || ICONS.info, 0, 0);
    return (urls[name] = c.toDataURL());
  }
  // Пиктограмма как <i>: картинки подключаются один раз стилями.
  function icon(name, size) {
    return `<i class="ic ic-${ICONS[name] ? name : 'info'}${size ? ' s' + size : ''}"></i>`;
  }
  function installCSS() {
    const st = document.createElement('style');
    st.textContent = Object.keys(ICONS).map(k => `.ic-${k}{background-image:url(${iconURL(k)})}`).join('');
    document.head.appendChild(st);
  }

  // ---------- Люди ----------
  const SKINS = [['#f6d3b0', '#d9a37c', '#7a2e2e'], ['#eab98f', '#c58c60', '#7a2e2e'], ['#c98d5e', '#a2683e', '#5e2020'], ['#96613c', '#744627', '#3a1512'], ['#6b4226', '#4d2d17', '#2b0f0d']];
  const HAIRS = ['#2a2018', '#5a3a22', '#a8742c', '#d9b65a', '#b5482a', '#9aa3ad'];
  const SHIRTS = [['#3b6ea5', '#2a5180'], ['#3f8a68', '#2c664c'], ['#b5653a', '#8a4a28'], ['#6a5fa8', '#4c4480']];
  const FEM = ['Sarah', 'Maria', 'Priya', 'Hannah', 'Olga', 'Rachel', 'Dolores'];
  const NEU = ['Sam', 'Wei', 'Devon'];
  const STYLES = { f: ['long', 'pony', 'bob', 'bun', 'long', 'curly'], n: ['short', 'part', 'bob', 'curly'], m: ['short', 'buzz', 'bald', 'part', 'curly', 'short'] };

  function hash(n) {
    let x = Math.imul(n | 0, 0x9E3779B1) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 0x2C1B3C6D) >>> 0; x ^= x >>> 12; x = Math.imul(x, 0x297A2D39) >>> 0; x ^= x >>> 15;
    return x >>> 0;
  }
  const strHash = str => { let h = 7; for (const ch of String(str)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0; return hash(h); };

  // Внешность по id (стабильна), набор причёсок — по имени, чтобы не спорить с ним.
  function look(p) {
    const h = hash(p.id * 7 + 3), first = String(p.name).split(' ')[0];
    const g = FEM.includes(first) ? 'f' : NEU.includes(first) ? 'n' : 'm';
    const hatRoll = (h >>> 10) % 10;
    return {
      skin: SKINS[h % 5], hair: HAIRS[(h >>> 3) % 6], style: STYLES[g][(h >>> 6) % STYLES[g].length],
      hat: hatRoll < 3 ? 'cap' : hatRoll === 3 ? 'beanie' : null,
      glasses: (h >>> 14) % 5 === 0,
      beard: g === 'm' && (h >>> 17) % 3 === 0 ? ((h >>> 19) % 2 ? 'beard' : 'stache') : null,
      shirt: SHIRTS[(h >>> 21) % 4],
    };
  }
  const mood = p => ({ sad: p.morale < 40, happy: p.morale >= 65, tired: p.fatigue >= 70 ? 2 : p.fatigue >= 45 ? 1 : 0 });

  function drawPortrait(ctx, L, m) {
    const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const [skin, shade, lip] = L.skin, H = L.hair, dark = '#1b1b22';
    R(0, 0, 16, 16, '#243141');
    R(2, 13, 12, 3, L.shirt[0]); R(3, 12, 10, 1, L.shirt[0]); R(2, 15, 12, 1, L.shirt[1]);
    R(6, 12, 4, 1, shade); R(6, 13, 1, 1, PAL.y); R(9, 13, 1, 1, PAL.y);
    R(4, 3, 8, 8, skin); R(5, 11, 6, 1, skin); R(5, 2, 6, 1, skin);
    R(3, 7, 1, 2, shade); R(12, 7, 1, 2, shade);
    const hair = (x, y, w, h) => { if (L.hat) { const cut = Math.max(0, 5 - y); y += cut; h -= cut; } if (h > 0) R(x, y, w, h, H); };
    const top = () => { hair(5, 1, 6, 1); hair(4, 2, 8, 2); hair(4, 4, 1, 1); hair(11, 4, 1, 1); };
    switch (L.style) {
      case 'short': top(); break;
      case 'buzz': hair(5, 2, 6, 1); hair(4, 3, 8, 1); break;
      case 'bald': R(6, 3, 2, 1, '#ffffff55'); break;
      case 'part': top(); hair(4, 4, 5, 1); break;
      case 'curly': hair(5, 0, 6, 1); hair(3, 1, 10, 3); hair(3, 4, 2, 2); hair(11, 4, 2, 2); break;
      case 'long': top(); hair(3, 3, 2, 10); hair(11, 3, 2, 10); break;
      case 'pony': top(); hair(12, 3, 2, 2); hair(13, 5, 2, 5); break;
      case 'bob': hair(5, 1, 6, 1); hair(3, 2, 10, 2); hair(3, 4, 2, 6); hair(11, 4, 2, 6); hair(5, 4, 6, 1); break;
      case 'bun': top(); hair(6, 0, 4, 1); hair(7, -1, 2, 1); break;
    }
    if (L.hat === 'cap') { R(5, 0, 6, 1, L.shirt[0]); R(4, 1, 8, 3, L.shirt[0]); R(3, 4, 10, 1, L.shirt[1]); R(7, 2, 2, 1, PAL.y); }
    if (L.hat === 'beanie') { R(5, 0, 6, 1, PAL.o); R(4, 1, 8, 3, PAL.o); R(3, 4, 10, 1, '#b55f24'); }
    // глаза
    if (m.tired === 2) { R(5, 7, 2, 1, dark); R(9, 7, 2, 1, dark); R(5, 8, 2, 1, shade); R(9, 8, 2, 1, shade); R(1, 5, 1, 2, PAL.c); }
    else if (m.tired === 1) { R(6, 6, 1, 1, shade); R(9, 6, 1, 1, shade); R(6, 7, 1, 1, dark); R(9, 7, 1, 1, dark); R(6, 8, 1, 1, shade); R(9, 8, 1, 1, shade); }
    else { R(6, 6, 1, 2, dark); R(9, 6, 1, 2, dark); }
    if (L.glasses) for (const x of [5, 7, 8, 10]) R(x, 6, 1, 2, '#d7e3ee');
    if (m.tired < 2) R(8, 8, 1, 1, shade);
    if (L.beard === 'beard') { R(4, 9, 1, 2, H); R(11, 9, 1, 2, H); R(5, 10, 6, 2, H); R(5, 9, 1, 1, H); R(10, 9, 1, 1, H); }
    if (L.beard === 'stache') R(6, 9, 4, 1, H);
    const lipC = L.beard === 'beard' ? skin : lip;
    if (m.sad) { R(6, 10, 4, 1, lipC); R(5, 11, 1, 1, lipC); R(10, 11, 1, 1, lipC); if (L.beard !== 'beard') { R(5, 5, 2, 1, shade); R(9, 5, 2, 1, shade); } }
    else if (m.happy) { R(6, 10, 4, 1, lipC); R(5, 9, 1, 1, lipC); R(10, 9, 1, 1, lipC); }
    else R(7, 10, 2, 1, lipC);
  }

  const faces = {};
  function portraitURL(p) {
    const m = mood(p), key = p.id + '|' + p.name + '|' + (m.sad ? 's' : m.happy ? 'h' : 'n') + m.tired;
    if (faces[key]) return faces[key];
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    drawPortrait(c.getContext('2d'), look(p), m);
    return (faces[key] = c.toDataURL());
  }
  function portrait(p, px) {
    const m = mood(p);
    return `<img class="face${m.sad ? ' sad' : ''}${m.tired === 2 ? ' tired' : ''}" alt="" src="${portraitURL(p)}" width="${px || 48}" height="${px || 48}">`;
  }

  // Фигурка 9×14. o: { f: кадр, pose: 'stand'|'sit'|'work', npc: гарнитура }
  function drawFigure(ctx, p, x, y, o) {
    o = o || {};
    const L = o.look || look(p), m = p ? mood(p) : { tired: 0 };
    const R = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + a, y + b, w, h); };
    const [skin, shade] = L.skin, H = L.hair;
    if (o.pose === 'work' && o.f % 2) y += 1;
    R(2, 2, 5, 4, skin);
    if (L.hat) { R(2, 0, 5, 2, L.hat === 'cap' ? L.shirt[0] : PAL.o); R(2, 2, 6, 1, L.hat === 'cap' ? L.shirt[1] : '#b55f24'); }
    else if (L.style === 'bald') { R(3, 1, 3, 1, skin); }
    else if (L.style === 'curly') { R(1, 0, 7, 2, H); R(1, 2, 1, 1, H); R(7, 2, 1, 1, H); }
    else R(2, 0, 5, 2, H);
    if (L.style === 'long' || L.style === 'bob') { R(1, 1, 1, L.style === 'long' ? 6 : 4, H); R(7, 1, 1, L.style === 'long' ? 6 : 4, H); }
    if (L.style === 'pony') R(7, 1, 1, 4, H);
    if (L.style === 'bun' && !L.hat) R(3, -1, 3, 1, H);
    const blink = o.f % 9 === 4;
    R(3, 3, 1, 1, m.tired || blink ? shade : '#1b1b22'); R(5, 3, 1, 1, m.tired || blink ? shade : '#1b1b22');
    if (L.beard) R(2, 5, 5, 1, H);
    else if (m.sad) R(4, 5, 1, 1, '#3a1512');
    if (o.npc) { R(1, 2, 1, 2, PAL.w); R(1, 4, 2, 1, PAL.w); }
    R(2, 6, 5, 5, L.shirt[0]); R(1, 6, 1, 4, L.shirt[0]); R(7, 6, 1, 4, L.shirt[0]);
    R(1, 10, 1, 1, skin); R(7, 10, 1, 1, skin); R(4, 6, 1, 1, PAL.y); R(2, 10, 5, 1, L.shirt[1]);
    if (o.pose === 'sit') { R(2, 11, 6, 1, '#3a4658'); R(7, 12, 1, 1, '#0b0f14'); }
    else { R(2, 11, 2, 3, '#3a4658'); R(5, 11, 2, 3, '#3a4658'); R(2, 13, 2, 1, '#0b0f14'); R(5, 13, 2, 1, '#0b0f14'); }
    // значок над головой: устал — «z», недоволен — тучка
    if (m.tired === 2) { const zy = -5 - (o.f % 2); R(6, zy, 3, 1, PAL.c); R(7, zy + 1, 1, 1, PAL.c); R(6, zy + 2, 3, 1, PAL.c); }
    else if (m.sad) { R(5, -5, 4, 2, PAL.g); R(6, -6, 2, 1, PAL.g); R(6 + (o.f % 2), -2, 1, 1, PAL.b); }
  }

  // Тёмный контур вокруг нарисованного на холсте (по краю холста нужен запас в 1 точку).
  const OUT = '#141a24';
  function outline(c, rgb) {
    const x = c.getContext('2d'), w = c.width, h = c.height, im = x.getImageData(0, 0, w, h), d = im.data, a = new Uint8Array(w * h), o = rgb || [20, 26, 36];
    for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3] > 200 ? 1 : 0;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const i = y * w + xx; if (a[i]) continue; if ((xx > 0 && a[i - 1]) || (xx + 1 < w && a[i + 1]) || (y > 0 && a[i - w]) || (y + 1 < h && a[i + w])) { d[i * 4] = o[0]; d[i * 4 + 1] = o[1]; d[i * 4 + 2] = o[2]; d[i * 4 + 3] = 255; } }
    x.putImageData(im, 0, 0); return c;
  }
  // Спрайт с контуром — готовой картинкой: один drawImage вместо десятка прямоугольников.
  const outl = {};
  function putO(ctx, str, x, y, flipW) {
    const key = str + (flipW || '');
    let c = outl[key];
    if (!c) { let w = 1, h = 1; for (const o of ops(str)) { w = Math.max(w, o[1] + o[3]); h = Math.max(h, o[2] + o[4]); } c = document.createElement('canvas'); c.width = (flipW || w) + 2; c.height = h + 2; put(c.getContext('2d'), str, 1, 1, flipW); outl[key] = outline(c); }
    ctx.drawImage(c, x - 1, y - 1);
  }

  // ---------- Цвета фирмы ----------
  const SHADE = { w: 'W', e: 'g', y: 'Y', b: 'B', B: 'd', N: 'M', R: 'T', P: 'd', d: 'D' };
  const MARKS = {
    bolt: ['...##..', '..##...', '.##....', '.#####.', '...##..', '..##...', '..#....'], wrench: ['.#...#.', '.##.##.', '..###..', '...#...', '...#...', '...#...', '..###..'],
    heart: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'], star: ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
    paw: ['..#.#..', '#.#.#.#', '#.....#', '..###..', '.#####.', '.#####.', '..#.#..'], note: ['..#####', '..#...#', '..#...#', '..#...#', '.##..##', '###.###', '.#...#.'],
    house: ['...#...', '..###..', '.#####.', '#######', '.##.##.', '.#...#.', '.#...#.'], cup: ['.#####.', '#######', '#.###.#', '.#####.', '..###..', '...#...', '.#####.'],
  };
  const paint = (str, l) => l.b === 'w' && l.s === 'o' ? str : str.split(' ').map(o => (o[0] === 'w' ? l.b : o[0] === 'W' ? SHADE[l.b] : o[0] === 'o' ? l.s : o[0]) + o.slice(1)).join(' ');
  // Эмблема краской полосы; если слилась с кузовом — светлой или тёмной.
  const markColor = l => l.s !== l.b ? l.s : l.b === 'w' || l.b === 'y' || l.b === 'b' ? 'k' : 'w';
  function drawVan(ctx, x, y, l) {
    put(ctx, paint(SPR.van, l), x, y);
    if (l.m !== 'none') { ctx.fillStyle = PAL[markColor(l)]; ctx.fillRect(x + 6, y + 1, 1, 3); ctx.fillRect(x + 5, y + 2, 3, 1); }
  }
  // Большой фургон для листа «Цвета фирмы»: 96×54.
  function drawVanBig(ctx, l) {
    const R = (x, y, w, h, c) => { ctx.fillStyle = PAL[c] || c; ctx.fillRect(x, y, w, h); }, sh = SHADE[l.b], x = 14, y = 10;
    R(0, 0, 96, 54, '#141b36'); for (let i = 0; i < 6; i++) R(i * 16, 0, 1, 42, '#1f2b52'); R(0, 42, 96, 12, '#3a4658'); R(0, 42, 96, 1, 'G'); R(24, 0, 20, 2, 'Y'); R(58, 0, 20, 2, 'Y');
    R(x + 2, y + 33, 66, 2, '#0b0f1488');
    R(x + 1, y, 48, 2, l.b); R(x, y + 2, 52, 26, l.b); for (let i = 0; i < 14; i++) R(x + 52 + i, y + 3 + i, 1, 25 - i, l.b);
    R(x, y + 26, 66, 2, sh); R(x + 33, y + 3, 1, 23, sh); R(x + 49, y + 3, 1, 23, sh); R(x, y + 2, 1, 24, sh);
    R(x + 39, y + 4, 8, 9, 'K'); R(x + 40, y + 5, 7, 8, 'c'); R(x + 51, y + 5, 3, 9, 'K'); for (let i = 0; i < 8; i++) R(x + 53 + i, y + 5 + i, 1, 9 - i, 'c');
    R(x, y + 18, 66, 5, l.s); R(x + 35, y + 16, 3, 1, 'K'); R(x + 64, y + 18, 2, 3, 'y'); R(x, y + 19, 1, 3, 'r');
    if (l.m !== 'none') { const m = MARKS[l.m], c = markColor(l); m.forEach((row, j) => [...row].forEach((q, i) => { if (q === '#') R(x + 8 + i * 2, y + 3 + j * 2, 2, 2, c); })); }
    for (const q of [13, 54]) { R(x + q - 7, y + 24, 14, 5, 'K'); R(x + q - 5, y + 24, 10, 10, 'K'); R(x + q - 6, y + 25, 12, 8, 'K'); R(x + q - 2, y + 27, 4, 4, 'g'); }
  }

  // ---------- Мелкие спрайты ----------
  const SPR = {
    shop: 'e05c9 r03c2 n05c2 w2522 w6522 wa522 t5a24 c1933 c8933',
    diner: 'w06c8 r04c2 r3063 y414 c1843 c7843 r0cc',
    bank: 'W522 W336 W14a w15a9 G2617 G9617 k5a24 W0dc',
    gas: 'r03c2 w04c g1519 ga519 y4925 y7925 k4a2 k7a2',
    pharmacy: 'w05c9 N04c n5024 n4142 c4a44 c1822 c9822',
    bowling: 'p05c9 P04c w5025 r522 k8322 k5a24 y1722 y9722',
    truck: 'g07c7 o05c2 g1114 y0033 k3935 k7935',
    mall: 'B208e c3122 c7122 c3422 c7422 c3722 c7722 k5b23 W20 W90',
    park: 'w306 w396 w1216 wa216 w21 w91 w28 w98 G5128 G248 g3a14 g8a14 r502 y142 nb42 p592',
    factory: 't06c8 g9026 d0442 d5432 y1822 y5822 k8a34',
    post: 'w05c9 B03c2 w3064 G40 G51 G62 G71 G80 c1722 c9722 k5a24 r0dc',
    office: 'W04ca G02c2 b5022 c1522 c5522 c9522 c1822 c9822 k5a24',
    clinic: 'w05c9 N04c w3065 r5113 r4231 c1722 c9722 k5a24 c1a22 c9a22',
    hospital: 'W03ci d02c1 c1522 c9522 c1922 c9922 c1d22 c9d22 w3457 r5515 r4731 k5c25',
    br: 'o03c2 t05c9 W1757 G185 G1a5 G1c5 c8733 kab23 y4052',
    hq0: 'g03e2 G05e t06e8 W2757 G285 G2a5 G2c5 y9142 kb925',
    hq1: 'd02e2 e04ea c1622 c5622 c9622 c1a22 c9a22 t5a34 y3083 k41 k61 k81',
    hq2: 'B03ib c1522 c4522 c7522 ca522 cd522 c1922 c4922 cd922 k7a44 y2093 W03i',
    van: 'w01f8 wf366 cg443 o05l d09l k3933 kg933 g4a gha y3232',
    car: 'w0075 W0071 w7243 c822 o03b ya4 k1522 k7522 G16 G86',
    carU: 'k0612 k6612 w1058 W1151 G3324 o155 r16 r56 d175',
    carD: 'k0612 k6612 w1058 c2132 W1151 o145 y16 y56 G263 d175',
    ok7: 'n0312 n1412 n2512 n3412 n4312 n5212 n6112',
    fail7: 'r00 r11 r22 r33 r44 r55 r66 r60 r51 r42 r24 r15 r06',
    go7: 'y03 y33 y63',
  };
  const FONT = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111', '+': '000010111010000', '-': '000000111000000' };
  function text(ctx, str, x, y, color) {
    ctx.fillStyle = color;
    for (const ch of String(str)) {
      const g = FONT[ch];
      if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(x + i % 3, y + Math.floor(i / 3), 1, 1);
      x += 4;
    }
  }

  // ---------- Карта и база ----------
  const ANGLE = { 'Tower City Food Court': 75, 'Maple Street Market': 125, 'Lakeside Diner': 30, 'Cuyahoga Credit Union': 5, 'Erie Pharmacy': 38, 'Buckeye Gas & Go': 195, 'Parma Bowling Lanes': 245, 'Lorain Savings Bank': 163, 'Sandusky Fun Park': 157, 'Akron Truck Stop': 318, 'Ridge Road Pharmacy': 222, 'Vermilion Harbor Diner': 168, 'Canton Savings Bank': 305 };
  const SECTOR = { center: [60, 130], east: [0, 50], parma: [190, 260], lake: [150, 172], akron: [300, 335] };
  const ZCOL = { center: [58, 66, 80], east: [50, 80, 62], parma: [60, 92, 58], lake: [54, 92, 90], akron: [94, 78, 58] };
  const ZANCHOR = { center: [86, 44], east: [120, 56], parma: [68, 88], lake: [28, 50], akron: [130, 104] };
  const ZLABEL = { center: [84, 27], east: [141, 78], parma: [34, 97], lake: [27, 33], akron: [149, 95] };
  // Мастерская в Акроне и два её клиента стоят на своих местах: по милям они легли бы друг на друга.
  const SPOT = { 'Summit Mall Kiosks': [121, 96], 'Portage Lakes Credit Union': [101, 101], 'Harbor Post Office': [154, 45], 'Parma Post Office': [30, 73], 'City Services Center': [86, 85], 'Eastside Family Clinic': [133, 65], 'Ridgewood Clinic': [9, 72], 'Erie Shore Hospital': [157, 66] }, BR = [153, 113];
  const CONTRACT_KIND = { gas: 'gas', super: 'shop', bank: 'bank', post: 'post', med: 'hospital' };
  const ROOMS = [['garage', 'Гараж'], ['crew', 'Комната мастеров'], ['store', 'Склад'], ['disp', 'Диспетчер'], ['lab', 'Стенд'], ['class', 'Учёба']];

  function layout(W) {
    const u = W / 168, mapH = Math.round(120 * u), roof = 9, rh = 36;
    const hq = { x: Math.round(84 * u), y: Math.round(68 * u) };
    const rw = Math.floor(W / 3), rooms = {};
    ROOMS.forEach(([k], i) => { rooms[k] = { x: (i % 3) * rw, y: mapH + roof + Math.floor(i / 3) * rh, w: i % 3 === 2 ? W - 2 * rw : rw, h: rh }; });
    const L = { W, u, mapH, roof, hq, rooms, H: mapH + roof + 2 * rh + 2 };
    // Место клиента: расстояние от базы растёт с милями (по корню, иначе Сандаски не влезет), угол постоянный.
    L.br = { x: Math.round(BR[0] * u), y: Math.round(BR[1] * u) };
    L.home = p => p && p.at ? L.br : hq;
    L.pos = t => {
      const sp = SPOT[t.client];
      if (sp) return { x: Math.round(sp[0] * u), y: Math.round(sp[1] * u) };
      let a = ANGLE[t.client];
      if (a == null) { const sec = SECTOR[t.zone] || SECTOR.center; a = sec[0] + strHash(t.client + '#' + (t.id || t.tid)) % (sec[1] - sec[0] + 1); }
      const r = 10.5 * Math.sqrt(t.miles) * u, rad = a * Math.PI / 180;
      return {
        x: Math.max(7, Math.min(W - 8, Math.round(hq.x + r * Math.cos(rad)))),
        y: Math.max(Math.round(34 * u), Math.min(mapH - 3, Math.round(hq.y - r * Math.sin(rad)))),
      };
    };
    L.zlabel = z => ({ x: Math.round(ZLABEL[z][0] * u), y: Math.round(ZLABEL[z][1] * u) });
    return L;
  }

  // Место здания клиента из списка CLIENTS (L.pos ждёт заявку с полем client).
  const cpos = (L, c) => L.pos({ client: c.name, miles: c.miles, zone: c.zone });
  // ---------- Город: река, сеть улиц, районы ----------
  // Улицы в единицах карты (168×120): h — шоссе, s — улица, l — просёлок; дальше точки ломаной. Пересечения находятся сами.
  const STREETS = [
    ['h', 0, 56, 60, 56, 75, 71, 97, 71], ['h', 94, 71, 108, 85, 108, 121], ['h', 108, 116, 168, 116],
    ['s', 0, 38, 14, 38, 24, 28, 168, 28], ['s', 40, 28, 40, 104], ['s', 18, 104, 108, 104], ['l', 18, 56, 18, 104],
    ['s', 40, 80, 60, 80, 60, 104], ['l', 40, 98, 60, 98], ['s', 64, 28, 64, 56], ['s', 97, 28, 97, 71],
    ['s', 123, 28, 123, 68], ['s', 123, 48, 168, 48], ['s', 144, 28, 144, 116], ['s', 97, 68, 168, 68],
    ['s', 108, 98, 124, 98, 130, 92, 144, 92],
    ['l', 0, 76, 40, 76], ['l', 18, 90, 40, 90], ['l', 29, 76, 29, 104], ['l', 144, 82, 168, 82],
  ];
  const RIVER = [[54, 8], [53, 19], [57, 30], [51, 42], [53, 52], [59, 62], [66, 70], [68, 80], [76, 88], [86, 96], [90, 108], [87, 124]];
  const RW = { h: 5, s: 3, l: 2 };
  const shoreU = x => 20 + 2.5 * Math.sin(x / 21) + 1.2 * Math.sin(x / 7);
  const ZIDS = ['center', 'east', 'parma', 'lake', 'akron'];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const nets = {};
  // Всё, что не зависит от сезона: рельеф по точкам, граф улиц, кратчайшие пути. Считается один раз на ширину холста.
  function city(L) {
    if (nets[L.W]) return nets[L.W];
    const u = L.u, W = L.W, H = L.mapH, P = v => Math.round(v * u);
    const ter = new Uint8Array(W * H), dz = new Uint8Array(W * H);   // ter: 0 суша, 1 озеро, 2 песок, 3 река, 4 причал
    const shore = [];
    for (let x = 0; x < W; x++) {
      const xu = x / u, sh = Math.round(shoreU(xu) * u), sand = xu > 2 && xu < 31 ? Math.round(2 + 3 * u * Math.min(1, (xu - 2) / 4, (31 - xu) / 4)) : 2;
      const quay = xu >= 35 && xu <= 50 ? Math.round(12 * u) : 1e9;
      shore.push(sh);
      for (let y = 0; y < H && y < sh + sand; y++) ter[y * W + x] = y >= quay ? 4 : y < sh ? 1 : 2;
    }
    // река: сглаженная ломаная, к устью шире; рядом с ней долина (лес)
    const valley = new Uint8Array(W * H), rp = [];
    for (let i = 0; i + 1 < RIVER.length; i++) {
      const p0 = RIVER[Math.max(0, i - 1)], p1 = RIVER[i], p2 = RIVER[i + 1], p3 = RIVER[Math.min(RIVER.length - 1, i + 2)];
      for (let t = 0; t < 1; t += 0.04) {
        const t2 = t * t, t3 = t2 * t, cr = k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
        rp.push([cr(0) * u, cr(1) * u]);
      }
    }
    const disc = (arr, cx, cy, r, v, only) => { for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r && (!only || arr[y * W + x] === 0)) arr[y * W + x] = v; };
    for (const [x, y] of rp) { const yu = y / u; disc(ter, x, y, (yu < 40 ? 3.1 : yu < 80 ? 2.6 : 2.2) * Math.max(1, u * 0.9), 3, true); if (yu > 62) disc(valley, x, y, 10 * u, 1); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let b1 = 0, d1 = 1e9, b2 = 0, d2 = 1e9;
      ZIDS.forEach((z, i) => { const d = Math.hypot(x - ZANCHOR[z][0] * u, y - ZANCHOR[z][1] * u); if (d < d1) { b2 = b1; d2 = d1; b1 = i; d1 = d; } else if (d < d2) { b2 = i; d2 = d; } });
      let z = BAYER[(y & 3) * 4 + (x & 3)] / 16 < 0.5 * (1 - (d2 - d1) / (7 * u)) ? b2 : b1;
      if (z === 3 && y > 59 * u) z = y > (72 + BAYER[(y & 3) * 4 + (x & 3)] / 4) * u ? 2 : 5;                        // 5 — поля за шоссе
      if (valley[y * W + x] && z !== 0 && z !== 5 && (z !== 1 || y > 74 * u)) z = 6;   // 6 — долина реки
      dz[y * W + x] = z;
    }
    // граф улиц
    const segs = [];
    for (const st of STREETS) for (let i = 1; i + 3 < st.length; i += 2) segs.push({ t: st[0], ax: P(st[i]), ay: P(st[i + 1]), bx: P(st[i + 2]), by: P(st[i + 3]) });
    const cuts = segs.map(s => [{ t: 0, x: s.ax, y: s.ay }, { t: 1, x: s.bx, y: s.by }]);
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
      const a = segs[i], b = segs[j], dx1 = a.bx - a.ax, dy1 = a.by - a.ay, dx2 = b.bx - b.ax, dy2 = b.by - b.ay, den = dx1 * dy2 - dy1 * dx2;
      if (!den) continue;
      const t = ((b.ax - a.ax) * dy2 - (b.ay - a.ay) * dx2) / den, q = ((b.ax - a.ax) * dy1 - (b.ay - a.ay) * dx1) / den;
      const e1 = 0.6 / Math.hypot(dx1, dy1), e2 = 0.6 / Math.hypot(dx2, dy2);
      if (t < -e1 || t > 1 + e1 || q < -e2 || q > 1 + e2) continue;
      const pt = { x: Math.round(a.ax + dx1 * t), y: Math.round(a.ay + dy1 * t) };
      cuts[i].push({ t: Math.max(0, Math.min(1, t)), x: pt.x, y: pt.y }); cuts[j].push({ t: Math.max(0, Math.min(1, q)), x: pt.x, y: pt.y });
    }
    const nodes = [], idx = {};
    const node = (x, y) => { const k = x + ',' + y; if (idx[k] == null) { idx[k] = nodes.length; nodes.push({ x, y, e: [] }); } return idx[k]; };
    const link = (a, b, t) => { if (a === b || nodes[a].e.some(e => e.to === b)) return; const len = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y); nodes[a].e.push({ to: b, len, t }); nodes[b].e.push({ to: a, len, t }); };
    segs.forEach((s, i) => {
      const c = cuts[i].sort((p, q) => p.t - q.t);
      for (let k = 1; k < c.length; k++) {
        const a = c[k - 1], b = c[k], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 4));
        let prev = node(a.x, a.y);
        for (let m = 1; m <= n; m++) { const cur = m === n ? node(b.x, b.y) : node(Math.round(a.x + (b.x - a.x) * m / n), Math.round(a.y + (b.y - a.y) * m / n)); link(prev, cur, s.t); prev = cur; }
      }
    });
    const near = (x, y) => { let best = 0, bd = 1e9; for (let i = 0; i < nodes.length; i++) { const d = (nodes[i].x - x) * (nodes[i].x - x) + (nodes[i].y - y) * (nodes[i].y - y); if (d < bd) { bd = d; best = i; } } return best; };
    const routes = {};
    // Кратчайший путь по улицам между двумя узлами (Дейкстра); по шоссе чуть охотнее.
    const route = (a, b) => {
      const key = a + '>' + b; if (routes[key]) return routes[key];
      const dist = new Float64Array(nodes.length).fill(1e9), from = new Int32Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length);
      dist[a] = 0;
      for (;;) {
        let c = -1, cd = 1e9; for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < cd) { cd = dist[i]; c = i; }
        if (c < 0 || c === b) break;
        done[c] = 1;
        for (const e of nodes[c].e) { const d = cd + e.len * (e.t === 'h' ? 0.8 : e.t === 'l' ? 1.3 : 1); if (d < dist[e.to]) { dist[e.to] = d; from[e.to] = c; } }
      }
      const path = []; for (let c = b; c >= 0; c = from[c]) path.unshift(c);
      return (routes[key] = path[0] === a ? path : [a, b]);
    };
    // Подъезд к зданию: ближайший узел улицы; если улица не вплотную — короткий заезд от двери.
    const doors = {}, door = q => doors[q.x + ',' + q.y] || (doors[q.x + ',' + q.y] = door0(q)), door0 = q => { const n = near(q.x, q.y + 2), N = nodes[n], dx = Math.max(q.x - 7 - N.x, 0, N.x - q.x - 6), dy = Math.max(q.y - 15 - N.y, 0, N.y - q.y - 2); return { n, x: N.x, y: N.y, spur: Math.hypot(dx, dy) > 4 }; };
    // редкие машины: от одного края карты до другого
    const exits = []; nodes.forEach((n, i) => { if (n.e.length === 1 && (n.x <= 1 || n.x >= W - 2 || n.y >= H - 2)) exits.push(i); });
    const cars = [];
    for (let i = 0; i < 4 && exits.length > 1; i++) {
      const a = exits[i % exits.length], b = exits[(i * 2 + 3) % exits.length]; if (a === b) continue;
      const pts = route(a, b).map(n => nodes[n]), cum = [0];
      for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
      cars.push({ pts, cum, off: hash(i * 17 + 5) % 400, col: ['#e5696b', '#f2b134', '#e6edf3', '#5aa9e6', '#d9c9a3', '#4cc38a'][i] });
    }
    return (nets[L.W] = { ter, dz, shore, segs, nodes, near, route, door, cars, P });
  }

  const SPRTOP = { shop: 3, diner: 4, gas: 3, pharmacy: 4, bowling: 4, truck: 5 };
  const grounds = {};
  // Земля по сезону: осенью рыжие деревья, зимой снег и лёд у берега, весной светлая зелень.
  const TREES = { fall: [['#a8521c', '#f08a34'], ['#a87018', '#f2b936'], ['#7a2428', '#c8474c'], ['#2f6e40', '#52a85e']], winter: [['#2f6a40', '#e6edf3'], ['#56606e', '#c9d4de']], spring: [['#2f7a4a', '#5cd69a'], ['#2f6e40', '#52a85e'], ['#b8689a', '#f2bcd8']], summer: [['#2f6e40', '#58b464'], ['#2a6038', '#4a9c56']] };
  const DZCOL = [[98, 108, 126], [78, 128, 84], [96, 146, 78], [84, 150, 118], [142, 120, 82], [122, 152, 80], [62, 118, 76]];
  const FIELDS = [[2, 60, 14, 12, 0], [21, 60, 17, 8, 1], [21, 69, 9, 5, 2], [150, 52, 16, 13, 1], [150, 71, 16, 9, 0]];
  const HILLS = [[157, 90, 20, 7], [160, 106, 16, 6], [132, 82, 22, 7], [116, 80, 14, 5], [96, 92, 16, 6], [76, 114, 14, 5]];
  function ground(L, season) {
    season = TREES[season] ? season : 'summer';
    const key = L.W + season, winter = season === 'winter';
    if (grounds[key]) return grounds[key];
    const c = document.createElement('canvas');
    c.width = L.W; c.height = L.mapH;
    const ctx = c.getContext('2d'), W = L.W, H = L.mapH, img = ctx.createImageData(W, H), D = img.data, u = L.u, C = city(L), P = C.P;
    const tint = col => winter ? col.map((v, j) => Math.round(v * 0.42 + [204, 214, 226][j] * 0.58)) : season === 'fall' ? [col[0] * 1.08 + 6, col[1] * 0.96, col[2] * 0.88] : season === 'spring' ? [col[0] * 0.95, col[1] * 1.07, col[2] * 0.98] : col;
    const zc = DZCOL.map(tint);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, t = C.ter[i], h = hash((x >> 1) * 131 + y * 7919);
      let col;
      if (t === 1) {
        const d = C.shore[x] - y;
        col = winter && d <= 3 + h % 3 ? [200, 232, 250] : d <= 1 ? (h % 3 ? [140, 200, 240] : [214, 240, 252]) : d <= 3 + (x >> 2) % 2 ? [72, 152, 216] : y < 7 * u ? [40, 108, 176] : [48, 124, 194];
        if (d > 3 && (x + y * 5) % 13 < 3 && y % 3 === 0) col = winter ? [84, 150, 204] : [80, 160, 222];
      } else if (t === 2) col = winter ? [222, 230, 238] : h % 7 === 0 ? [214, 190, 132] : [240, 220, 168];
      else if (t === 3) col = winter ? (h % 4 ? [150, 192, 224] : [191, 225, 247]) : (x + y * 3) % 9 === 0 ? [112, 184, 236] : [58, 138, 206];
      else if (t === 4) col = winter ? [176, 188, 200] : h % 9 === 0 ? [122, 136, 150] : [139, 155, 171];
      else {
        col = zc[C.dz[i]];
        const k = h % 23; if (k === 0) col = col.map(v => v * 1.1); else if (k === 1 || k === 2) col = col.map(v => v * 0.9);
        // берег реки и кромка песка темнее: вода читается без обводки
        const wn = (x + 1 < W && C.ter[i + 1]) || (x > 0 && C.ter[i - 1]) || (y + 1 < H && C.ter[i + W]) || (y > 0 && C.ter[i - W]);   // тёмный контур берега реки и кромки пляжа
        if (wn === 3 || wn === 1) col = [20, 34, 48]; else if (wn === 2) col = winter ? [120, 132, 146] : [88, 96, 70];
      }
      const o = i * 4; D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
    const sh = (x, y, w, h) => R(x, y, w, h, 'rgba(8,12,24,.26)');
    const SNOW = '#e6edf3', lights = [], smoke = [];
    // занято: 1 вода и песок, 2 дорога, 3 постройка
    const occ = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) if (C.ter[i]) occ[i] = 1;
    const take = (x, y, w, h, v) => { for (let yy = Math.max(0, y); yy < Math.min(H, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(W, x + w); xx++) if (!occ[yy * W + xx]) occ[yy * W + xx] = v || 3; };
    const free = (x, y, w, h) => { if (x < 0 || y < 0 || x + w > W || y + h > H) return false; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (occ[yy * W + xx]) return false; return true; };
    const zat = (x, y) => C.dz[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];

    // поля за шоссе и холмы Акрона лежат под дорогами
    const FCOL = winter ? [['#c9d4de', '#b9c6d2'], ['#d4dde6', '#c2ccd6'], ['#b9c0c4', '#a8aeb0']] : season === 'fall' ? [['#d2b04e', '#bc9c42'], ['#9aa84e', '#8a9844'], ['#8a6e4c', '#7a6042']] : [['#b4c05a', '#a2ae50'], ['#74b85c', '#66a650'], ['#94805a', '#84724e']];
    for (const [fx, fy, fw, fh, k] of FIELDS) {
      const x = P(fx), y = P(fy), w = P(fx + fw) - x, h = P(fy + fh) - y;
      R(x - 1, y - 1, w + 2, h + 2, winter ? '#7c8896' : '#3a4a30'); R(x, y, w, h, FCOL[k][0]);
      if (k === 1) for (let xx = x + 1; xx < x + w; xx += 2) R(xx, y, 1, h, FCOL[k][1]); else for (let yy = y + 1; yy < y + h; yy += 2) R(x, yy, w, 1, FCOL[k][1]);
      take(x - 1, y - 1, w + 2, h + 2, 4);
    }
    for (const [hx, hy, hw, hh] of HILLS) {
      const cx = P(hx), by = P(hy), w = Math.round(hw * Math.max(1, u * 0.9)), h = hh;
      for (let j = 0; j < h; j++) {
        const half = Math.round(w / 2 * Math.sqrt(1 - Math.pow((h - 1 - j) / h, 2)));
        R(cx - half, by - h + j, half * 2, 1, 'rgba(255,240,200,.10)');
        R(cx + Math.round(half * 0.25), by - h + j, half - Math.round(half * 0.25), 1, 'rgba(8,12,24,.2)');
        if (j < 2) R(cx - half + 1, by - h + j, Math.max(1, half - 1), 1, winter ? 'rgba(255,255,255,.5)' : 'rgba(255,240,200,.12)');
      }
      R(cx - (w >> 1) + 1, by, w, 1, 'rgba(8,12,24,.16)');
    }

    // улицы: сначала полотно, потом разметка шоссе; над водой — мосты
    const road = new Uint8Array(W * H), RC = winter ? { h: '#6a7486', s: '#5a6476', l: '#b8b0a0' } : { h: '#4c5668', s: '#3e4858', l: '#b09a6e' };
    const line = (s, fn) => { const n = Math.max(Math.abs(s.bx - s.ax), Math.abs(s.by - s.ay)) || 1; for (let i = 0; i <= n; i++) fn(Math.round(s.ax + (s.bx - s.ax) * i / n), Math.round(s.ay + (s.by - s.ay) * i / n), i); };
    for (const t of ['l', 's', 'h']) for (const s of C.segs) {
      if (s.t !== t) continue;
      const w = RW[t], o = w >> 1;
      line(s, (x, y) => { for (let yy = y - o; yy < y - o + w; yy++) for (let xx = x - o; xx < x - o + w; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H) { road[yy * W + xx] = t === 'h' ? 3 : t === 's' ? 2 : 1; occ[yy * W + xx] = 2; } });
    }
    // точки одного цвета подряд красим одним прямоугольником: земля строится быстрее
    for (let y = 0; y < H; y++) {
      let run = null, rx = 0;
      const flush = x => { if (run) R(rx, y, x - rx, 1, run); run = null; };
      for (let x = 0; x < W; x++) {
        const i = y * W + x, r = road[i], wet = C.ter[i] === 3 || C.ter[i] === 1;
        let col = null;
        if (r) col = wet ? (r === 1 ? '#8a7a5c' : '#6c7888') : RC[r === 3 ? 'h' : r === 2 ? 's' : 'l'];
        else if (!wet) { const nb = Math.max(x > 0 ? road[i - 1] : 0, x + 1 < W ? road[i + 1] : 0, y > 0 ? road[i - W] : 0, y + 1 < H ? road[i + W] : 0); if (nb > 1) col = OUT; else if (nb) col = winter ? '#8a8478' : '#6a5a3e'; }   // кромка дороги
        // перила моста и тень на воде
        else if ((x > 0 && road[i - 1]) || (x + 1 < W && road[i + 1]) || (y > 0 && road[i - W]) || (y + 1 < H && road[i + W])) col = '#dfe6ea';
        else if (y > 1 && road[i - 2 * W]) col = 'rgba(8,12,24,.45)';
        if (col !== run) { flush(x); run = col; rx = x; }
      }
      flush(W);
    }
    for (const s of C.segs) if (s.t === 'h') line(s, (x, y, i) => { if (i % 6 < 3) R(x, y, 1, 1, winter ? '#e8d8a8' : '#f2c14e'); });

    // места клиентов и баз: площадка у дороги, постройки туда не лезут
    const spots = G.CLIENTS.map(cl => [cl, cpos(L, cl)]).concat([[{ hq: 1 }, L.hq], [{ br: 1, late: 1 }, L.br]]);
    for (const [cl, p] of spots) {
      const d = C.door(p), hw = cl.hq ? 10 : 7;
      R(p.x - hw, p.y - 3, hw * 2, 5, winter ? '#aab4c0' : '#5a6678'); R(p.x - hw, p.y + 1, hw * 2, 1, winter ? '#96a0ac' : '#4a5566');
      if (!cl.hq) for (let xx = p.x - hw + 2; xx < p.x + hw - 1; xx += 3) R(xx, p.y, 1, 1, winter ? '#e6edf3' : '#8b9bab');
      if (d.spur && !cl.late && !cl.branch && !cl.desk) spur(ctx, p, d, winter);
    }
    // Постройка встаёт, если не задевает воду и дороги, а её подножие никем не занято; рисуется потом, от дальних к ближним.
    // Высотка может стоять за зданием клиента и выглядывать над крышей, остальное клиентов не касается.
    const draws = [];
    const clear = (x, y, w, h, hard) => { if (x < 0 || y < 0 || x + w > W || y + h > H) return false; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const v = occ[yy * W + xx]; if (v === 1 || v === 2 || v === 4 || (hard && v)) return false; } return true; };
    const nearSpot = (x, top, w, by, tall) => spots.some(([cl, p]) => { const hw = cl.hq ? 11 : 8; return x < p.x + hw && x + w > p.x - hw && top < p.y + 4 && by > p.y - 16 && !(tall && by <= p.y - 5 && top <= p.y - 18); });
    const placeB = (x, by, w, h, fh, pad, fn) => {
      if (!clear(x - pad - 1, by - h - pad - 1, w + 2 * pad + 2, h + 2 * pad + 2) || !free(x - pad - 1, by - fh - pad, w + 2 * pad + 2, fh + 2 * pad + 1) || nearSpot(x - pad, by - h - pad, w + 2 * pad, by + pad, fh < h)) return false;
      take(x - pad, by - fh - pad, w + 2 * pad, fh + 2 * pad + 1); draws.push([by, fn]); return true;
    };
    const placeT = (x, by, w, h, fn) => { if (!clear(x, by - h, w, h + 1, true) || nearSpot(x, by - h, w, by)) return false; take(x, by - 2, w, 2); draws.push([by, fn]); return true; };

    // ---- постройки: приглушённые, мельче клиентов, свет слева сверху ----
    const roofSnow = (x, y, w) => { if (winter) R(x, y, w, 1, SNOW); };
    const tower = (x, by, w, h, s) => {
      const cs = [['#6c80a0', '#50627e'], ['#5c7092', '#44566e'], ['#7c8ea8', '#5c6e88'], ['#5a7aa4', '#42607e'], ['#8084a4', '#5e6280']][s % 5];
      R(x - 1, by - h - 1, w + 2, h + 2, OUT); R(x, by - h, w, h, cs[0]); R(x + w - 2, by - h, 2, h, cs[1]); R(x, by - h, w, 1, '#a4b4c8');
      for (let yy = by - h + 2; yy < by - 1; yy += 2) for (let xx = x + 1; xx < x + w - 2; xx += 2) { const on = hash(s * 31 + xx * 7 + yy) % 3; R(xx, yy, 1, 1, on ? '#b4d2ea' : '#2e3a52'); if (on === 1) lights.push([xx, yy]); }
      if (s % 3 === 0) R(x + 1 + s % 2, by - h - 2, 1, 2, '#8b9bab');
      if (s % 4 === 1) R(x + 1, by - h - 1, w - 3, 1, cs[1]);
      roofSnow(x, by - h, w); sh(x + w + 1, by - 4, 2, 5); sh(x + 1, by + 1, w + 1, 1);
    };
    const brick = (x, by, w, h, s) => {
      const cs = [['#a8604a', '#7e4436'], ['#9a5c42', '#744430'], ['#b87456', '#8a543c'], ['#94504e', '#6e3a3a']][s % 4];
      R(x - 1, by - h - 1, w + 2, h + 2, OUT); R(x, by - h, w, h, cs[0]); R(x + w - 1, by - h, 1, h, cs[1]); R(x, by - h, w, 1, '#d9a07c');
      for (let yy = by - h + 2; yy < by - 1; yy += 2) for (let xx = x + 1; xx < x + w - 1; xx += 2) { R(xx, yy, 1, 1, '#f0deb0'); if (hash(s * 13 + xx + yy * 5) % 2) lights.push([xx, yy]); }
      R(x + (w >> 1), by - 2, 1, 2, '#2b2024');
      roofSnow(x, by - h, w); sh(x + w + 1, by - 3, 1, 4); sh(x + 1, by + 1, w, 1);
    };
    const house = (x, by, s, plain) => {
      const roofs = [['#d0654e', '#a84a3a'], ['#8078c0', '#5e58a0'], ['#4f9cb0', '#3a7a8c'], ['#c89a3e', '#a07a2c'], ['#a8604a', '#7e4436'], ['#6a9a5e', '#4e7a46']], walls = ['#efe4c4', '#e0d4b0', '#d4e0e6', '#eedcc0'];
      const rf = plain ? [['#5a94c8', '#4476a8'], ['#d0654e', '#a84a3a'], ['#9aaec0', '#74889a']][s % 3] : roofs[s % 6], wl = plain ? '#dfe6ea' : walls[(s >> 3) % 4];
      R(x - 1, by - 6, 7, 7, OUT); R(x, by - 7, 5, 1, OUT); R(x, by - 3, 5, 3, wl); R(x + 4, by - 3, 1, 3, '#b0a890'); R(x, by - 4, 5, 1, rf[1]); R(x, by - 5, 5, 1, rf[0]); R(x + 1, by - 6, 3, 1, rf[0]);
      R(x + 1 + (s & 1) * 2, by - 2, 1, 2, '#3a2a2e'); R(x + 3 - (s & 1) * 2, by - 2, 1, 1, '#7fa6c0'); lights.push([x + 3 - (s & 1) * 2, by - 2]);
      if (winter) { R(x, by - 5, 5, 1, SNOW); R(x + 1, by - 6, 3, 1, SNOW); }
      sh(x + 6, by - 2, 1, 3); sh(x + 1, by + 1, 5, 1);
    };
    const yard = (x, by, s) => {   // двор с забором вокруг домика
      R(x - 1, by - 7, 8, 9, winter ? 'rgba(255,255,255,.18)' : 'rgba(150,200,110,.2)');
      for (let xx = x - 1; xx < x + 7; xx += 2) R(xx, by + 1, 1, 1, '#b8ae90');
      for (let yy = by - 7; yy < by + 2; yy += 2) R(s & 4 ? x + 6 : x - 1, yy, 1, 1, '#b8ae90');
    };
    const factory = (x, by, w, s) => {
      const b = ['#94806c', '#7c766c', '#a07a6c'][s % 3];
      R(x - 1, by - 8, w + 2, 9, OUT); R(x - 1, by - 9, w, 1, OUT); R(x + w - 5, by - 14, 4, 7, OUT); R(x, by - 6, w, 6, b); R(x + w - 2, by - 6, 2, 6, 'rgba(8,12,24,.25)');
      for (let xx = x; xx + 2 < x + w; xx += 3) { R(xx, by - 7, 2, 1, '#b4aa9c'); R(xx, by - 8, 1, 1, '#b4aa9c'); if (winter) R(xx, by - 8, 1, 1, SNOW); }
      for (let xx = x + 1; xx < x + w - 2; xx += 2) { R(xx, by - 4, 1, 1, '#b89a52'); lights.push([xx, by - 4]); }
      R(x + 1, by - 2, 3, 2, '#3a3636');
      const cx = x + w - 4; R(cx, by - 13, 2, 7, '#b86a54'); R(cx, by - 13, 2, 1, '#c9d0d6'); R(cx, by - 10, 2, 1, '#c9d0d6'); R(cx + 1, by - 12, 1, 6, 'rgba(8,12,24,.25)');
      smoke.push([cx, by - 15]); sh(x + w + 1, by - 4, 2, 5); sh(x + 1, by + 1, w + 1, 1);
    };
    const shed = (x, by, w, s) => { R(x - 1, by - 5, w + 2, 6, OUT); R(x, by - 4, w, 4, ['#8a9cb0', '#a09a90', '#7c98a4'][s % 3]); R(x, by - 4, w, 1, winter ? SNOW : '#c0ccd8'); R(x + w - 1, by - 3, 1, 3, 'rgba(8,12,24,.25)'); R(x + 1, by - 2, 2, 2, '#3a4250'); sh(x + w + 1, by - 2, 1, 3); sh(x + 1, by + 1, w, 1); };
    const barn = (x, by) => { R(x - 1, by - 5, 8, 6, OUT); R(x, by - 7, 6, 2, OUT); R(x + 6, by - 9, 4, 10, OUT); R(x, by - 4, 6, 4, '#b8504a'); R(x + 5, by - 4, 1, 4, '#6e3834'); R(x, by - 5, 6, 1, winter ? SNOW : '#b9ad8e'); R(x + 1, by - 6, 4, 1, winter ? SNOW : '#b9ad8e'); R(x + 2, by - 2, 2, 2, '#4a2a28'); R(x + 7, by - 7, 2, 7, '#aab4be'); R(x + 7, by - 8, 2, 1, winter ? SNOW : '#8b9bab'); R(x + 8, by - 7, 1, 7, '#8894a0'); sh(x + 10, by - 2, 1, 3); sh(x + 1, by + 1, 9, 1); };
    const tc = s => TREES[season][hash(s * 7 + 5) % TREES[season].length], TRUNK = '#4a3226', TOUT = '#10241c';
    const tree = (x, by, s) => {
      const [c0, c1] = tc(s);
      if (winter && s % 3) { R(x + 2, by - 6, 1, 6, '#5e5048'); R(x + 1, by - 5, 3, 1, '#5e5048'); R(x, by - 4, 1, 1, '#5e5048'); R(x + 4, by - 6, 1, 1, '#5e5048'); R(x + 1, by - 6, 1, 1, SNOW); R(x + 3, by - 5, 1, 1, SNOW); sh(x + 3, by - 1, 2, 1); return; }
      R(x + 1, by - 8, 3, 7, TOUT); R(x, by - 7, 5, 5, TOUT); R(x - 1, by - 6, 7, 3, TOUT);
      R(x + 1, by - 7, 3, 1, c0); R(x, by - 6, 5, 3, c0); R(x + 1, by - 3, 3, 1, c0);
      R(x + 1, by - 7, 2, 1, c1); R(x, by - 6, 3, 1, c1); R(x, by - 5, 2, 1, c1); R(x + 2, by - 4, 1, 1, c1);
      R(x + 2, by - 2, 1, 2, TRUNK); sh(x + 4, by - 1, 3, 1);
    };
    const sapling = (x, by, s) => {
      const [c0, c1] = tc(s);
      if (winter && s % 3) { R(x + 1, by - 4, 1, 4, '#5e5048'); R(x, by - 3, 3, 1, '#5e5048'); R(x, by - 4, 1, 1, SNOW); sh(x + 2, by - 1, 1, 1); return; }
      R(x - 1, by - 4, 5, 2, TOUT); R(x, by - 5, 3, 4, TOUT); R(x + 1, by - 6, 1, 1, TOUT);
      R(x, by - 4, 3, 2, c0); R(x + 1, by - 5, 1, 1, c1); R(x, by - 4, 2, 1, c1); R(x + 1, by - 2, 1, 2, TRUNK); sh(x + 2, by - 1, 2, 1);
    };
    const bush = (x, by, s) => { const [c0, c1] = tc(s); R(x - 1, by - 2, 5, 2, TOUT); R(x, by - 3, 3, 1, TOUT); R(x, by - 2, 3, 2, c0); R(x, by - 2, 2, 1, winter ? SNOW : c1); };

    // ---- приметы районов ----
    // Центр: площадь с фонтаном
    { const x = P(82), y = P(30) + 1, w = P(95) - x, h = Math.max(7, P(38) - y);
      if (clear(x, y, w, h)) {
        R(x - 1, y - 1, w + 2, h + 2, OUT); R(x, y, w, h, winter ? '#b4bec8' : '#a4b0c4'); for (let yy = y; yy < y + h; yy += 2) for (let xx = x + (yy & 2 ? 1 : 0); xx < x + w; xx += 4) R(xx, yy, 1, 1, winter ? '#c6d0da' : '#b4c0d2');
        const fx = x + (w >> 1) - 2, fy = y + (h >> 1) - 1; R(fx - 1, fy, 7, 3, OUT); R(fx, fy - 1, 5, 5, OUT); R(fx + 1, fy - 2, 3, 7, OUT); R(fx, fy, 5, 3, '#c9d4de'); R(fx + 1, fy - 1, 3, 5, '#c9d4de'); R(fx + 1, fy, 3, 3, winter ? '#bfe1f7' : '#5aa9e6'); R(fx + 2, fy + 1, 1, 1, '#e6edf3');
        take(x, y, w, h);
        sapling(x + 1, y + 5, 3); sapling(x + w - 4, y + 5, 4);
      } }
    // Берег Эри: порт на причале, маяк, пляж с зонтиками
    { const x0 = P(35), x1 = P(50), y0 = Math.round(12 * u);
      R(x0, y0, x1 - x0 + 1, 1, '#5c6b7a'); R(x0, y0, 1, C.shore[x0] - y0, '#5c6b7a');
      const boxes = ['#a85a48', '#4a7a9a', '#b99a4a', '#5f8a6a'];
      for (let i = 0; i < 8; i++) { const bx = x0 + 3 + (i % 4) * 4, byy = y0 + 4 + (i >> 2) * 3; R(bx, byy, 3, 2, boxes[(i * 3 + (i >> 2)) % 4]); R(bx, byy + 1, 3, 1, 'rgba(8,12,24,.25)'); }
      for (const cx of [x0 + 5, x0 + 12]) { R(cx, y0 - 5, 1, 7, '#c9861f'); R(cx - 3, y0 - 5, 7, 1, '#c9861f'); R(cx - 3, y0 - 4, 1, 2, '#3a4250'); R(cx + 2, y0 - 6, 1, 1, '#c9861f'); }
      shed(x1 - 9, C.shore[x1 - 5] + 1, 7, 1);
      // сухогруз у причала
      const sx = x0 + 1, sy = y0 - 4; R(sx, sy, 15, 3, '#7a3a40'); R(sx + 1, sy + 3, 13, 1, '#2b2430'); R(sx + 10, sy - 3, 4, 3, '#dfe6ea'); R(sx + 11, sy - 2, 2, 1, '#3e5468'); R(sx + 11, sy - 5, 1, 2, '#e8823a'); R(sx + 2, sy - 1, 3, 1, '#4a7a9a'); R(sx + 6, sy - 1, 3, 1, '#b99a4a');
      // маяк на мысу причала
      const lx = x1 - 2, ly = y0 + 1; R(lx - 1, ly - 2, 5, 2, '#5c6b7a'); R(lx, ly - 9, 3, 7, '#e6edf3'); R(lx, ly - 7, 3, 1, '#c8474c'); R(lx, ly - 4, 3, 1, '#c8474c'); R(lx + 2, ly - 9, 1, 7, 'rgba(8,12,24,.2)'); R(lx - 1, ly - 10, 5, 1, '#3a4250'); R(lx, ly - 12, 3, 2, '#fbe08a'); R(lx + 1, ly - 13, 1, 1, '#c8474c');
      c.beacon = [lx + 1, ly - 11];
      const um = ['#e5696b', '#e6edf3', '#f2b134', '#5aa9e6'];
      if (!winter) for (let i = 0, xx = P(6); xx < P(29); xx += 5 + hash(i) % 3, i++) { const yy = C.shore[xx] + 2 + hash(i * 5 + 1) % 2; if (C.ter[yy * W + xx] !== 2 || occ[yy * W + xx] > 1) continue; R(xx - 1, yy - 2, 3, 1, um[i % 4]); R(xx, yy - 3, 1, 1, um[i % 4]); R(xx, yy - 1, 1, 2, '#8a7a5c'); R(xx + 1, yy + 1, 2, 1, 'rgba(8,12,24,.2)'); }
      // дощатый пирс
      const px = P(27), py = C.shore[px]; R(px, py - 8, 2, 10, '#8a5a3c'); for (let yy = py - 8; yy < py + 2; yy += 2) R(px, yy, 2, 1, '#a8744e'); R(px - 1, py - 8, 4, 1, '#8a5a3c'); R(px + 3, py - 6, 2, 1, '#e6edf3'); R(px + 3, py - 5, 3, 1, '#a85a48');
    }
    // Ист-Сайд: парк с прудом
    { const x = P(126), y = P(31), w = P(141) - x, h = P(45) - y;
      if (clear(x, y, w, h)) {
        R(x - 1, y - 1, w + 2, h + 2, winter ? '#7c8896' : '#2a4a30'); R(x, y, w, h, winter ? '#d4dde6' : season === 'fall' ? '#a8b45c' : '#7cc46a');
        const cx = x + (w >> 1), cy = y + (h >> 1);
        R(x, cy, w, 1, winter ? '#c9d4de' : '#b9a878'); R(cx, y, 1, h, winter ? '#c9d4de' : '#b9a878');
        const px = x + 2, py = cy + 2, pw = Math.max(5, (w >> 1) - 4); R(px - 1, py, pw + 2, 3, '#14222e'); R(px, py - 1, pw, 5, '#14222e'); R(px + 1, py - 2, pw - 2, 7, '#14222e'); R(px, py, pw, 3, winter ? '#bfe1f7' : '#4a9ee0'); R(px + 1, py - 1, pw - 2, 5, winter ? '#bfe1f7' : '#4a9ee0'); R(px + 1, py, 2, 1, '#8cc4ee');
        R(cx + 2, y, 5, 6, OUT); R(cx + 3, y + 2, 3, 3, '#dfe6ea'); R(cx + 3, y + 1, 3, 1, '#d0654e'); R(cx + 4, y + 3, 1, 2, '#5c6b7a');
        take(px - 1, py - 2, pw + 2, 7); take(cx + 2, y, 5, 6); take(x, cy, w, 1); take(cx, y, 1, h);
        for (let i = 0; i < 14; i++) { const tx = x + hash(i * 3 + 90) % (w - 5), ty = y + 7 + hash(i * 3 + 91) % (h - 7); placeT(tx, ty, 5, 7, () => tree(tx, ty, i + 40)); }
        take(x, y, w, h);
      } }

    // ---- дома вдоль улиц ----
    const lot = (z, s) => {
      const r = s % 10;
      if (z === 0) return { w: 5 + s % 3, h: 8 + (s >> 3) % 8, k: 'tower' };
      if (z === 1) return r < 8 ? { w: 6 + s % 4, h: 5 + (s >> 3) % 3, k: 'brick' } : null;
      if (z === 2) return r < 8 ? { w: 5, h: 6, k: 'house', pad: 2 } : null;
      if (z === 3) return r < 5 ? { w: 5, h: 6, k: 'cot', pad: 1 } : null;
      if (z === 4) return r < 3 ? { w: 11 + s % 3, h: 13, k: 'factory' } : r < 6 ? { w: 6 + s % 3, h: 4, k: 'shed' } : r < 9 ? { w: 5, h: 6, k: 'house', pad: 1 } : null;
      if (z === 5) return r < 2 ? { w: 9, h: 8, k: 'barn' } : null;
      return null;
    };
    let serial = 0;
    const put1 = (b, x, by, s) => {
      const pad = b.pad || 0;
      return placeB(x, by, b.w, b.h, b.k === 'tower' ? 4 : b.k === 'factory' ? 7 : b.h, pad, () => {
      if (b.k === 'tower') tower(x, by, b.w, b.h, s); else if (b.k === 'brick') brick(x, by, b.w, b.h, s); else if (b.k === 'factory') factory(x, by, b.w, s); else if (b.k === 'shed') shed(x, by, b.w, s); else if (b.k === 'barn') barn(x, by);
      else { if (b.k === 'house' && pad > 1) yard(x, by, s); house(x, by, s, b.k === 'cot'); }
      });
    };
    for (const [i, fx, fy] of [[0, 112, 113], [1, 126, 112], [2, 150, 103], [3, 128, 88], [4, 112, 94], [5, 158, 96], [6, 134, 106], [7, 150, 90], [8, 116, 88], [9, 131, 78]]) put1({ w: 11 + i % 3, h: 13, k: 'factory' }, P(fx), P(fy), i + 1);
    for (const sg of C.segs) {
      const hor = sg.ay === sg.by, ver = sg.ax === sg.bx; if (!hor && !ver) continue;
      const o = (RW[sg.t] >> 1) + 2, a = hor ? Math.min(sg.ax, sg.bx) : Math.min(sg.ay, sg.by), e = hor ? Math.max(sg.ax, sg.bx) : Math.max(sg.ay, sg.by);
      for (const side of [-1, 1]) for (let t = a + 2; t < e - 3;) {
        const s = hash(++serial * 2654435 + 11), x0 = hor ? t : sg.ax, y0 = hor ? sg.ay : t, b = lot(zat(hor ? x0 : x0 + side * (o + 3), hor ? y0 + side * (o + 3) : y0), s);
        if (!b) { t += 4 + s % 4; continue; }
        const x = hor ? t : side < 0 ? sg.ax - o - b.w + 1 - (b.pad || 0) : sg.ax + o + (b.pad || 0), by = hor ? (side < 0 ? sg.ay - o + 1 - (b.pad || 0) : sg.ay + o + b.h + (b.pad || 0)) : t + b.h;
        if (put1(b, x, by, s)) t += (hor ? b.w : b.h) + 1 + 2 * (b.pad || 0) + (b.k === 'tower' || b.k === 'brick' ? s % 2 : 1 + s % 3); else t += 2;
      }
    }
    // ---- середина кварталов и зелень ----
    for (let y = 8; y < H; y += 3) for (let x = 1; x < W - 5; x += 3) {
      const s = hash(x * 7349 + y * 92821 + 3), z = zat(x + 2, y - 2), r = s % 100, xx = x + (s >> 8) % 2, yy = y + (s >> 10) % 2;
      if (z === 0) { if (r < 60) put1({ w: 4 + s % 4, h: 8 + (s >> 3) % 9, k: 'tower' }, xx, yy, s); else if (r < 72) placeT(xx, yy, 3, 5, () => sapling(xx, yy, s)); continue; }
      if (z === 1 && r < 22) { if (put1({ w: 6 + s % 3, h: 5 + (s >> 3) % 2, k: 'brick' }, xx, yy, s)) continue; }
      if (z === 2 && r < 45) { if (put1({ w: 5, h: 6, k: 'house', pad: 2 }, xx, yy, s) || put1({ w: 5, h: 6, k: 'house', pad: 1 }, xx, yy, s)) continue; }
      if (z === 4 && r < 8) { if (put1({ w: 5, h: 6, k: 'house', pad: 1 }, xx, yy, s)) continue; }
      const dens = [0, 30, 26, 30, 14, 10, 78][z];
      if (r >= 100 - dens) {
        const big = (s >> 12) % 3 > 0 || z === 6;
        if (!big || !placeT(xx, yy, 5, 7, () => tree(xx, yy, s))) placeT(xx, yy, 3, 5, () => sapling(xx, yy, s));
      } else if (r < 6 && z !== 0) placeT(xx, yy, 3, 2, () => bush(xx, yy, s));
    }
    draws.sort((a, b) => a[0] - b[0]).forEach(d => d[1]());
    // фонари вдоль улиц: днём столбик, вечером светят
    const lamps = [];
    C.nodes.forEach((n, i) => { if (i % 5 || !n.e.length || n.e[0].t === 'l') return; const hor = Math.abs(C.nodes[n.e[0].to].x - n.x) > Math.abs(C.nodes[n.e[0].to].y - n.y), o = (RW[n.e[0].t] >> 1) + 1, lx = hor ? n.x : n.x - o, ly = hor ? n.y - o : n.y; if (lx < 1 || ly < 2 || C.ter[ly * W + lx] || road[ly * W + lx]) return; lamps.push([lx, ly]); R(lx, ly - 1, 1, 2, '#1a222d'); R(lx, ly - 2, 1, 1, '#b9c6d2'); });

    for (const [cl, p] of spots) {
      if (cl.hq || cl.late || cl.branch || cl.desk) continue;   // пришедших позже рисует drawScene: они есть не в каждой партии
      sh(p.x + 7, p.y - 5, 2, 6); sh(p.x - 5, p.y + 1, 13, 1);
      putO(ctx, SPR[cl.kind], p.x - 6, p.y - 14);
      if (winter && SPRTOP[cl.kind]) R(p.x - 6, p.y - 14 + SPRTOP[cl.kind], 12, 1, SNOW);
    }
    R(L.hq.x - 2, L.hq.y + 1, 5, 1, PAL.y);
    // вечерние огни одной картинкой: окна и фонари
    const n = document.createElement('canvas'); n.width = W; n.height = H;
    const nx = n.getContext('2d');
    nx.fillStyle = 'rgba(251,224,138,.16)'; for (const [x, y] of lamps) { nx.fillRect(x - 2, y - 3, 5, 5); nx.fillRect(x - 1, y - 4, 3, 7); nx.fillRect(x - 3, y - 2, 7, 3); }
    nx.fillStyle = '#fbe08a'; for (const [x, y] of lamps) nx.fillRect(x, y - 2, 1, 1);
    nx.fillStyle = '#f2c14e'; for (const [x, y] of lights) nx.fillRect(x, y, 1, 1);
    c.night = n; c.smoke = smoke;
    return (grounds[key] = c);
  }
  // Заезд от улицы к двери здания.
  function spur(ctx, p, d, winter) {
    ctx.fillStyle = winter ? '#5a6476' : '#3e4858';
    // уголком: вдоль фасада до улицы, потом по прямой к ней — два прямоугольника
    const y = p.y + 1, x0 = Math.min(p.x, d.x), y0 = Math.min(y, d.y);
    ctx.fillRect(x0, y, Math.abs(d.x - p.x) + 2, 2); ctx.fillRect(d.x, y0, 2, Math.abs(d.y - y) + 2);
  }

  // Кто где стоит. Возвращает список { p, x, y, pose, where } — нужен и рисованию, и странице (зоны касания).
  function place(L, s) {
    const out = [], seat = {}, at = {};
    const room = (k, p, pose, x0, step) => {
      const r = L.rooms[k], n = seat[k] = (seat[k] || 0) + 1;
      const x = r.x + x0 + (n - 1) * step;
      if (x + 9 > r.x + r.w - 1) return;
      out.push({ p, x, y: r.y + r.h - 5 - (pose === 'sit' ? 13 : 14), pose, where: k });
    };
    for (const p of s.staff) {
      let st = G.techState(s, p);
      if (st.st === 'mate') { const m = s.staff.find(x => x.id === st.with), ms = m && m.mate === p.id ? G.techState(s, m) : null; st = ms && (ms.st === 'job' || ms.st === 'pm') ? ms : { st: m && m.mate === p.id ? 'idle' : p.van ? 'idle' : 'novan' }; }
      if (st.st === 'course') room('class', p, 'sit', 4, 10);
      else if (st.st === 'rest') room('crew', p, 'sit', 3, 10);
      else if (st.st === 'proj') room('lab', p, 'work', 5, 11);
      else if (st.st === 'job' || st.st === 'pm') {
        const t = st.place || s.tickets.find(x => x.id === st.ticket), q = L.pos(t), key = q.x + ':' + q.y, n = at[key] = (at[key] || 0) + 1;
        out.push({ p, x: st.place ? Math.max(2, q.x - 17 - (n - 1) * 8) : Math.min(L.W - 10, q.x + 7 + (n - 1) * 8), y: q.y - 13, pose: 'work', where: 'map', zone: t.zone });
      } else if (p.at && s.branch) {   // свободные мастера мастерской стоят у неё на карте
        const n = at.br = (at.br || 0) + 1;
        out.push({ p, x: Math.min(L.W - 10, L.br.x - 17 + (n - 1) * 8), y: L.br.y - 10, pose: 'stand', where: 'map', zone: 'akron' });
      } else room(st.st === 'novan' ? 'crew' : 'garage', p, 'stand', st.st === 'novan' ? 22 : L.rooms.garage.w - 12, st.st === 'novan' ? 10 : -10);
    }
    return out;
  }

  // Фоны комнат из набора art/: по файлу на уровень офиса; пока не загрузились — стены рисует код.
  const roomArt = [0, 1, 2].map(i => { if (typeof Image === 'undefined') return null; const im = new Image(); im.onload = () => { im.ok = true; if (root.Gfx && root.Gfx.onart) root.Gfx.onart(); }; im.src = 'art/rooms' + i + '.png'; return im; });
  function drawBase(ctx, L, s, f, vansOut) {
    const lv = s.office, R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const wall = ['#5e3a30', '#3e5468', '#2c4763'][lv], floor = ['#4a4f57', '#6e5236', '#8795a3'][lv];
    const y0 = L.mapH, has = s.comfort || {};
    // крыша
    R(0, y0, L.W, L.roof, '#0b0f14');
    if (lv === 0) { R(0, y0 + 4, L.W, 5, '#6c7683'); for (let x = 0; x < L.W; x += 4) R(x, y0 + 4, 1, 5, '#515a66'); R(0, y0 + 3, L.W, 1, '#8b9bab'); }
    else if (lv === 1) { R(0, y0 + 3, L.W, 6, '#56687a'); R(0, y0 + 2, L.W, 1, PAL.w); R(0, y0 + 8, L.W, 1, '#2b3746'); }
    else { R(0, y0 + 2, L.W, 7, '#3b6ea5'); R(0, y0 + 1, L.W, 1, PAL.c); for (let x = 3; x < L.W; x += 12) R(x, y0 + 4, 8, 3, PAL.c); R(L.W - 9, y0 - 7, 1, 9, PAL.g); R(L.W - 8, y0 - 7, 5, 3, PAL.y); }
    if (s.upgrades.gps) { const gx = L.W - 22; R(gx + 2, y0 - 3, 1, 5, PAL.g); R(gx, y0 - 5, 5, 2, PAL.w); R(gx + 1, y0 - 3, 3, 1, PAL.W); if (f % 4 < 2) R(gx + 2, y0 - 7, 1, 1, PAL.r); }
    const bg = roomArt[lv] && roomArt[lv].ok ? roomArt[lv] : null;
    ROOMS.forEach(([k], ri) => {
      const r = L.rooms[k], fy = r.y + r.h - 5;
      if (bg) ctx.drawImage(bg, ri % 3 * 80, (ri / 3 | 0) * 36, r.w, 36, r.x, r.y, r.w, 36);
      else {
      R(r.x, r.y, r.w, r.h, wall);
      if (lv === 0) for (let yy = r.y + 3; yy < fy; yy += 4) { R(r.x, yy, r.w, 1, '#4a2c25'); for (let x = r.x + ((yy / 4 | 0) % 2) * 4; x < r.x + r.w; x += 8) R(x, yy - 3, 1, 3, '#4a2c25'); }
      else if (lv === 1) R(r.x, r.y, r.w, 2, '#4d667d');
      else for (let x = r.x + 7; x < r.x + r.w; x += 9) R(x, r.y, 1, r.h - 5, '#27405a');
      R(r.x, fy, r.w, 5, floor); R(r.x, fy, r.w, 1, '#00000033');
      if (lv === 2) for (let x = r.x; x < r.x + r.w; x += 6) R(x, fy + 1, 3, 4, '#7a8795');
      }
      const cx = r.x + (r.w >> 1);
      if (k === 'garage') {
        if (!bg) { R(r.x + 3, r.y + 9, r.w - 7, fy - r.y - 9, '#232c38');
        for (let yy = r.y + 9; yy < fy; yy += 3) R(r.x + 3, yy, r.w - 7, 1, '#2f3a48'); }
        const home = Math.max(0, s.vans - vansOut), fit = Math.max(1, Math.floor((r.w - 14) / 23));
        if (has.tools) {   // щит с инструментом на стене
          const tx = r.x + 4, ty = r.y + 12 - 1;
          R(tx, ty, 20, 6, '#a8794a'); R(tx, ty, 20, 1, '#c79a66'); R(tx, ty + 5, 20, 1, '#7a5530');
          R(tx + 2, ty + 1, 1, 4, PAL.w); R(tx + 1, ty + 1, 3, 1, PAL.w); R(tx + 6, ty + 1, 1, 2, PAL.r); R(tx + 6, ty + 3, 1, 2, PAL.g); R(tx + 9, ty + 1, 1, 2, PAL.y); R(tx + 9, ty + 3, 1, 2, PAL.g); R(tx + 12, ty + 1, 3, 2, PAL.W); R(tx + 13, ty + 3, 1, 2, PAL.t); R(tx + 17, ty + 1, 1, 4, PAL.b);
        }
        const up = has.lift ? 4 : 0;
        for (let i = 0; i < Math.min(home, fit); i++) drawVan(ctx, r.x + 2 + i * 23, fy - 12 - (i ? 0 : up), G.liveryOf(s));
        if (has.lift) {   // подъёмник: две стойки, лапы держат первый фургон
          for (const x of [r.x + 1, r.x + 24]) { R(x, fy - 15, 2, 15, '#d9a21b'); R(x, fy - 15, 1, 15, PAL.y); R(x - (x > r.x + 2 ? 0 : 1), fy - 1, 3, 1, PAL.K); }
          R(r.x + 3, fy - up, 21, 1, PAL.d); R(r.x + 3, fy - up - 1, 21, 1, PAL.g);
        }
        // Изношенный фургон дымит, записанный в сервис стоит на домкрате с жёлтым конусом.
        const fl = (s.fleet || []).filter(v => !v.shop), worn = fl.some(v => v.wear >= G.VAN.WARN), shop = (s.fleet || []).some(v => v.shop);
        if (worn && home > 0) { const sx = r.x + 3; for (let j = 0; j < 3; j++) { const k = (f + j * 3) % 9; R(sx + (k >> 1) + (j & 1), fy - 13 - k - up, k > 5 ? 3 : 2, 2, k > 5 ? '#9aa4ad77' : '#b8c1c9'); } }
        if (shop && home > 0) { const sx = r.x + 2 + (Math.min(home, fit) - 1) * 23; R(sx + 19, fy - 3, 3, 3, PAL.y); R(sx + 20, fy - 5, 1, 2, PAL.y); R(sx + 18, fy - 1, 5, 1, PAL.K); }
        if (s.upgrades.gps) { R(r.x + r.w - 9, r.y + 2, 6, 5, PAL.K); R(r.x + r.w - 8, r.y + 3, 4, 3, PAL.n); R(r.x + r.w - 7 + f % 3, r.y + 4, 1, 1, PAL.r); }
      } else if (k === 'crew') {
        if (has.sofa) {   // большой диван с подушками и телевизор
          R(r.x + 2, fy - 11, 25, 5, '#3f8f86'); R(r.x + 2, fy - 11, 25, 1, '#5fb3a8'); R(r.x + 2, fy - 6, 25, 5, '#2f6f68'); R(r.x + 1, fy - 8, 3, 7, '#4a9d93'); R(r.x + 25, fy - 8, 3, 7, '#4a9d93'); R(r.x + 14, fy - 10, 1, 8, '#275b55'); R(r.x + 19, fy - 9, 4, 3, PAL.y); R(r.x + 2, fy - 1, 2, 1, PAL.K); R(r.x + 25, fy - 1, 2, 1, PAL.K);
          const tv = [PAL.c, PAL.n, PAL.b, PAL.y][(f >> 2) % 4], tx = r.x + r.w - 13, ty = r.y + 5; R(tx, ty, 11, 8, PAL.K); R(tx + 1, ty + 1, 9, 6, '#1d2f45'); R(tx + 1, ty + 4, 9, 3, PAL.M); R(tx + 1 + f % 6, ty + 2, 3, 2, tv); R(tx + 7, ty + 3, 2, 2, PAL.w);
        } else { R(r.x + 2, fy - 9, 20, 3, PAL.P); R(r.x + 2, fy - 6, 20, 5, PAL.p); R(r.x + 2, fy - 1, 2, 1, PAL.K); R(r.x + 20, fy - 1, 2, 1, PAL.K); }
        R(r.x + r.w - 9, fy - 12, 6, 12, PAL.d); R(r.x + r.w - 8, fy - 10, 4, 3, PAL.K); R(r.x + r.w - 7, fy - 5, 2, 3, PAL.w); R(r.x + r.w - 8, fy - 11, 1, 1, f % 2 ? PAL.r : PAL.R);
        if (has.coffee) {   // столик с кофемашиной, из чашки идёт пар
          const x = r.x + r.w - 18; R(x - 1, fy - 5, 9, 1, PAL.t); R(x, fy - 4, 1, 4, PAL.T); R(x + 6, fy - 4, 1, 4, PAL.T);
          R(x, fy - 12, 6, 7, PAL.d); R(x, fy - 12, 6, 1, PAL.g); R(x + 1, fy - 9, 4, 3, PAL.K); R(x + 2, fy - 7, 2, 1, PAL.w); R(x + 4, fy - 11, 1, 1, f % 6 < 3 ? PAL.r : PAL.n);
          if (f % 4 < 3) R(x + 2 + (f & 1), fy - 9 - (f % 3 ? 0 : 1), 1, 1, '#ffffffaa');
        }
        if (!bg && !has.sofa) { R(cx - 3, r.y + 5, 9, 7, PAL.e); R(cx - 2, r.y + 6, 3, 2, PAL.r); R(cx - 2, r.y + 9, 7, 1, PAL.G); }
        // Награды фирмы: таблички над диваном (до восьми), с двенадцати — кубок на автомате.
        const aw = Object.keys(s.awards || {}).length;
        for (let i = 0; i < Math.min(aw, 8); i++) { const ax = r.x + 3 + (i % 4) * 5, ay = fy - 15 - (i / 4 | 0) * 5; R(ax, ay, 4, 4, PAL.Y); R(ax + 1, ay + 1, 2, 2, i % 3 === 2 ? PAL.w : PAL.y); }
        if (aw >= 12) { const tx = r.x + r.w - 8, ty = fy - 17; R(tx, ty, 4, 3, PAL.y); R(tx - 1, ty, 1, 2, PAL.Y); R(tx + 4, ty, 1, 2, PAL.Y); R(tx + 1, ty + 3, 2, 1, PAL.Y); R(tx, ty + 4, 4, 1, PAL.Y); if (f % 6 === 0) R(tx + 1, ty, 1, 1, PAL.w); }
        // Кубки чемпионата мастеров: полка под потолком, до трёх штук.
        const cups = Math.min((s.stats || {}).cup || 0, 3);
        if (cups) { const w = cups * 7 + 1, x = cx - (w >> 1) + 2, y = r.y + 11; R(x, y, w, 1, PAL.t); for (let i = 0; i < cups; i++) { const q = x + 1 + i * 7; R(q + 1, y - 7, 4, 4, PAL.y); R(q, y - 6, 1, 2, PAL.Y); R(q + 5, y - 6, 1, 2, PAL.Y); R(q + 2, y - 3, 2, 2, PAL.Y); R(q + 1, y - 1, 4, 1, PAL.T); if ((f + i * 4) % 14 === 0) R(q + 2, y - 7, 1, 1, PAL.w); } }
      } else if (k === 'store') {
        const box = s.desk ? 'desk' : null, dk = Object.keys(G.PARTS).filter(q => G.PARTS[q].desk), have = q => q === box ? dk.reduce((a, d) => a + (s.parts[d] || 0), 0) : s.parts[q], lackOf = q => s.tickets.filter(t => t.part === q && t.left == null).length > (s.parts[q] || 0);   // детали ПК и очереди — одной стопкой
        const keys = Object.keys(G.PARTS).filter(q => !G.PARTS[q].desk).concat(box || []), cols = [PAL.b, PAL.n, PAL.w, PAL.c, PAL.y, PAL.p], cw = Math.floor((r.w - 4) / keys.length);
        if (has.rack) {   // стеллаж: стойки и полки за коробками
          R(r.x + 1, fy - 17, r.w - 3, 17, '#1a2430aa');
          for (let j = 0; j < 3; j++) { R(r.x + 1, fy - 1 - j * 5 - (j ? 0 : 0), r.w - 3, 1, PAL.o); R(r.x + 1, fy - 17, r.w - 3, 1, PAL.o); }
          for (let i = 0; i <= keys.length; i++) R(Math.min(r.x + r.w - 3, r.x + 1 + i * cw), fy - 17, 1, 17, PAL.b);
        } else
        R(r.x + 2, fy - 1, r.w - 4, 1, PAL.T);
        keys.forEach((pk, i) => {
          const x = r.x + 3 + i * cw, n = have(pk), lack = pk === box ? dk.some(lackOf) : lackOf(pk);
          for (let j = 0; j < Math.min(n, 3); j++) { R(x, fy - 5 - j * 5, cw - 3, 4, cols[i]); R(x, fy - 2 - j * 5, cw - 3, 1, '#00000044'); }
          text(ctx, Math.min(n, 99), x + (n > 9 ? -1 : 1), r.y + 9, lack ? PAL.r : PAL.w);
          if (lack && f % 2) R(x + cw - 3, r.y + 9, 1, 3, PAL.r), R(x + cw - 3, r.y + 13, 1, 1, PAL.r);
        });
      } else if (k === 'disp' || k === 'lab') {
        const have = s.upgrades[k === 'disp' ? 'dispatcher' : 'lab'], pj = k === 'lab' && s.project;
        if (!have && (pj || (k === 'lab' && s.bench))) {
          R(r.x + 3, fy - 8, r.w - 8, 2, PAL.t); R(r.x + 4, fy - 6, 1, 6, PAL.T); R(r.x + r.w - 7, fy - 6, 1, 6, PAL.T);
        } else if (!have) {
          R(r.x, r.y, r.w, r.h, '#131a22');
          for (let x = r.x + 2; x < r.x + r.w - 3; x += 4) { R(x, r.y + 2, 2, 1, PAL.d); R(x, r.y + r.h - 3, 2, 1, PAL.d); }
          for (let yy = r.y + 2; yy < r.y + r.h - 3; yy += 4) { R(r.x + 2, yy, 1, 2, PAL.d); R(r.x + r.w - 4, yy, 1, 2, PAL.d); }
          R(cx - 1, r.y + 14, 2, 8, PAL.G); R(cx - 4, r.y + 17, 8, 2, PAL.G);
        } else if (k === 'disp') {
          drawFigure(ctx, null, cx - 12, fy - 14, { f, npc: true, look: { skin: SKINS[1], hair: HAIRS[1], style: 'short', shirt: ['#c9861f', '#8f5f14'] } });
          R(cx - 4, fy - 7, 20, 2, PAL.t); R(cx - 3, fy - 5, 1, 5, PAL.T); R(cx + 14, fy - 5, 1, 5, PAL.T);
          R(cx - 1, fy - 15, 8, 7, PAL.K); R(cx, fy - 14, 6, 5, f % 3 ? PAL.c : PAL.b); R(cx + 8, fy - 14, 7, 6, PAL.K); R(cx + 9, fy - 13, 5, 4, PAL.n); R(cx + 9 + f % 4, fy - 12, 1, 1, PAL.w);
        } else {
          R(r.x + 3, fy - 8, r.w - 8, 2, PAL.t); R(r.x + 4, fy - 6, 1, 6, PAL.T); R(r.x + r.w - 7, fy - 6, 1, 6, PAL.T);
          put(ctx, ICONS.atm, r.x + 6, fy - 20); R(r.x + 20, fy - 11, 8, 3, PAL.d); R(r.x + 22, fy - 13, 4, 2, PAL.n);
          R(cx + 6, fy - 22, 1, 10, PAL.g); R(cx + 2, fy - 22, 5, 1, PAL.g); R(cx + 1, fy - 21, 3, 2, PAL.y);
          if (f % 3 === 0) { R(r.x + 16, fy - 12, 1, 1, PAL.y); R(r.x + 18, fy - 14, 1, 1, PAL.w); }
        }
        if (k === 'lab' && s.bench && !pj) {   // аппарат на верстаке: искрит, пока чинят
          put(ctx, { pos: ICONS.pos, pc: ICONS.pc, kiosk: ICONS.kiosk }[s.bench.id] || ICONS.atm, r.x + 6, fy - 20);
          if (s.bench.lo >= s.bench.nodes.length) R(r.x + 18, fy - 12, 2, 2, PAL.n); else if (f % 4 === 0) { R(r.x + 18, fy - 13, 1, 1, PAL.y); R(r.x + 20, fy - 15, 1, 1, PAL.w); }
        }
        if (pj) {   // партия техники: коробки у стены, сделанные — с зелёной меткой
          const n = 6, done = Math.round((1 - s.project.left / s.project.hours) * n), bx = r.x + r.w - 21;
          for (let i = 0; i < n; i++) { const x = bx + (i % 3) * 6, y = fy - 5 - (i / 3 | 0) * 5; R(x, y, 5, 4, '#b98a52'); R(x, y, 5, 1, '#d9ad72'); R(x + 2, y, 1, 4, '#8a6238'); if (i < done) R(x + 3, y + 2, 2, 2, PAL.n); }
          put(ctx, s.project.skill === 'atm' ? ICONS.atm : ICONS.pos, r.x + 6, fy - 20);
          if (f % 3 === 0) R(r.x + 18, fy - 12, 1, 1, PAL.y);
        }
      } else if (k === 'class') {
        R(cx - 12, r.y + 4, 24, 12, PAL.T); R(cx - 11, r.y + 5, 22, 10, PAL.M); R(cx - 8, r.y + 7, 9, 1, PAL.w); R(cx - 8, r.y + 10, 14, 1, PAL.W); R(cx - 8, r.y + 12, 6, 1, PAL.W);
        if (has.screen) {   // проектор под потолком и светлый экран со схемой
          R(cx - 14, r.y + 3, 28, 14, PAL.K); R(cx - 13, r.y + 4, 26, 12, '#eaf4ff'); R(cx - 11, r.y + 6, 7, 8, PAL.b); R(cx - 10, r.y + 7, 5, 3, PAL.c); R(cx - 10, r.y + 12, 5, 1, PAL.K);
          for (let i = 0; i < 3; i++) R(cx - 2, r.y + 6 + i * 3, i === (f >> 2) % 3 ? 13 : 9, 2, i === (f >> 2) % 3 ? PAL.o : PAL.g);
          const px = r.x + r.w - 10; R(px, fy - 8, 7, 3, PAL.w); R(px, fy - 7, 1, 1, PAL.c); R(px + 2, fy - 5, 1, 5, PAL.d); R(px + 4, fy - 5, 1, 5, PAL.d);
        }
      }
      R(r.x + r.w - 1, r.y, 1, r.h, '#0b0f14');
    });
    R(0, L.rooms.disp.y, L.W, 1, '#0b0f14'); R(0, L.H - 2, L.W, 2, '#0b0f14');
  }

  // Кот Вольт: спит на диване, обходит комнату, умывается и возвращается.
  function drawCat(ctx, x, y, pose, f, flip) {
    const R = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(flip ? x + 9 - a - w : x + a, y + b, w, h); }, o = '#e08a35', d = '#b5641c';
    if (pose === 'sleep') { R(1, 3, 7, 3, o); R(2, 2, 5, 1, o); R(3, 3, 1, 2, d); R(5, 3, 1, 2, d); R(0, 5, 3, 1, d); if (f % 8 < 5) { R(8, -(f % 8 >> 1), 2, 1, PAL.w); } return; }
    if (pose === 'sit') { R(2, 2, 4, 4, o); R(4, 0, 4, 3, o); R(4, -1, 1, 1, d); R(7, -1, 1, 1, d); R(7, 1, 1, 1, PAL.K); R(3, 4, 1, 2, d); R(5, 3, 1, 3, PAL.w); R(0, f % 6 < 3 ? 4 : 5, 2, 1, d); return; }
    R(1, 2, 6, 2, o); R(3, 2, 1, 1, d); R(5, 2, 1, 1, d); R(6, 0, 3, 3, o); R(6, -1, 1, 1, d); R(8, -1, 1, 1, d); R(8, 1, 1, 1, PAL.K); R(0, 0, 1, 3, d);
    const s = f & 1; R(1 + s, 4, 1, 2, d); R(3 - s, 4, 1, 2, o); R(5 + s, 4, 1, 2, d); R(7 - s, 4, 1, 2, o);
  }
  function catIn(ctx, r, f, fy, soft) {
    const far = r.w - 12, k = f % 120;
    if (k < 50) return drawCat(ctx, r.x + 15, fy - (soft ? 12 : 11) - 4 + (soft ? 0 : 1), 'sleep', f);
    if (k < 70) return drawCat(ctx, r.x + 6 + Math.round((far - 6) * (k - 50) / 20), fy - 2, 'walk', f);
    if (k < 100) return drawCat(ctx, r.x + far, fy - 2, 'sit', f, true);
    drawCat(ctx, r.x + 6 + Math.round((far - 6) * (120 - k) / 20), fy - 2, 'walk', f, true);
  }

  // Одна комната крупно — для её листа.
  function drawRoom(ctx, L, s, f, key) {
    const r = L.rooms[key];
    ctx.imageSmoothingEnabled = false;
    ctx.save(); ctx.translate(-r.x, -r.y); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    drawBase(ctx, L, s, f, 0);
    place(L, s).filter(w => w.where === key).forEach(w => drawFigure(ctx, w.p, w.x, w.y, { f: f + w.p.id, pose: w.pose }));
    if (key === 'crew' && s.comfort && s.comfort.cat) catIn(ctx, r, f, r.y + r.h - 5, s.comfort.sofa);
    ctx.restore();
  }

  // Мастерская в Акроне изнутри: свои люди, их фургоны, доска с заявками города.
  const AKR = { W: 168, H: 66 };
  function drawBranch(ctx, s, f) {
    const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }, W = AKR.W, fy = 48, there = s.staff.filter(p => p.at), on = there.length > 0;
    ctx.imageSmoothingEnabled = false;
    R(0, 0, W, AKR.H, '#7a4234');
    for (let y = 0; y < fy; y += 4) { R(0, y + 3, W, 1, '#5f3127'); for (let x = (y / 4 & 1) * 4; x < W; x += 8) R(x, y, 1, 3, '#683629'); }
    R(0, 0, W, 5, '#3a2320'); for (let x = 6; x < W; x += 28) R(x, 0, 3, 5, '#52332c');
    R(0, fy, W, AKR.H - fy, '#5b626c'); R(0, fy, W, 1, '#3c424a'); for (let x = 0; x < W; x += 21) R(x, fy + 1, 1, AKR.H - fy, '#4d545e');
    // окно на улицу: погода и время года
    const wx = s.wx || 'clear', winter = G.seasonOf(s.day).id === 'winter', sky = wx === 'clear' ? '#7ec3ee' : '#7f8fa3';
    R(66, 10, 34, 19, PAL.K); R(67, 11, 32, 17, sky);
    R(67, 22, 32, 6, winter ? '#dfe8f0' : '#5d9a4f'); R(70, 16, 6, 8, '#56687a'); R(71, 18, 1, 1, PAL.y); R(73, 20, 1, 1, PAL.y); R(79, 13, 7, 11, '#6d5a7d'); R(81, 15, 1, 1, PAL.y); R(83, 18, 1, 1, PAL.y); R(90, 18, 6, 6, '#8a4a28');
    if (wx === 'clear') R(93, 12, 3, 3, PAL.y); else for (let i = 0; i < 9; i++) { const q = (i * 7 + f * (wx === 'snow' ? 1 : 3)) % 16; R(68 + (i * 11) % 30, 11 + q, 1, wx === 'snow' ? 1 : 2, PAL.w); }
    R(82, 11, 1, 17, PAL.K); R(67, 19, 32, 1, PAL.K); R(65, 29, 36, 2, '#c9b28a');
    // ворота и два места под фургоны
    R(3, 12, 58, fy - 12, '#232c38'); for (let y = 14; y < fy; y += 4) R(3, y, 58, 1, '#2f3a48'); R(2, 11, 60, 2, PAL.y); for (let x = 3; x < 60; x += 6) R(x, 11, 3, 2, PAL.K);
    const vans = there.filter(p => G.hasVan(s, p)), away = p => p.queue.length > 0 || !!p.pm;
    for (let i = 0; i < 4; i++) {
      const x = 7 + (i & 1) * 28, y = i < 2 ? fy - 12 : fy + 4, p = vans[i];
      if (i < 2 && !(p && !away(p))) { for (let j = 0; j < 21; j += 4) R(x + j, fy - 1, 2, 1, PAL.y); }
      if (p && !away(p)) { R(x + 1, y + 11, 20, 1, '#00000055'); drawVan(ctx, x, y, G.liveryOf(s)); R(x + 8, y - 1, 5, 1, look(p).shirt[0]); }
    }
    // доска заявок
    R(106, 9, 26, 21, '#6b4a2b'); R(107, 10, 24, 19, '#c89a5e');
    const tk = s.tickets.filter(t => t.zone === 'akron').sort((a, b) => a.due - b.due);
    tk.slice(0, 8).forEach((t, i) => { const x = 109 + (i % 4) * 5, y = 12 + (i >> 2) * 8; R(x, y, 4, 6, t.tech ? '#c9efcf' : PAL.w); R(x + 1, y + 2, 2, 1, PAL.g); R(x + 1, y + 4, 2, 1, PAL.g); R(x + 1, y - 1, 1, 1, t.tech ? PAL.n : t.due <= s.day ? PAL.r : PAL.y); });
    // верстак, стеллаж, часы
    R(104, fy - 9, 32, 2, PAL.t); R(105, fy - 7, 1, 7, PAL.T); R(134, fy - 7, 1, 7, PAL.T); R(110, fy - 4, 20, 1, PAL.T); put(ctx, ICONS.pos, 121, fy - 20); R(107, fy - 11, 6, 2, PAL.r); R(108, fy - 12, 4, 1, PAL.g);
    R(142, 14, 23, fy - 14, '#33251f'); for (let i = 0; i < 3; i++) { R(141, 24 + i * 11, 25, 1, PAL.o); for (let j = 0; j < 3; j++) if ((i * 3 + j) % 5 !== 3) { R(143 + j * 7, 19 + i * 11, 6, 5, ['#b98a52', PAL.b, PAL.g][(i + j) % 3]); R(143 + j * 7, 19 + i * 11, 6, 1, '#ffffff44'); } } R(141, 13, 1, fy - 13, PAL.b); R(165, 13, 1, fy - 13, PAL.b);
    // лампы
    for (const x of [30, 118]) { R(x, 0, 1, 6, PAL.K); R(x - 4, 6, 9, 2, PAL.d); if (on) { R(x - 3, 8, 7, 1, PAL.y); ctx.fillStyle = 'rgba(255,226,140,.07)'; ctx.beginPath(); ctx.moveTo(x - 4, 9); ctx.lineTo(x + 5, 9); ctx.lineTo(x + 24, fy); ctx.lineTo(x - 23, fy); ctx.fill(); } }
    there.filter(p => !away(p)).forEach((p, i) => { const x = [66, 80, 94, 108][i % 4], y = fy - 11 + (i & 1) * 3; R(x + 1, y + 14, 8, 1, '#00000044'); drawFigure(ctx, p, x, y, { f: f + p.id, pose: 'stand' }); });
    if (!on) R(0, 0, W, AKR.H, 'rgba(8,12,24,.55)');
  }

  // Маршруты фургонов по отчёту дня. snap — состояние до расчёта (люди, фургоны), rep — s.report.
  function makeAnim(L, snap, rep) {
    const vans = [], events = [];
    for (const p of snap.staff) {
      const trips = rep.trips.filter(t => t.tech === p.id && t.res !== 'part');
      if (!trips.length) continue;
      const C = city(L), hn = C.door(L.home(p)).n, pts = [{ x: C.nodes[hn].x, y: C.nodes[hn].y }];
      let at = hn;
      const drive = (to, stop, q) => { const path = C.route(at, to); for (let i = 1; i < path.length; i++) pts.push({ x: C.nodes[path[i]].x, y: C.nodes[path[i]].y }); if (stop) { if (path.length < 2) pts.push({ x: C.nodes[to].x, y: C.nodes[to].y }); const e = pts[pts.length - 1]; e.stop = stop; e.mx = q.x; e.my = q.y; } at = to; };
      for (const t of trips) { const q = L.pos(t); drive(C.door(q).n, t, q); }
      drive(hn);
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) + (pts[i].stop ? 14 : 0));
      const total = cum[cum.length - 1];
      pts.forEach((q, i) => { if (q.stop && q.stop.res === 'ok' && q.stop.pay) events.push({ at: (cum[i] - 14) / total, pay: q.stop.pay }); else if (q.stop && q.stop.res === 'fail') events.push({ at: (cum[i] - 14) / total, pay: 0, bad: true }); });
      vans.push({ p, pts, cum, total });
    }
    return { vans, events, u: 0 };
  }

  function drawAnim(ctx, L, anim, l) {
    for (const v of anim.vans) {
      const d = anim.u * v.total;
      let x = v.pts[0].x, y = v.pts[0].y, dir = 1, vert = 0;
      for (let i = 1; i < v.pts.length; i++) {
        const a = v.pts[i - 1], b = v.pts[i], wait = b.stop ? 14 : 0, seg = v.cum[i] - v.cum[i - 1] - wait;
        if (d >= v.cum[i]) { x = b.x; y = b.y; continue; }
        const k = Math.min(1, (d - v.cum[i - 1]) / Math.max(1, seg));
        x = a.x + (b.x - a.x) * k; y = a.y + (b.y - a.y) * k; dir = b.x >= a.x ? 1 : -1; vert = Math.abs(b.y - a.y) > Math.abs(b.x - a.x) ? (b.y > a.y ? 1 : -1) : 0;
        break;
      }
      for (let i = 1; i < v.pts.length - 1; i++) {
        const b = v.pts[i], arrive = v.cum[i] - 14;
        if (!b.stop || d < arrive) continue;
        const t = b.stop, sx = b.mx - 4, sy = b.my - 25;
        ctx.fillStyle = PAL.K; ctx.fillRect(sx - 1, sy - 1, 9, 9);
        put(ctx, t.res === 'ok' ? SPR.ok7 : t.res === 'fail' ? SPR.fail7 : SPR.go7, sx, sy);
        const age = d - arrive;
        if (t.res === 'ok' && age < 30) { const str = '+' + t.pay, tx = Math.max(1, Math.min(L.W - str.length * 4 - 1, b.mx - str.length * 2)), ty = sy - 8 - Math.round(age / 4); ctx.fillStyle = PAL.K; ctx.fillRect(tx - 1, ty - 1, str.length * 4 + 1, 7); text(ctx, str, tx, ty, PAL.n); }
      }
      if (anim.u < 1) {
        // фургон повёрнут по ходу: вбок, от нас (вверх по карте) или к нам
        ctx.fillStyle = 'rgba(8,12,24,.3)';
        if (vert) { const vx = Math.round(x) - 3, vy = Math.round(y) - 5; ctx.fillRect(vx + 1, vy + 8, 6, 1); putO(ctx, paint(vert < 0 ? SPR.carU : SPR.carD, l), vx, vy); ctx.fillStyle = look(v.p).shirt[0]; ctx.fillRect(vx + 2, vy - 1, 3, 1); }
        else { const vx = Math.round(x) - 5, vy = Math.round(y) - 5; ctx.fillRect(vx + 1, vy + 7, 10, 1); putO(ctx, paint(SPR.car, l), vx, vy, dir < 0 ? 11 : 0); ctx.fillStyle = look(v.p).shirt[0]; ctx.fillRect(vx + (dir < 0 ? 5 : 2), vy - 1, 4, 1); }
      }
    }
  }

  // Плитки погоды из art/: дождь, снег, осенние листья. Не загрузились — карта просто без осадков.
  const wxArt = {};
  ['rain', 'snow', 'leaf'].forEach(k => { if (typeof Image === 'undefined') return; const im = new Image(); im.onload = () => { im.ok = true; }; im.src = 'art/wx_' + k + '_tile.png'; wxArt[k] = im; });
  // Дождь реже: из плитки убрана каждая вторая капля (делается один раз).
  let rainC = null;
  function thinRain(im) {
    if (rainC) return rainC;
    const c = document.createElement('canvas'), w = c.width = im.width, h = c.height = im.height, x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    try {
      const id = x.getImageData(0, 0, w, h), d = id.data, seen = new Uint8Array(w * h); let n = 0;
      for (let i = 0; i < w * h; i++) {
        if (seen[i] || !d[i * 4 + 3]) continue;
        const drop = [i], kill = n++ % 2; seen[i] = 1;
        for (let k = 0; k < drop.length; k++) { const p = drop[k], px = p % w, py = (p / w) | 0; if (kill) d[p * 4 + 3] = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const qx = px + dx, qy = py + dy, q = qy * w + qx; if (qx >= 0 && qy >= 0 && qx < w && qy < h && !seen[q] && d[q * 4 + 3]) { seen[q] = 1; drop.push(q); } } }
      }
      x.putImageData(id, 0, 0);
    } catch (e) {}   // страница с диска: плитку читать нельзя, остаётся как есть
    return (rainC = c);
  }
  function drawWeather(ctx, L, s, f) {
    const season = G.seasonOf(s.day).id, wx = s.wx || 'clear';
    const k = wx !== 'clear' ? wx : season === 'fall' ? 'leaf' : null, im = k && wxArt[k];
    if (wx !== 'clear') { ctx.fillStyle = wx === 'rain' ? 'rgba(30,44,84,.13)' : 'rgba(230,237,243,.12)'; ctx.fillRect(0, 0, L.W, L.mapH); }
    if (!im || !im.ok) return;
    if (k === 'rain') { ctx.save(); ctx.globalAlpha = 0.7; }
    const dx = k === 'rain' ? 63 - (f * 3) % 64 : k === 'snow' ? Math.round(Math.sin(f / 3) * 2) + 2 : (f * 2) % 64, dy = k === 'rain' ? (f * 7) % 64 : k === 'snow' ? (f * 2) % 64 : f % 64;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.W, L.mapH); ctx.clip();
    ctx.translate(dx - 64, dy - 64); ctx.fillStyle = ctx.createPattern(k === 'rain' ? thinRain(im) : im, 'repeat'); ctx.fillRect(0, 0, L.W + 64, L.mapH + 64); ctx.restore();
    if (k === 'rain') ctx.restore();
  }

  // Свет дня в показе: тёплое утро, к вечеру сумерки и огни в окнах.
  function drawLight(ctx, L, u, s) {
    if (u < 0.2) { ctx.fillStyle = 'rgba(255,176,84,' + (0.2 * (1 - u / 0.2)).toFixed(3) + ')'; ctx.fillRect(0, 0, L.W, L.mapH); }
    if (u <= 0.68) return;
    const k = Math.min(1, (u - 0.68) / 0.3);
    ctx.fillStyle = 'rgba(20,18,58,' + (0.42 * k).toFixed(3) + ')'; ctx.fillRect(0, 0, L.W, L.mapH);
    const gr = ground(L, G.seasonOf(s.day).id);
    if (gr.night) { ctx.globalAlpha = Math.min(1, k * 1.6); ctx.drawImage(gr.night, 0, 0); ctx.globalAlpha = 1; }
    if (k < 0.45) return;
    ctx.fillStyle = PAL.y;
    for (const c of G.CLIENTS) { if (!G.clientOn(s, c)) continue; const q = cpos(L, c); ctx.fillRect(q.x - 3, q.y - 5, 1, 2); ctx.fillRect(q.x + 2, q.y - 5, 1, 2); }
    ctx.fillRect(L.hq.x - 4, L.hq.y - 6, 1, 2); ctx.fillRect(L.hq.x + 3, L.hq.y - 6, 1, 2);
    if (s.branch) ctx.fillRect(L.br.x + 2, L.br.y - 6, 2, 2);
  }

  // Жизнь города поверх готовой земли: волны, лодка, огонь маяка, машины, дым труб. Только то, что движется.
  let boatC = null;
  // Парусник со следом — одной картинкой.
  function boat() {
    if (boatC) return boatC;
    boatC = document.createElement('canvas'); boatC.width = 13; boatC.height = 10;
    const x = boatC.getContext('2d'), R = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a + 5, b + 4, w, h); };
    R(-4, 4, 3, 1, '#8cc4ee'); R(0, 3, 7, 1, '#e6edf3'); R(1, 4, 5, 1, '#8a5a3c'); R(3, -3, 1, 6, '#5c3b28'); R(4, -2, 2, 4, '#e6edf3'); R(4, -3, 1, 1, '#e6edf3'); R(6, 0, 1, 2, '#e6edf3'); R(1, 0, 2, 2, '#e5696b');
    outline(boatC, [16, 40, 72]);
    return boatC;
  }
  function drawLife(ctx, L, C, gr, f, winter) {
    const W = L.W, R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    ctx.fillStyle = winter ? '#bfe1f7' : '#8cc4ee';
    for (let i = 0; i < 3; i++) { const x = (i * 61 + f * 2) % W, y = 2 + (i * 5) % Math.max(3, Math.round(11 * L.u)); if (C.ter[y * W + x] === 1) ctx.fillRect(x, y, 3 - i % 2, 1); }
    if (!winter) {   // парусник идёт вдоль берега, за ним след
      const bx = (f + 40) % (W + 30) - 12, by = Math.round(5 * L.u) + (f >> 3) % 2;
      ctx.drawImage(boat(), bx - 5, by - 4);
    }
    if (gr.beacon && f % 4 < 2) { const [x, y] = gr.beacon; R(f % 8 < 4 ? x - 5 : x - 1, y, 7, 1, '#fff6c8'); }
    if (gr.smoke.length) {   // дым всех труб — одна картинка на каждую из девяти фаз, рисуется при первой надобности
      const ph = f % 9, fr = gr.smokeF || (gr.smokeF = []);
      if (!fr[ph]) {
        let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (const [x, y] of gr.smoke) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 8); y0 = Math.min(y0, y - 9); y1 = Math.max(y1, y + 2); }
        const sc = document.createElement('canvas'); sc.width = x1 - x0; sc.height = y1 - y0; const sx = sc.getContext('2d');
        for (const [x, y] of gr.smoke) for (let j = 0; j < 3; j++) { const k = (ph + j * 3 + x) % 9; sx.fillStyle = k > 5 ? 'rgba(200,208,216,.4)' : 'rgba(200,208,216,.75)'; sx.fillRect(x - x0 + (k >> 1), y - y0 - k, k > 5 ? 3 : 2, 2); }
        fr[ph] = [sc, x0, y0];
      }
      ctx.drawImage(fr[ph][0], fr[ph][1], fr[ph][2]);
    }
    for (const c of C.cars) {
      const total = c.cum[c.cum.length - 1], d = (f * 2 + c.off) % (total + 120);
      if (d >= total) continue;
      let i = 1; while (c.cum[i] < d) i++;
      const a = c.pts[i - 1], b = c.pts[i], k = (d - c.cum[i - 1]) / Math.max(1, c.cum[i] - c.cum[i - 1]), x = Math.round(a.x + (b.x - a.x) * k), y = Math.round(a.y + (b.y - a.y) * k);
      if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) { const r = b.x > a.x, yy = y + (r ? 0 : -2); R(x - 3, yy - 1, 6, 4, OUT); R(x - 2, yy, 4, 2, c.col); R(r ? x : x - 1, yy, 1, 1, '#1a222d'); }
      else { const dn = b.y > a.y, xx = x + (dn ? -2 : 0); R(xx - 1, y - 3, 4, 6, OUT); R(xx, y - 2, 2, 4, c.col); R(xx, dn ? y : y - 1, 2, 1, '#1a222d'); }
    }
  }

  // Пока игрок разбирает заявки, город приглушён, а здания с заявками остаются яркими: метки не теряются в пестроте.
  function mute(ctx, L, s) {
    ctx.fillStyle = 'rgba(14,20,36,.28)'; ctx.fillRect(0, 0, L.W, L.mapH);
    for (const t of [...s.tickets].sort((a, b) => L.pos(a).y - L.pos(b).y)) {
      const c = G.CLIENTS.find(c => c.name === t.client), q = L.pos(t);
      putO(ctx, SPR[c ? c.kind : CONTRACT_KIND[t.contract] || 'factory'], q.x - 6, q.y - 14);
    }
  }

  function drawScene(ctx, L, s, f, anim) {
    ctx.imageSmoothingEnabled = false;
    const season = G.seasonOf(s.day).id, gr = ground(L, season), C = city(L);
    ctx.drawImage(gr, 0, 0);
    drawLife(ctx, L, C, gr, f, season === 'winter');
    const lotOf = (q, late) => { const d = C.door(q); if (d.spur) spur(ctx, q, d, season === 'winter'); if (!late) { ctx.fillStyle = 'rgba(8,12,24,.26)'; ctx.fillRect(q.x + 7, q.y - 5, 2, 6); } };
    // здания клиентов по контрактам стоят, пока есть заявка
    const extra = (anim ? anim.vans.flatMap(v => v.pts.filter(p => p.stop).map(p => p.stop)) : []).concat(s.tickets);
    for (const t of extra) if (t.contract && !G.CLIENTS.some(c => c.name === t.client)) { const q = L.pos(t); lotOf(q); putO(ctx, SPR[CONTRACT_KIND[t.contract] || 'factory'], q.x - 6, q.y - 14); }
    // клиенты, пришедшие позже; тот, кто ещё только просится, стоит полупрозрачным
    // мастерская в Акроне: дороги к соседям и само здание; пока её только предлагают — мерцает
    if (s.branch || s.branchTold) {
      const b = L.br;
      if (s.branch) lotOf(b, true); else ctx.globalAlpha = f % 4 < 2 ? 0.35 : 0.6;
      putO(ctx, SPR.br, b.x - 6, b.y - 14);
      ctx.globalAlpha = 1;
      if (s.branch) { ctx.fillStyle = PAL.y; ctx.fillRect(b.x - 2, b.y + 1, 5, 1); }
    }
    for (const c of G.CLIENTS) {
      if (!c.late && !c.branch && !c.desk) continue;
      const on = G.clientOn(s, c), ask = !on && s.leadOffer && s.leadOffer.name === c.name;
      if (!on && !ask) continue;
      const q = cpos(L, c);
      if (ask) ctx.globalAlpha = f % 4 < 2 ? 0.45 : 0.7; else lotOf(q, true);
      putO(ctx, SPR[c.kind], q.x - 6, q.y - 14);
      ctx.globalAlpha = 1;
    }
    for (const c of G.CLIENTS) {
      const x = (s.clients || {})[c.name];
      if (!x || (!x.away && !G.isLoyal(x))) continue;
      const q = cpos(L, c), hx = q.x + 4, hy = q.y - 19 - (x.away ? 0 : (f + c.miles) % 6 === 0 ? 1 : 0);
      ctx.fillStyle = PAL.K; ctx.fillRect(hx - 1, hy - 1, 7, 7);
      if (x.away) { ctx.fillStyle = PAL.w; for (let i = 0; i < 5; i++) { ctx.fillRect(hx + i, hy + i, 1, 1); ctx.fillRect(hx + 4 - i, hy + i, 1, 1); } }
      else { ctx.fillStyle = PAL.r; ctx.fillRect(hx, hy, 2, 3); ctx.fillRect(hx + 3, hy, 2, 3); ctx.fillRect(hx + 1, hy + 1, 3, 3); ctx.fillRect(hx + 2, hy + 4, 1, 1); ctx.fillStyle = PAL.w; ctx.fillRect(hx, hy, 1, 1); }
    }
    if (!anim && s.tickets.length) mute(ctx, L, s);
    const hq = SPR['hq' + s.office], hw = s.office === 2 ? 18 : 14;
    putO(ctx, hq, L.hq.x - (hw >> 1), L.hq.y - 14);   // жёлтая черта у ворот базы уже на земле (ground)
    const busy = anim ? anim.vans.map(v => v.p.id) : [];
    const ppl = place(L, s).filter(w => !busy.includes(w.p.id)), fig = w => drawFigure(ctx, w.p, w.x, w.y, { f: f + w.p.id, pose: w.pose });
    ppl.filter(w => w.where === 'map').forEach(fig);
    if (anim) drawAnim(ctx, L, anim, G.liveryOf(s));
    drawWeather(ctx, L, s, f);
    if (anim) drawLight(ctx, L, anim.u, s);
    drawBase(ctx, L, s, f, anim && anim.u < 1 ? anim.vans.length : 0);
    ppl.filter(w => w.where !== 'map').forEach(fig);
    if (s.comfort && s.comfort.cat) { const r = L.rooms.crew; catIn(ctx, r, f, r.y + r.h - 5, s.comfort.sofa); }
  }

  root.Gfx = { PAL, ICONS, SPR, ROOMS, icon, iconURL, installCSS, look, mood, portrait, portraitURL, drawFigure, layout, place, drawScene, drawRoom, drawBranch, drawVanBig, AKR, makeAnim, put, text };
})(this);

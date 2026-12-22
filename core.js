// 夜市收摊：纯逻辑，不依赖页面，移植微信小游戏时可直接复用。
// 状态 = 摊位数组；摊位 = 层数组，第 0 层在最前；层 = 3 个格子，0 为空，1..14 为货品。
(function (root) {
  const KINDS = 14;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, r) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  const same = l => l[0] && l[0] === l[1] && l[1] === l[2];
  const clone = st => st.map(s => s.map(l => l.slice()));
  const count = st => st.flat(2).filter(Boolean).length;
  const free = st => st.reduce((n, s) => n + s[0].filter(x => !x).length, 0);

  // s 摊位数，k 货品种类，t 三件组数，e 最前层空格数
  function params(n) {
    if (n === 1) return { s: 3, k: 2, t: 2, e: 3 };
    if (n === 2) return { s: 4, k: 3, t: 3, e: 3 };
    if (n === 3) return { s: 4, k: 3, t: 4, e: 3 };
    const s = 2 * Math.min(5, 2 + Math.floor(n / 7));
    const e = n % 5 === 0 ? 3 : n < 14 ? 5 : 4;
    const t = Math.ceil((s * 3 - e) / 3 * (1.3 + n * 0.025));
    return { s, k: Math.min(KINDS, t, 3 + Math.floor(n * 0.4)), t, e };
  }

  function build(seed, p) {
    const r = rng(seed);
    const kinds = shuffle([...Array(KINDS)].map((_, i) => i + 1), r).slice(0, p.k);
    for (;;) {
      const bag = [];
      for (let j = 0; j < p.t; j++) bag.push(kinds[j % p.k], kinds[j % p.k], kinds[j % p.k]);
      shuffle(bag, r);
      const st = [...Array(p.s)].map(() => [[1, 1, 1]]);
      let e = p.e;
      while (e) {
        const l = st[Math.floor(r() * p.s)][0], i = Math.floor(r() * 3);
        if (l[i] && l.filter(Boolean).length > 1) { l[i] = 0; e--; }
      }
      for (const s of st) s[0] = s[0].map(x => x ? bag.pop() : 0);
      while (bag.length) {
        for (const s of shuffle(st.slice(), r)) {
          if (!bag.length) break;
          const size = r() < 0.35 ? 2 : 3;
          const l = bag.splice(-size);
          while (l.length < 3) l.push(0);
          s.push(shuffle(l, r));
        }
      }
      if (!st.some(s => s.some(same))) return st;
    }
  }

  // 走一步并结算：返回是否合法、消除的摊位
  function move(st, a, i, b) {
    if (a === b || !st[a] || !st[b]) return null;
    const x = st[a][0][i], j = st[b][0].indexOf(0);
    if (!x || j < 0) return null;
    st[a][0][i] = 0;
    st[b][0][j] = x;
    let cleared = false;
    if (same(st[b][0])) { st[b][0] = [0, 0, 0]; cleared = true; }
    const revealed = [];
    for (const q of [a, b]) {
      if (!st[q][0].some(Boolean) && st[q].length > 1) { st[q].shift(); revealed.push(q); }
    }
    return { x, j, cleared, revealed };
  }

  // 随机贪心求解：返回步骤 [[a,i,b],...]，找不到返回 null
  function solve(st0, tries, seed) {
    const r = rng(seed || 7);
    let best = null;
    for (let k = 0; k < tries; k++) {
      const st = clone(st0), path = [], seen = new Set();
      const cap = best ? best.length - 1 : count(st0) * 3 + 20;
      while (count(st) && path.length < cap) {
        const vis = {};
        for (const s of st) for (const x of s[0]) if (x) vis[x] = (vis[x] || 0) + 1;
        let top = null, ts = -1e9;
        for (let a = 0; a < st.length; a++) for (let i = 0; i < 3; i++) {
          const x = st[a][0][i];
          if (!x) continue;
          const A = st[a][0].filter(Boolean), mates = A.filter(y => y === x).length - 1;
          for (let b = 0; b < st.length; b++) {
            if (a === b || st[b][0].indexOf(0) < 0) continue;
            const B = st[b][0].filter(Boolean), m = B.filter(y => y === x).length;
            if (A.length === 1 && !B.length && st[a].length === 1) continue;
            let v = r() * 6;
            if (m === 2) v += 100;
            else if (m === 1 && B.length === 1) v += vis[x] >= 3 ? 40 : 10;
            else if (!B.length) v += vis[x] >= 3 ? 14 : -4;
            else v -= 6;
            if (A.length === 1 && st[a].length > 1) v += 22;
            if (A.length === 2 && !mates && st[a].length > 1) v += 5;
            v -= mates * 18;
            if (B.length === 2 && m < 2) v -= 8;
            if (m < 2) {
              const key = JSON.stringify(st) + a + i + b;
              if (seen.has(key)) v -= 60;
            }
            if (v > ts) { ts = v; top = [a, i, b]; }
          }
        }
        if (!top) break;
        seen.add(JSON.stringify(st) + top.join(''));
        move(st, ...top);
        path.push(top);
      }
      if (!count(st)) best = path;
    }
    return best;
  }

  // 每关都先求解，解不出就换一副，所以发出的关卡必定能通
  function make(seed, p) {
    for (let salt = 0; salt < 200; salt++) {
      const st = build(seed * 1009 + salt, p);
      const path = solve(st, 12, seed + salt);
      if (path) return { st, par: path.length, time: Math.max(45, Math.min(150, Math.round((path.length * 2.6 + 20) / 5) * 5)) };
    }
    throw new Error('no level');
  }
  const level = n => make(n, params(n));
  // 每日一摊：北京时间，全员同一局
  const dayKey = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
  const daily = key => make(+key.replace(/-/g, '') % 1000003, params(18));

  const api = { KINDS, LEVELS: 30, params, level, daily, dayKey, move, solve, count, free, clone };
  if (typeof module !== 'undefined') module.exports = api;
  root.Core = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

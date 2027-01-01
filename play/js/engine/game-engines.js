import { saveScore } from '../appwrite/game-data-adapter.js';
import { awardGameXp } from '../appwrite/xp-adapter.js';

export function mountGame(container, game, onScore) {
  let cleanup = () => {};
  let finished = false;
  const finish = async (score) => {
    if (finished) return;
    finished = true;
    const p = saveScore(game.id, score);
    try {
      const reward = await awardGameXp(game.id, score);
      if (onScore) onScore(score, { ...p, ...reward });
      if (reward.alreadyClaimed) hud.textContent += ' · Daily XP already claimed';
      else if (reward.earned) hud.textContent += ` · +${reward.earned} XP`;
    } catch (error) {
      if (onScore) onScore(score, p);
      hud.textContent += ' · XP could not sync';
      console.warn('PBK XP reward failed:', error);
    }
  };

  container.innerHTML = '';
  const hud = document.createElement('div');
  hud.className = 'game-hud';
  const stage = document.createElement('div');
  stage.style.width = '100%';
  stage.style.display = 'flex';
  stage.style.flexDirection = 'column';
  stage.style.alignItems = 'center';
  stage.style.gap = '10px';
  stage.tabIndex = -1;
  stage.setAttribute('aria-label', `${game.title} game area. Use the keyboard controls described below.`);
  stage.style.outline = 'none';
  const instr = document.createElement('div');
  instr.className = 'game-instructions';
  instr.textContent = game.desc;
  container.append(hud, stage, instr);
  stage.focus({ preventScroll: true });

  const e = game.engine;
  const cfg = game.config || {};
  if (['DODGE', 'CATCH', 'PONG', 'BREAKOUT'].includes(e)) instr.textContent += ' Use ←/→ or A/D to move.';
  else if (e === 'SNAKE') instr.textContent += ' Use the arrow keys or W/A/S/D to steer.';

  // --- CANVAS HELPER ---
  function makeCanvas(w = 420, h = 320) {
    const c = document.createElement('canvas');
    c.id = 'gameCanvas';
    c.width = w; c.height = h;
    stage.appendChild(c);
    return { c, ctx: c.getContext('2d') };
  }

  if (e === 'DODGE' || e === 'CATCH') {
    const { c, ctx } = makeCanvas(400, 320);
    let px = 180, pw = 46, score = 0, lives = 3, alive = true, items = [], keys = {};
    const onKey = (ev, d) => {
      if (ev.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const key = ev.key.toLowerCase();
      if (['arrowleft', 'arrowright'].includes(key)) ev.preventDefault();
      if (['arrowleft', 'arrowright', 'a', 'd'].includes(key)) keys[key] = d;
    };
    const kd = (ev) => onKey(ev, true), ku = (ev) => onKey(ev, false);
    document.addEventListener('keydown', kd, true); document.addEventListener('keyup', ku, true);
    const onMove = (ev) => {
      const r = c.getBoundingClientRect();
      const x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      px = Math.max(0, Math.min(c.width - pw, (x / r.width) * c.width - pw / 2));
    };
    c.addEventListener('mousemove', onMove); c.addEventListener('touchmove', onMove, { passive: true });
    let raf;
    function loop() {
      if (!alive) return;
      if (keys.arrowleft || keys.a) px = Math.max(0, px - 6);
      if (keys.arrowright || keys.d) px = Math.min(c.width - pw, px + 6);
      if (Math.random() < (cfg.spawnRate || 0.04)) items.push({ x: Math.random() * (c.width - 18), y: -16, s: (cfg.speed || 4) + Math.random() * 1.5 });
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(px, c.height - 24, pw, 14);
      items.forEach((it) => { it.y += it.s; ctx.fillStyle = cfg.color || '#38bdf8'; ctx.beginPath(); ctx.arc(it.x + 8, it.y + 8, 8, 0, Math.PI * 2); ctx.fill(); });
      items = items.filter((it) => {
        const hit = it.y + 16 >= c.height - 24 && it.y <= c.height - 10 && it.x + 16 >= px && it.x <= px + pw;
        if (hit) {
          if (e === 'DODGE') { lives--; } else { score += 10; }
          return false;
        }
        if (it.y > c.height) {
          if (e === 'DODGE') score += 5; else lives--;
          return false;
        }
        return true;
      });
      hud.textContent = `Score: ${score}  |  Lives: ${lives}`;
      if (lives <= 0) {
        alive = false;
        finish(score);
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 24px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('Game Over! Score: ' + score, c.width / 2, c.height / 2);
        return;
      }
      raf = requestAnimationFrame(loop);
    }
    loop();
    cleanup = () => { alive = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', kd, true); document.removeEventListener('keyup', ku, true); };
  }

  else if (e === 'SNAKE') {
    const { c, ctx } = makeCanvas(320, 320);
    const sz = 16, cols = 20;
    let snake = [{ x: 10, y: 10 }], dir = { x: 1, y: 0 }, food = { x: 14, y: 10 }, score = 0, alive = true;
    const kd = (ev) => {
      if (ev.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const key = ev.key.toLowerCase();
      if (key.startsWith('arrow')) ev.preventDefault();
      if ((key === 'arrowup' || key === 'w') && dir.y === 0) dir = { x: 0, y: -1 };
      if ((key === 'arrowdown' || key === 's') && dir.y === 0) dir = { x: 0, y: 1 };
      if ((key === 'arrowleft' || key === 'a') && dir.x === 0) dir = { x: -1, y: 0 };
      if ((key === 'arrowright' || key === 'd') && dir.x === 0) dir = { x: 1, y: 0 };
    };
    document.addEventListener('keydown', kd, true);
    const tc = document.createElement('div'); tc.className = 'touch-controls';
    [['⬆️', { x: 0, y: -1 }], ['⬅️', { x: -1, y: 0 }], ['⬇️', { x: 0, y: 1 }], ['➡️', { x: 1, y: 0 }]].forEach(([lbl, d]) => {
      const b = document.createElement('button'); b.textContent = lbl; b.onclick = () => { if (dir.x !== -d.x || dir.y !== -d.y) dir = d; }; tc.appendChild(b);
    });
    stage.appendChild(tc);
    const timer = setInterval(() => {
      if (!alive) return;
      const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      if (head.x < 0 || head.x >= cols || head.y < 0 || head.y >= cols || snake.some((s) => s.x === head.x && s.y === head.y)) {
        alive = false; clearInterval(timer); finish(score);
        hud.textContent = `Game Over! Score: ${score}`;
        return;
      }
      snake.unshift(head);
      if (head.x === food.x && head.y === food.y) {
        score += 10;
        food = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * cols) };
      } else snake.pop();
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#f43f5e'; ctx.fillRect(food.x * sz + 2, food.y * sz + 2, sz - 4, sz - 4);
      ctx.fillStyle = cfg.color || '#10b981';
      snake.forEach((s) => ctx.fillRect(s.x * sz + 1, s.y * sz + 1, sz - 2, sz - 2));
      hud.textContent = `Score: ${score}`;
    }, cfg.tick || 130);
    cleanup = () => { alive = false; clearInterval(timer); document.removeEventListener('keydown', kd, true); };
  }

  else if (e === 'PONG' || e === 'BREAKOUT') {
    const { c, ctx } = makeCanvas(400, 320);
    let px = 155, pw = cfg.paddleW || 90, bx = 200, by = 180, dx = (cfg.speed || 4.2) * 0.7, dy = -(cfg.speed || 4.2);
    let score = 0, alive = true, bricks = [], keys = {};
    const keyDown = (ev) => {
      if (ev.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const key = ev.key.toLowerCase();
      if (['arrowleft', 'arrowright'].includes(key)) ev.preventDefault();
      keys[key] = true;
    };
    const keyUp = (ev) => { keys[ev.key.toLowerCase()] = false; };
    document.addEventListener('keydown', keyDown, true);
    document.addEventListener('keyup', keyUp, true);
    if (e === 'BREAKOUT') {
      const rows = cfg.rows || 4, cols = cfg.cols || 7;
      for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
        bricks.push({ x: 18 + col * ((c.width - 36) / cols), y: 24 + r * 22, w: (c.width - 48) / cols - 4, h: 16, alive: true });
      }
    }
    const onMove = (ev) => {
      const r = c.getBoundingClientRect();
      const x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      px = Math.max(0, Math.min(c.width - pw, (x / r.width) * c.width - pw / 2));
    };
    c.addEventListener('mousemove', onMove); c.addEventListener('touchmove', onMove, { passive: true });
    let raf;
    function loop() {
      if (!alive) return;
      if (keys.arrowleft || keys.a) px = Math.max(0, px - 7);
      if (keys.arrowright || keys.d) px = Math.min(c.width - pw, px + 7);
      bx += dx; by += dy;
      if (bx < 8 || bx > c.width - 8) dx = -dx;
      if (by < 8) dy = -dy;
      if (by > c.height - 28 && bx >= px && bx <= px + pw && dy > 0) {
        dy = -dy; if (e === 'PONG') score += 5;
      }
      bricks.forEach((b) => {
        if (b.alive && bx > b.x && bx < b.x + b.w && by > b.y && by < b.y + b.h) { b.alive = false; dy = -dy; score += 10; }
      });
      ctx.clearRect(0, 0, c.width, c.height);
      bricks.forEach((b) => { if (b.alive) { ctx.fillStyle = cfg.color || '#a855f7'; ctx.fillRect(b.x, b.y, b.w, b.h); } });
      ctx.fillStyle = '#fff'; ctx.fillRect(px, c.height - 22, pw, 12);
      ctx.fillStyle = cfg.color || '#38bdf8'; ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fill();
      hud.textContent = `Score: ${score}`;
      if (by > c.height) { alive = false; finish(score); hud.textContent = `Game Over! Score: ${score}`; return; }
      if (e === 'BREAKOUT' && bricks.every((b) => !b.alive)) { alive = false; finish(score + 100); hud.textContent = `You Win! Score: ${score + 100}`; return; }
      raf = requestAnimationFrame(loop);
    }
    loop();
    cleanup = () => { alive = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', keyDown, true); document.removeEventListener('keyup', keyUp, true); };
  }

  else if (e === 'CLICKER') {
    const { c, ctx } = makeCanvas(400, 300);
    let score = 0, timeLeft = cfg.time || 20, tx = 200, ty = 150, tr = 24, alive = true;
    function spawn() { tx = 30 + Math.random() * (c.width - 60); ty = 30 + Math.random() * (c.height - 60); }
    function draw() {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = cfg.color || '#ef4444'; ctx.beginPath(); ctx.arc(tx, ty, tr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(tx, ty, tr * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    c.addEventListener('pointerdown', (ev) => {
      if (!alive) return;
      const r = c.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * c.width;
      const y = ((ev.clientY - r.top) / r.height) * c.height;
      if (Math.hypot(x - tx, y - ty) <= tr + 6) { score += 10; spawn(); draw(); }
    });
    draw();
    const timer = setInterval(() => {
      timeLeft--; hud.textContent = `Score: ${score}  |  Time: ${timeLeft}s`;
      if (timeLeft <= 0) { alive = false; clearInterval(timer); finish(score); hud.textContent = `Time Up! Score: ${score}`; }
    }, 1000);
    hud.textContent = `Score: 0  |  Time: ${timeLeft}s`;
    cleanup = () => { alive = false; clearInterval(timer); };
  }

  else if (e === 'MOLE') {
    let score = 0, timeLeft = cfg.time || 20, active = -1;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = 'repeat(3, 82px)';
    const cells = [];
    for (let i = 0; i < 9; i++) {
      const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = '82px'; b.style.fontSize = '2rem';
      b.onclick = () => { if (i === active) { score += 10; active = -1; b.textContent = ''; hud.textContent = `Score: ${score} | Time: ${timeLeft}s`; } };
      cells.push(b); grid.appendChild(b);
    }
    stage.appendChild(grid);
    const pop = setInterval(() => { cells.forEach((c) => c.textContent = ''); active = Math.floor(Math.random() * 9); cells[active].textContent = '👾'; }, cfg.speed || 700);
    const t = setInterval(() => { timeLeft--; hud.textContent = `Score: ${score} | Time: ${timeLeft}s`; if (timeLeft <= 0) { clearInterval(pop); clearInterval(t); finish(score); hud.textContent = `Done! Score: ${score}`; } }, 1000);
    hud.textContent = `Score: 0 | Time: ${timeLeft}s`;
    cleanup = () => { clearInterval(pop); clearInterval(t); };
  }

  else if (e === 'MEMORY') {
    const sets = {
      emoji: ['🎮','🚀','🌟','🔥','💎','🎯','🎵','🍀'],
      space: ['🪐','🚀','🌙','⭐','☄️','🛸','🌌','🔭'],
      animals: ['🦊','🐼','🦁','🐸','🐧','🐙','🦄','🐢'],
      fruit: ['🍎','🍌','🍇','🍓','🍍','🥝'],
      shapes: ['🔴','🟠','🟡','🟢','🔵','🟣','⬛','🔺'],
    };
    const icons = (sets[cfg.theme] || sets.emoji).slice(0, cfg.pairs || 8);
    const deck = [...icons, ...icons].sort(() => Math.random() - 0.5);
    let flipped = [], matched = 0, moves = 0, lock = false;
    const cols = deck.length === 12 ? 4 : 4;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = `repeat(${cols}, 68px)`;
    deck.forEach((sym) => {
      const cell = document.createElement('div'); cell.className = 'board-cell'; cell.style.height = '68px'; cell.style.fontSize = '1.7rem'; cell.textContent = '❓';
      cell.onclick = () => {
        if (lock || cell.dataset.done || cell.dataset.open) return;
        cell.textContent = sym; cell.dataset.open = '1'; flipped.push({ cell, sym });
        if (flipped.length === 2) {
          moves++; lock = true;
          setTimeout(() => {
            if (flipped[0].sym === flipped[1].sym) {
              flipped.forEach((f) => f.cell.dataset.done = '1');
              matched++;
              if (matched === icons.length) { const sc = Math.max(50, 300 - moves * 10); finish(sc); hud.textContent = `Matched all! Score: ${sc}`; }
            } else {
              flipped.forEach((f) => { f.cell.textContent = '❓'; delete f.cell.dataset.open; });
            }
            flipped = []; lock = false;
            if (matched < icons.length) hud.textContent = `Pairs: ${matched}/${icons.length}  |  Moves: ${moves}`;
          }, 550);
        }
      };
      grid.appendChild(cell);
    });
    stage.appendChild(grid);
    hud.textContent = `Pairs: 0/${icons.length}  |  Moves: 0`;
  }

  else if (e === 'SLIDE' || e === 'LIGHTS') {
    const n = cfg.size || 3;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = `repeat(${n}, 62px)`;
    if (e === 'SLIDE') {
      let arr = Array.from({ length: n * n - 1 }, (_, i) => i + 1).concat([0]);
      for (let i = 0; i < 40; i++) {
        const z = arr.indexOf(0), zr = Math.floor(z / n), zc = z % n;
        const nb = [[zr - 1, zc], [zr + 1, zc], [zr, zc - 1], [zr, zc + 1]].filter(([r, c]) => r >= 0 && r < n && c >= 0 && c < n);
        const [nr, nc] = nb[Math.floor(Math.random() * nb.length)];
        const ni = nr * n + nc; [arr[z], arr[ni]] = [arr[ni], arr[z]];
      }
      let moves = 0;
      const moveTile = (i) => {
        const z = arr.indexOf(0);
        if (Math.abs(Math.floor(i / n) - Math.floor(z / n)) + Math.abs((i % n) - (z % n)) !== 1) return;
        [arr[i], arr[z]] = [arr[z], arr[i]];
        moves++;
        render();
        const won = arr.slice(0, -1).every((x, idx) => x === idx + 1);
        if (won) { const sc = Math.max(50, 250 - moves * 2); finish(sc); hud.textContent = `Solved in ${moves} moves!`; }
      };
      const onSlideKey = (ev) => {
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target?.tagName)) return;
        const z = arr.indexOf(0);
        const zr = Math.floor(z / n), zc = z % n;
        const key = ev.key.toLowerCase();
        let tile = -1;
        if (key === 'arrowleft') tile = zr * n + zc + 1;
        else if (key === 'arrowright') tile = zr * n + zc - 1;
        else if (key === 'arrowup') tile = (zr + 1) * n + zc;
        else if (key === 'arrowdown') tile = (zr - 1) * n + zc;
        else return;
        ev.preventDefault();
        if (tile >= 0 && tile < arr.length) moveTile(tile);
      };
      document.addEventListener('keydown', onSlideKey, true);
      const render = () => {
        grid.innerHTML = '';
        arr.forEach((v, i) => {
          const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = '62px'; b.textContent = v || '';
          if (v === 0) b.style.opacity = '0.25';
          b.onclick = () => moveTile(i);
          grid.appendChild(b);
        });
        hud.textContent = `Moves: ${moves}`;
      };
      render();
      instr.textContent += ' Use the arrow keys to slide tiles, or click a tile next to the empty space.';
      cleanup = () => document.removeEventListener('keydown', onSlideKey, true);
    } else {
      let state = Array.from({ length: n * n }, () => Math.random() > 0.5);
      let moves = 0;
      const toggle = (r, c) => { if (r >= 0 && r < n && c >= 0 && c < n) state[r * n + c] = !state[r * n + c]; };
      const render = () => {
        grid.innerHTML = '';
        state.forEach((on, i) => {
          const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = '62px';
          b.style.background = on ? '#a855f7' : 'var(--surface-2)';
          b.textContent = on ? '💡' : '';
          b.onclick = () => {
            const r = Math.floor(i / n), c = i % n;
            toggle(r, c); toggle(r - 1, c); toggle(r + 1, c); toggle(r, c - 1); toggle(r, c + 1);
            moves++; render();
            if (state.every((x) => !x)) { finish(Math.max(50, 250 - moves * 5)); hud.textContent = `All lights off in ${moves} moves!`; }
          };
          grid.appendChild(b);
        });
        hud.textContent = `Moves: ${moves}`;
      };
      render();
    }
    stage.appendChild(grid);
  }

  else if (e === 'MINES') {
    const n = cfg.size || 5, mCount = cfg.mines || 4;
    const mines = new Set();
    while (mines.size < mCount) mines.add(Math.floor(Math.random() * n * n));
    let safeLeft = n * n - mCount, over = false;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = `repeat(${n}, 48px)`;
    for (let i = 0; i < n * n; i++) {
      const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = '48px';
      b.onclick = () => {
        if (over || b.dataset.rev) return;
        b.dataset.rev = '1';
        if (mines.has(i)) { b.textContent = '💣'; b.style.background = '#ef4444'; over = true; hud.textContent = 'Boom! Game Over'; finish(10); return; }
        const r = Math.floor(i / n), c = i % n; let adj = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < n && nc >= 0 && nc < n && mines.has(nr * n + nc)) adj++;
        }
        b.textContent = adj || '✓'; b.style.background = '#1e1b33';
        safeLeft--; hud.textContent = `Safe tiles left: ${safeLeft}`;
        if (safeLeft === 0) { over = true; hud.textContent = 'You cleared the field!'; finish(150); }
      };
      grid.appendChild(b);
    }
    stage.appendChild(grid); hud.textContent = `Safe tiles left: ${safeLeft}`;
  }

  else if (e === 'GUESS') {
    const max = cfg.max || 100, secret = Math.floor(Math.random() * max) + 1;
    let tries = 0;
    const row = document.createElement('div'); row.style.display = 'flex'; row.style.gap = '8px';
    const inp = document.createElement('input'); inp.type = 'number'; inp.placeholder = `1 - ${max}`;
    const btn = document.createElement('button'); btn.className = 'primary'; btn.textContent = 'Guess';
    const msg = document.createElement('div'); msg.style.fontWeight = '700';
    btn.onclick = () => {
      const val = Number(inp.value); if (!val) return; tries++;
      if (val === secret) { const sc = Math.max(20, 150 - tries * 10); msg.textContent = `🎉 Correct in ${tries} tries! (+${sc})`; finish(sc); }
      else msg.textContent = val < secret ? 'Too low! Try higher.' : 'Too high! Try lower.';
      hud.textContent = `Tries: ${tries}`;
    };
    row.append(inp, btn); stage.append(row, msg); hud.textContent = `Range: 1 - ${max}`;
  }

  else if (e === 'SIMON') {
    const colors = ['#ef4444', '#10b981', '#3b82f6', '#f59e0b'];
    let seq = [], idx = 0, round = 0;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = 'repeat(2, 100px)';
    const pads = colors.map((col, i) => {
      const p = document.createElement('div'); p.className = 'board-cell'; p.style.height = '100px'; p.style.background = col; p.style.opacity = '0.6';
      p.onclick = () => {
        p.style.opacity = '1'; setTimeout(() => p.style.opacity = '0.6', 180);
        if (i !== seq[idx]) { hud.textContent = `Wrong! Reached round ${round}`; finish(round * 20); seq = []; return; }
        idx++;
        if (idx === seq.length) setTimeout(nextRound, 500);
      };
      grid.appendChild(p); return p;
    });
    function nextRound() {
      round++; idx = 0; seq.push(Math.floor(Math.random() * 4)); hud.textContent = `Round: ${round}`;
      seq.forEach((s, k) => setTimeout(() => { pads[s].style.opacity = '1'; setTimeout(() => pads[s].style.opacity = '0.6', 280); }, k * (cfg.speed || 550) + 200));
    }
    const startBtn = document.createElement('button'); startBtn.className = 'primary'; startBtn.textContent = 'Start Sequence';
    startBtn.onclick = () => { seq = []; round = 0; nextRound(); };
    stage.append(grid, startBtn);
  }

  else if (e === 'TTT') {
    const n = cfg.size || 3, board = Array(n * n).fill(''); let turn = 'X', over = false;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = `repeat(${n}, ${n === 3 ? 78 : 64}px)`;
    function checkWin() {
      const lines = [];
      for (let i = 0; i < n; i++) {
        lines.push(Array.from({ length: n }, (_, j) => i * n + j));
        lines.push(Array.from({ length: n }, (_, j) => j * n + i));
      }
      lines.push(Array.from({ length: n }, (_, i) => i * n + i));
      lines.push(Array.from({ length: n }, (_, i) => i * n + (n - 1 - i)));
      for (const l of lines) if (board[l[0]] && l.every((idx) => board[idx] === board[l[0]])) return board[l[0]];
      return board.every(Boolean) ? 'DRAW' : null;
    }
    const render = () => {
      grid.innerHTML = '';
      board.forEach((v, i) => {
        const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = n === 3 ? '78px' : '64px'; b.style.fontSize = '1.8rem'; b.textContent = v;
        b.onclick = () => {
          if (over || board[i]) return;
          board[i] = turn;
          const w = checkWin();
          if (w) { over = true; hud.textContent = w === 'DRAW' ? 'Draw!' : `${w} Wins!`; finish(w === 'X' ? 100 : 30); render(); return; }
          turn = turn === 'X' ? 'O' : 'X';
          if (cfg.ai && turn === 'O') {
            const empty = board.map((x, idx) => x ? -1 : idx).filter((x) => x >= 0);
            const pick = empty[Math.floor(Math.random() * empty.length)];
            if (pick !== undefined) board[pick] = 'O';
            const w2 = checkWin();
            if (w2) { over = true; hud.textContent = w2 === 'DRAW' ? 'Draw!' : `${w2} Wins!`; finish(w2 === 'X' ? 100 : 20); render(); return; }
            turn = 'X';
          }
          hud.textContent = `Turn: ${turn}`; render();
        };
        grid.appendChild(b);
      });
    };
    render(); hud.textContent = 'Turn: X'; stage.appendChild(grid);
  }

  else if (e === 'CONNECT4') {
    const cols = cfg.cols || 7, rows = cfg.rows || 6;
    const board = Array.from({ length: rows }, () => Array(cols).fill(''));
    let turn = '🔴', over = false;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = `repeat(${cols}, 44px)`;
    function win(r, c, p) {
      const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
      return dirs.some(([dr, dc]) => {
        let cnt = 1;
        for (const s of [1, -1]) for (let k = 1; k < 4; k++) {
          const nr = r + dr * k * s, nc = c + dc * k * s;
          if (board[nr]?.[nc] === p) cnt++; else break;
        }
        return cnt >= 4;
      });
    }
    const render = () => {
      grid.innerHTML = '';
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = '44px'; b.textContent = board[r][c];
        b.onclick = () => {
          if (over) return;
          for (let rr = rows - 1; rr >= 0; rr--) {
            if (!board[rr][c]) {
              board[rr][c] = turn;
              if (win(rr, c, turn)) { over = true; hud.textContent = `${turn} Wins!`; finish(120); }
              else turn = turn === '🔴' ? '🟡' : '🔴';
              render(); break;
            }
          }
        };
        grid.appendChild(b);
      }
    };
    render(); hud.textContent = `Turn: ${turn}`; stage.appendChild(grid);
  }

  else if (e === 'NIM') {
    let stones = cfg.start || 15, turn = 1;
    const info = document.createElement('div'); info.style.fontSize = '2rem';
    const btns = document.createElement('div'); btns.className = 'touch-controls';
    const upd = () => { info.textContent = '🪨'.repeat(Math.max(0, stones)); hud.textContent = `Stones left: ${stones} | Player ${turn}`; };
    [1, 2, 3].forEach((k) => {
      const b = document.createElement('button'); b.className = 'primary'; b.textContent = `Take ${k}`;
      b.onclick = () => {
        if (stones <= 0 || k > stones) return;
        stones -= k;
        if (stones === 0) { hud.textContent = `Player ${turn} took the last stone & loses!`; finish(40); info.textContent = ''; return; }
        turn = turn === 1 ? 2 : 1; upd();
      };
      btns.appendChild(b);
    });
    stage.append(info, btns); upd();
  }

  else if (e === 'RPS' || e === 'COIN' || e === 'DICE' || e === 'VAULT') {
    let score = 0, round = 0, maxR = cfg.rounds || 5;
    const msg = document.createElement('div'); msg.style.fontSize = '1.15rem'; msg.style.fontWeight = '700';
    const btns = document.createElement('div'); btns.className = 'touch-controls';
    const opts = e === 'RPS' ? ['✊ Rock', '✋ Paper', '✌️ Scissors'] : e === 'COIN' ? ['Heads', 'Tails'] : e === 'DICE' ? ['Higher', 'Lower'] : ['Vault 1', 'Vault 2', 'Vault 3', 'Vault 4', 'Vault 5'];
    opts.forEach((o, i) => {
      const b = document.createElement('button'); b.className = 'primary'; b.textContent = o;
      b.onclick = () => {
        if (round >= maxR && e !== 'VAULT') return;
        round++;
        const r = Math.floor(Math.random() * opts.length);
        if (e === 'RPS') {
          if (i === r) msg.textContent = `Draw! Both picked ${opts[r]}`;
          else if ((i - r + 3) % 3 === 1) { score += 20; msg.textContent = `Win! AI picked ${opts[r]}`; }
          else msg.textContent = `Lose! AI picked ${opts[r]}`;
        } else {
          if (Math.random() > 0.45) { score += 20; msg.textContent = `Nice call! (+20)`; }
          else msg.textContent = `Unlucky! Try again.`;
        }
        hud.textContent = `Round: ${round}/${maxR}  |  Score: ${score}`;
        if (round >= maxR) { finish(score); msg.textContent += ' — Match Complete!'; }
      };
      btns.appendChild(b);
    });
    stage.append(msg, btns); hud.textContent = `Round: 0/${maxR}  |  Score: 0`;
  }

  else if (e === 'CAPTURE') {
    const n = cfg.size || 5, board = Array(n * n).fill(0); let turn = 1;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = `repeat(${n}, 48px)`;
    const render = () => {
      grid.innerHTML = '';
      board.forEach((v, i) => {
        const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = '48px';
        b.style.background = v === 1 ? '#7c3aed' : v === 2 ? '#ec4899' : 'var(--surface-2)';
        b.onclick = () => {
          if (board[i]) return;
          board[i] = turn;
          if (!cfg.pvp) {
            const empty = board.map((x, idx) => x ? -1 : idx).filter((x) => x >= 0);
            if (empty.length) board[empty[Math.floor(Math.random() * empty.length)]] = 2;
          } else turn = turn === 1 ? 2 : 1;
          const p1 = board.filter((x) => x === 1).length, p2 = board.filter((x) => x === 2).length;
          hud.textContent = `Purple: ${p1}  |  Pink: ${p2}`;
          if (board.every(Boolean)) finish(p1 * 10);
          render();
        };
        grid.appendChild(b);
      });
    };
    render(); hud.textContent = 'Purple: 0  |  Pink: 0'; stage.appendChild(grid);
  }

  else if (e === 'REACT') {
    const pad = document.createElement('button'); pad.style.width = '260px'; pad.style.height = '150px'; pad.style.fontSize = '1.2rem';
    let waiting = false, ready = false, start = 0, t;
    pad.textContent = 'Click to Start';
    pad.onclick = () => {
      if (!waiting && !ready) {
        waiting = true; pad.textContent = 'Wait for GREEN...'; pad.style.background = '#f59e0b';
        t = setTimeout(() => { waiting = false; ready = true; start = performance.now(); pad.textContent = 'TAP NOW!'; pad.style.background = '#10b981'; }, 1200 + Math.random() * 2000);
      } else if (waiting) {
        clearTimeout(t); waiting = false; pad.textContent = 'Too soon! Retry'; pad.style.background = '#ef4444';
      } else if (ready) {
        const ms = Math.round(performance.now() - start); ready = false;
        const sc = Math.max(20, 400 - ms);
        pad.textContent = `${ms} ms! Click to retry`; pad.style.background = 'var(--surface-2)';
        hud.textContent = `Reaction: ${ms}ms  |  Score: ${sc}`; finish(sc);
      }
    };
    stage.appendChild(pad);
    cleanup = () => clearTimeout(t);
  }

  else if (e === 'SCRAMBLE' || e === 'TYPING' || e === 'TRIVIA' || e === 'MATH' || e === 'SEQ') {
    const words = {
      general: ['PLANET', 'PURPLE', 'ARCADE', 'ROCKET', 'PUZZLE', 'GALAXY'],
      space: ['ORBIT', 'COMET', 'NEBULA', 'SATURN', 'METEOR', 'COSMOS'],
      animals: ['TIGER', 'PANDA', 'FALCON', 'TURTLE', 'RABBIT', 'OTTER'],
      tech: ['SCRIPT', 'CANVAS', 'ROUTER', 'BINARY', 'SERVER', 'WIDGET'],
    };
    const trivia = [
      ['Capital of France?', 'Paris', ['London', 'Paris', 'Rome', 'Berlin']],
      ['Red Planet?', 'Mars', ['Venus', 'Mars', 'Jupiter', 'Mercury']],
      ['Largest Ocean?', 'Pacific', ['Atlantic', 'Indian', 'Pacific', 'Arctic']],
      ['H2O is?', 'Water', ['Oxygen', 'Water', 'Salt', 'Helium']],
    ];
    let score = 0, answer = '';
    const prompt = document.createElement('div'); prompt.style.fontSize = '1.4rem'; prompt.style.fontWeight = '800';
    const inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = 'Type answer...';
    const btn = document.createElement('button'); btn.className = 'primary'; btn.textContent = 'Submit';
    const optsDiv = document.createElement('div'); optsDiv.className = 'touch-controls';
    function next() {
      optsDiv.innerHTML = ''; inp.value = '';
      if (e === 'SCRAMBLE' || e === 'TYPING') {
        const list = words[cfg.cat] || words.general;
        answer = list[Math.floor(Math.random() * list.length)];
        prompt.textContent = e === 'TYPING' ? answer : answer.split('').sort(() => Math.random() - 0.5).join(' ');
      } else if (e === 'MATH') {
        const a = Math.floor(Math.random() * 12) + 2, b = Math.floor(Math.random() * 12) + 2;
        if (cfg.mode === 'mul') { prompt.textContent = `${a} × ${b} = ?`; answer = String(a * b); }
        else if (cfg.mode === 'sub') { prompt.textContent = `${a + b} − ${b} = ?`; answer = String(a); }
        else { prompt.textContent = `${a} + ${b} = ?`; answer = String(a + b); }
      } else if (e === 'SEQ') {
        const step = Math.floor(Math.random() * 5) + 2, st = Math.floor(Math.random() * 6) + 1;
        prompt.textContent = `${st}, ${st + step}, ${st + step * 2}, ${st + step * 3}, ?`;
        answer = String(st + step * 4);
      } else if (e === 'TRIVIA') {
        const q = trivia[Math.floor(Math.random() * trivia.length)];
        prompt.textContent = q[0]; answer = q[1];
        q[2].forEach((opt) => {
          const ob = document.createElement('button'); ob.textContent = opt;
          ob.onclick = () => { if (opt === answer) { score += 25; finish(score); } hud.textContent = `Score: ${score}`; next(); };
          optsDiv.appendChild(ob);
        });
      }
      hud.textContent = `Score: ${score}`;
    }
    btn.onclick = () => {
      if (inp.value.trim().toUpperCase() === answer.toUpperCase()) { score += 20; finish(score); }
      next();
    };
    if (e === 'TRIVIA') stage.append(prompt, optsDiv);
    else stage.append(prompt, inp, btn);
    next();
  }

  else if (e === 'PIXEL' || e === 'BUILDER') {
    const n = cfg.size || 8;
    const palette = e === 'PIXEL' ? ['#7c3aed', '#ec4899', '#38bdf8', '#10b981', '#f59e0b', '#ffffff', '#0b0914'] : ['🌲', '🏠', '🛣️', '💧', '🌸', ''];
    let cur = palette[0];
    const pal = document.createElement('div'); pal.className = 'touch-controls';
    palette.forEach((p) => {
      const b = document.createElement('button');
      if (e === 'PIXEL') { b.style.background = p; b.style.width = '30px'; b.style.height = '30px'; }
      else b.textContent = p || 'Erase';
      b.onclick = () => { cur = p; }; pal.appendChild(b);
    });
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = `repeat(${n}, ${n > 12 ? 22 : 34}px)`;
    for (let i = 0; i < n * n; i++) {
      const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = `${n > 12 ? 22 : 34}px`;
      b.onclick = () => {
        if (e === 'PIXEL') b.style.background = cur;
        else b.textContent = cur;
      };
      grid.appendChild(b);
    }
    stage.append(pal, grid); hud.textContent = 'Click tiles to build!';
  }

  else if (e === 'DRAW') {
    const { c, ctx } = makeCanvas(400, 280);
    ctx.fillStyle = cfg.bg || '#0b0914'; ctx.fillRect(0, 0, c.width, c.height);
    let down = false;
    c.addEventListener('pointerdown', () => down = true);
    window.addEventListener('pointerup', () => down = false);
    c.addEventListener('pointermove', (ev) => {
      if (!down) return;
      const r = c.getBoundingClientRect();
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(((ev.clientX - r.left) / r.width) * c.width, ((ev.clientY - r.top) / r.height) * c.height, 4, 0, Math.PI * 2);
      ctx.fill();
    });
    const clr = document.createElement('button'); clr.textContent = 'Clear Canvas';
    clr.onclick = () => { ctx.fillStyle = cfg.bg || '#0b0914'; ctx.fillRect(0, 0, c.width, c.height); };
    stage.appendChild(clr); hud.textContent = 'Draw freely!';
  }

  else if (e === 'BEAT') {
    const steps = cfg.steps || 8, rows = 4;
    const grid = document.createElement('div'); grid.className = 'board-grid';
    grid.style.gridTemplateColumns = `repeat(${steps}, 34px)`;
    const state = Array.from({ length: rows }, () => Array(steps).fill(false));
    const btns = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < steps; c++) {
      const b = document.createElement('div'); b.className = 'board-cell'; b.style.height = '34px';
      b.onclick = () => { state[r][c] = !state[r][c]; b.style.background = state[r][c] ? '#a855f7' : 'var(--surface-2)'; };
      btns.push(b); grid.appendChild(b);
    }
    let step = 0, playing = false, t;
    const pb = document.createElement('button'); pb.className = 'primary'; pb.textContent = 'Play / Stop';
    pb.onclick = () => {
      playing = !playing;
      if (playing) {
        t = setInterval(() => {
          step = (step + 1) % steps;
          hud.textContent = `Step: ${step + 1}/${steps}`;
          btns.forEach((b, i) => b.style.outline = (i % steps) === step ? '2px solid #38bdf8' : 'none');
        }, 250);
      } else clearInterval(t);
    };
    stage.append(grid, pb); hud.textContent = 'Toggle pads and press Play';
    cleanup = () => clearInterval(t);
  }

  return () => cleanup();
}

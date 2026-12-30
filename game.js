// Haunted Hallway: all graphics and sounds are generated in code
const T = 48;
const LAST = 20;
let MAP;

// levels 1-4 are easy, difficulty climbs from level 5
function levelConfig(n) {
    const easy = n <= 4, h = n - 4;
    return {
        cols: Math.min(29, 13 + 2 * Math.floor((n + 1) / 3)),
        rows: Math.min(19, 9 + 2 * Math.floor(n / 4)),
        keys: easy ? (n < 3 ? 1 : 2) : Math.min(5, 3 + Math.floor(h / 6)),
        ghosts: n < 9 ? 1 : n < 16 ? 2 : 3,
        speed: easy ? 32 + n * 4 : Math.min(105, 62 + h * 2.7),
        drain: easy ? 1.3 : Math.min(3, 2.1 + h * 0.06),
        stun: easy ? 0.8 : Math.min(2, 1.2 + h * 0.05),
        wait: easy ? 7 : 4,
        loops: easy ? 0.5 : 0.22
    };
}

const KINDS = ['ghost', 'poison', 'demon', 'lurker'];
const INFO = {
    ghost: 'သရဲဖြူ: နောက်ကလိုက်တယ်',
    poison: 'အဆိပ်သရဲ: အဆိပ်ကွက် မနင်းနဲ့',
    demon: 'သရဲနီ: တုန်လာရင် ဘေးရှောင်',
    lurker: 'မျက်လုံးတစ်လုံးသရဲ: သော့နားမှာ စောင့်နေတယ်'
};
const EYES = {
    ghost: [0xff2020, -7, -9, 7, -9],
    poison: [0xccff00, -8, -2, 8, -6],
    demon: [0xffd000, -8, -5, 8, -5],
    lurker: [0xffe040, 0, -2, 0, -2]
};

// levels 1-4 introduce one kind each, later levels mix them and add a lurker
function ghostKinds(n, count) {
    if (n <= 4) return [KINDS[n - 1]];
    return [...Array.from({ length: count }, (_, i) => KINDS[(n + i) % 3]), 'lurker'];
}

const HEROES = [
    { name: 'ကောင်လေး', shirt: 0xd0452f, hair: 0x3a2416 },
    { name: 'ကောင်မလေး', shirt: 0xe15aa8, hair: 0x1c1010, tail: true },
    { name: 'အဘိုး', shirt: 0x3f8f5a, hair: 0xd8d8d8, glasses: true },
    { name: 'နင်ဂျာ', shirt: 0x3a4160, hair: 0x11131a, band: true }
];
let heroIndex = 0;
try {
    heroIndex = Number(localStorage.getItem('hallwayHero')) || 0;
} catch (e) { /* storage blocked: use the first character */ }
if (!HEROES[heroIndex]) heroIndex = 0;

// seeded maze: the same level always has the same layout
function buildMap(n, { cols, rows, keys, loops }) {
    let seed = n * 7919;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const m = Array.from({ length: rows }, () => Array(cols).fill('#'));
    const stack = [[1, 1]];
    m[1][1] = '.';
    while (stack.length) {
        const [x, y] = stack[stack.length - 1];
        const next = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dy]) =>
            x + dx > 0 && x + dx < cols - 1 && y + dy > 0 && y + dy < rows - 1 && m[y + dy][x + dx] === '#');
        if (!next.length) { stack.pop(); continue; }
        const [dx, dy] = next[Math.floor(rnd() * next.length)];
        m[y + dy / 2][x + dx / 2] = m[y + dy][x + dx] = '.';
        stack.push([x + dx, y + dy]);
    }
    const free = [];
    for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
            if (m[y][x] === '#' && (x + y) % 2 && rnd() < loops) m[y][x] = '.';
            if (m[y][x] === '.' && x + y > 5 && !(x === cols - 2 && y === rows - 2)) free.push([x, y]);
        }
    }
    const put = c => {
        const [x, y] = free.splice(Math.floor(rnd() * free.length), 1)[0];
        m[y][x] = c;
    };
    for (let i = 0; i < keys; i++) put('K');
    for (let i = 0; i < 4; i++) put('B');
    if (n >= 9) for (let i = 0; i < (n >= 16 ? 4 : 3); i++) put('H');
    m[1][1] = 'P';
    m[rows - 2][cols - 2] = 'E';
    return m;
}

// each level has its own tune, key, tempo and instrument
const Music = {
    timer: null,
    level: 0,
    play(n) {
        if (!Sfx.ctx || this.level === n) return;
        clearInterval(this.timer);
        this.level = n;
        const scale = [[0, 3, 7, 10, 12], [0, 1, 5, 7, 8], [0, 3, 6, 9, 12], [0, 2, 3, 7, 8], [0, 1, 4, 6, 10]][(n - 1) % 5];
        const wave = ['sine', 'triangle', 'square', 'sawtooth'][(n - 1) % 4];
        const vol = (n - 1) % 4 < 2 ? 0.08 : 0.025;
        const root = 110 * 2 ** ((n * 5 % 12) / 12);
        let seed = n * 31, i = 0;
        const tune = Array.from({ length: 16 }, () => {
            seed = (seed * 75 + 74) % 65537;
            return seed % 7 < 5 ? root * 2 * 2 ** (scale[seed % 5] / 12) : 0;
        });
        this.timer = setInterval(() => {
            if (document.hidden) return;
            const f = tune[i % 16];
            if (f) Sfx.tone(f, f, 0.9, wave, vol, Sfx.musicBus);
            if (i % 8 === 0) Sfx.tone(root / 2, root / 2, 2.5, 'triangle', 0.12, Sfx.musicBus);
            if (n > 4 && i % 4 === 0) Sfx.tone(90, 35, 0.2, 'sine', 0.25, Sfx.musicBus);
            if (n > 11 && i % 2) Sfx.tone(root * 6, root * 6, 0.04, 'square', 0.012, Sfx.musicBus);
            i++;
        }, Math.max(200, 460 - n * 13));
    }
};

function savedLevel(set) {
    try {
        if (set) localStorage.setItem('hallwayLevel', set);
        return Math.min(LAST, Math.max(1, Number(localStorage.getItem('hallwayLevel')) || 1));
    } catch (e) {
        return 1;
    }
}

const $ = id => document.getElementById(id);
const hud = document.createElement('div');
const overlay = document.createElement('div');
hud.id = 'hud';
overlay.id = 'overlay';
$('game-container').append(hud, overlay);

function showOverlay(title, text, label, action) {
    overlay.innerHTML = `<h1>${title}</h1><p>${text}</p><button>${label}</button>`;
    overlay.classList.add('show');
    overlay.querySelector('button').onclick = () => {
        overlay.classList.remove('show');
        action();
    };
    // added last, after any buttons the caller appends
    queueMicrotask(() => {
        const quit = document.createElement('button');
        quit.textContent = '🚪 ဂိမ်းမှ ထွက်မယ်';
        quit.onclick = exitGame;
        overlay.append(quit);
    });
}

/* ---------- Sound (Web Audio) ---------- */
const Sfx = {
    ctx: null,
    master: null,
    muted: false,
    init() {
        if (this.ctx) return this.ctx.resume();
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(this.ctx.destination);
        for (const k of ['music', 'fx']) {
            this[k + 'Bus'] = this.ctx.createGain();
            this[k + 'Bus'].gain.value = this.vol[k];
            this[k + 'Bus'].connect(this.master);
        }
    },
    vol: { music: 1, fx: 1 },
    setVolume(k, v) {
        this.vol[k] = v;
        if (this.ctx) this[k + 'Bus'].gain.value = v;
    },
    noise(dur, freq, vol) {
        if (!this.ctx) return;
        const len = Math.ceil(this.ctx.sampleRate * dur);
        const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = this.ctx.createBufferSource();
        const low = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        src.buffer = buffer;
        low.frequency.value = freq;
        gain.gain.value = vol;
        src.connect(low).connect(gain).connect(this.fxBus);
        src.start();
    },
    door() {
        this.tone(90, 230, 0.8, 'sawtooth', 0.12);
        this.tone(150, 70, 0.6, 'square', 0.07);
        setTimeout(() => this.noise(0.25, 250, 1), 750);
    },
    voice(kind, v) {
        if (kind === 'ghost') {
            this.tone(620, 320, 1.3, 'sine', v);
            this.tone(634, 312, 1.3, 'sine', v);
        } else if (kind === 'poison') {
            [0, 120, 250].forEach(d => setTimeout(() => this.tone(140, 430, 0.1, 'sine', v * 1.5), d));
        } else if (kind === 'demon') {
            this.tone(110, 48, 0.9, 'sawtooth', v);
            this.tone(115, 52, 0.9, 'square', v / 2);
        } else {
            this.noise(0.5, 3000, v * 2);
            setTimeout(() => this.noise(0.4, 2000, v * 2), 350);
        }
    },
    // dur = 0 means play forever
    tone(from, to, dur, type = 'sine', vol = 0.2, bus) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(from, t);
        gain.gain.setValueAtTime(vol, t);
        osc.connect(gain).connect(bus || this.fxBus);
        osc.start();
        if (dur) {
            osc.frequency.exponentialRampToValueAtTime(to, t + dur);
            gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.stop(t + dur);
        }
    },
    heartbeat() {
        this.tone(75, 40, 0.15, 'sine', 0.6);
        setTimeout(() => this.tone(65, 35, 0.18, 'sine', 0.4), 160);
    },
    scream() {
        this.tone(1400, 120, 1.2, 'sawtooth', 0.35);
        this.tone(1100, 90, 1.2, 'square', 0.2);
    },
    win() {
        [523, 659, 784, 1046].forEach((f, i) =>
            setTimeout(() => this.tone(f, f, 0.5, 'triangle'), i * 150));
    }
};

$('mute-btn').onclick = () => {
    Sfx.muted = !Sfx.muted;
    if (Sfx.master) Sfx.master.gain.value = Sfx.muted ? 0 : 1;
    $('mute-btn').textContent = Sfx.muted ? '🔇' : '🔊';
};

/* ---------- Joystick ---------- */
const stick = { x: 0, y: 0, id: null };
const joy = $('joystick');
const knob = $('joystick-knob');

function moveStick(e) {
    if (e.pointerId !== stick.id) return;
    const r = joy.getBoundingClientRect();
    const max = r.width / 2;
    let dx = e.clientX - (stick.from ? stick.from.x : r.left + max);
    let dy = e.clientY - (stick.from ? stick.from.y : r.top + max);
    const k = Math.min(1, max / (Math.hypot(dx, dy) || 1));
    dx *= k;
    dy *= k;
    stick.x = dx / max;
    stick.y = dy / max;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
}

function resetStick(e) {
    if (e.pointerId !== stick.id) return;
    stick.id = null;
    stick.x = stick.y = 0;
    knob.style.transform = '';
}

joy.addEventListener('pointerdown', e => {
    stick.id = e.pointerId;
    stick.from = null;
    joy.setPointerCapture(e.pointerId);
    moveStick(e);
});
joy.addEventListener('pointermove', moveStick);
joy.addEventListener('pointerup', resetStick);
joy.addEventListener('pointercancel', resetStick);

const screenArea = $('game');
screenArea.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || stick.id !== null) return;
    stick.id = e.pointerId;
    stick.from = { x: e.clientX, y: e.clientY };
    screenArea.setPointerCapture(e.pointerId);
});
['pointermove', 'pointerup', 'pointercancel'].forEach(type =>
    screenArea.addEventListener(type, type === 'pointermove' ? moveStick : resetStick));

/* ---------- Keyboard: reads the physical key, so any input language works ---------- */
const held = new Set();

function keyName(e) {
    if (e.code) return e.code;
    // some input tools leave "code" empty
    if (/^[wasdf]$/i.test(e.key)) return 'Key' + e.key.toUpperCase();
    return e.key === ' ' ? 'Space' : e.key;
}

window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const name = keyName(e);
    if (!e.repeat && (name === 'KeyP' || name === 'Escape')) scene()?.togglePause();
    if (!e.repeat && name === 'KeyE') scene()?.toggleHide();
    if (/^(Key[WASD]|Arrow)/.test(name)) {
        held.add(name);
        e.preventDefault();
    }
    if ((name === 'KeyF' || name === 'Space') && !overlay.classList.contains('show')) {
        e.preventDefault();
        if (!e.repeat) game.scene.getScene('hallway')?.toggleTorch();
    }
});
window.addEventListener('keyup', e => held.delete(keyName(e)));
window.addEventListener('blur', () => held.clear());

const scene = () => game.scene.getScene('hallway');

function addButton(id, label, action) {
    const b = document.createElement('button');
    b.id = id;
    b.textContent = label;
    b.onpointerdown = action;
    $('game-container').append(b);
    return b;
}
addButton('pause-btn', '⏸', () => scene()?.togglePause());
const hideBtn = addButton('hide-btn', '🚪', () => scene()?.toggleHide());
document.addEventListener('visibilitychange', () => { if (document.hidden) scene()?.pauseGame(); });

// click sound for every button
document.addEventListener('click', e => {
    if (!e.target.closest('button')) return;
    Sfx.init();
    Sfx.tone(520, 900, 0.08, 'triangle', 0.25);
}, true);

function addScreen(id, html, action) {
    const box = document.createElement('div');
    box.id = id;
    box.innerHTML = html;
    box.querySelector('button').onclick = () => action(box);
    $('game-container').append(box);
    return box;
}

// opening animation (drawn with SVG, animated by CSS)
function showSplash() {
    const bat = d => `<path class="bat" style="animation-delay:${d}s" d="M0 ${50 + d * 30}q8-10 16 0q4-5 6 0q2-5 6 0q8-10 16 0q-10-3-16 6q-6-5-12 0q-6-9-16-6z"/>`;
    const win = (x, y, d) => `<rect class="win" style="animation-delay:${d}s" x="${x}" y="${y}" width="16" height="22" rx="8"/>`;
    addScreen('splash', `<svg viewBox="0 0 300 260">
        <circle cx="232" cy="52" r="32" fill="#f3ecc8"/>
        <path fill="#160e20" d="M0 238Q80 205 150 218T300 232V260H0Z"/>
        <path fill="#07040a" d="M70 226V122L60 126L100 82L125 106V66L150 30L175 66V106L200 82L240 126L230 122V226Z"/>
        ${win(88, 136, 0)}${win(196, 136, 1.3)}${win(142, 74, 0.6)}${win(108, 172, 2)}${win(176, 172, 0.3)}
        <path class="door" fill="#c4261e" d="M136 226v-36q14-20 28 0v36z"/>
        ${bat(0)}${bat(1.6)}
        <g class="spook"><path fill="#eef4ff" d="M0 190q0-30 20-30t20 30v26l-7-7-6 7-7-7-7 7-6-7-7 7z"/><circle cx="13" cy="184" r="4"/><circle cx="27" cy="184" r="4"/></g>
    </svg><h1>HAUNTED HALLWAY</h1><button>ဂိမ်းထဲ ဝင်မယ်</button>`, box => {
        Sfx.door();
        box.remove();
    });
}

// browsers may refuse to close a tab, so also show a goodbye screen
function exitGame() {
    clearInterval(Music.timer);
    Music.level = 0;
    if (scene()) scene().mode = 'exit';
    const box = addScreen('story', '<h1>ကျေးဇူးတင်ပါတယ် 👋</h1><p>ရောက်ထားတဲ့ အခန်းကို မှတ်ထားပေးပါတယ်။<br>ဒီ tab ကို ပိတ်လို့ရပါပြီ။</p><button>ပြန်ဝင်မယ်</button>',
        () => location.reload());
    box.style.zIndex = 7;
    setTimeout(() => window.close(), 400);
}

function showStory() {
    const box = document.createElement('div');
    box.id = 'story';
    box.innerHTML = '<h1>ပိတ်မိနေသော ည</h1><p>မိုးသည်းတဲ့ညမှာ သင်ဟာ စွန့်ပစ်ထားတဲ့ အိမ်ကြီးထဲ ခိုဝင်မိတယ်။<br>' +
        'နောက်ကနေ တံခါးက “ဒုန်း” ခနဲ ပိတ်သွားတယ်...<br>လွတ်လမ်းက အခန်း ၂၀ ရဲ့ ဟိုဘက်မှာ။ သော့တွေရှာ၊ သရဲတွေကို ရှောင်ပြီး ထွက်ပြေးပါ။</p><button>ဆက်ရန်</button>';
    box.querySelector('button').onclick = () => box.remove();
    $('game-container').append(box);
}

/* ---------- Game scene ---------- */
class Hallway extends Phaser.Scene {
    constructor() {
        super('hallway');
    }

    create(data) {
        this.makeTextures();
        this.level = data.level || savedLevel();
        this.cfg = levelConfig(this.level);
        MAP = buildMap(this.level, this.cfg);
        this.mode = data.play ? 'play' : 'ready';
        this.found = 0;
        this.battery = 100;
        this.torch = true;
        this.mouse = false;
        this.aim = 0;
        this.beat = 0;
        this.trail = 0;
        this.msg = '';
        this.msgTime = 0;

        const tint = [0xffffff, 0x8fb0ff, 0x9fe8b0, 0xffa08a, 0xcf9bff][Math.floor((this.level - 1) / 4)];
        const walls = this.physics.add.staticGroup();
        this.items = this.physics.add.staticGroup();
        this.wardrobes = [];
        this.hidden = false;
        this.cooldown = 0;
        this.elapsed = 0;
        this.step = 0;
        MAP.forEach((row, r) => row.forEach((c, col) => {
            const x = col * T + T / 2, y = r * T + T / 2;
            if (c === '#') {
                walls.create(x, y, 'wall').setTint(tint);
                return;
            }
            this.add.image(x, y, 'floor').setTint(tint);
            if (c === 'P') this.spawn = { x, y };
            if (c === 'K') this.items.create(x, y, 'key').setData('type', 'K');
            if (c === 'B') this.items.create(x, y, 'battery').setData('type', 'B');
            if (c === 'E') this.door = this.physics.add.staticImage(x, y, 'door');
            if (c === 'H') this.wardrobes.push(this.add.image(x, y, 'wardrobe').setDepth(1));
        }));
        this.tweens.add({ targets: this.items.getChildren(), scale: 1.3, duration: 600, yoyo: true, repeat: -1 });

        this.player = this.physics.add.sprite(this.spawn.x, this.spawn.y, `hero${heroIndex}_0`).setCircle(12, 8, 8);
        this.physics.add.collider(this.player, walls);
        this.physics.add.overlap(this.player, this.items, (p, item) => this.collect(item));
        this.physics.add.overlap(this.player, this.door, () => this.tryExit());

        const kinds = ghostKinds(this.level, this.cfg.ghosts);
        this.puddles = [];
        this.slow = 0;
        this.ghosts = kinds.map((kind, i) => {
            const g = this.add.sprite(0, 0, kind + '0').setDepth(5).play(kind === 'ghost' ? 'float' : kind);
            Object.assign(g, { kind, lit: 0, timer: 4.5, dir: 0, voice: 2 + Math.random() * 2, wait: kind === 'lurker' ? 2 : this.cfg.wait + i * 4 });
            this.placeGhost(g);
            return g;
        });
        this.msg = kinds.map(k => INFO[k]).join('\n');
        if (this.wardrobes.length) this.msg += '\nဗီရိုနားမှာ 🚪 / E နဲ့ ပုန်းလို့ရတယ်';
        this.msgTime = 6;

        const { width, height } = this.scale;
        if (this.textures.exists('dark')) this.textures.remove('dark');
        this.dark = this.textures.createCanvas('dark', width, height);
        this.darkImage = this.add.image(0, 0, 'dark').setOrigin(0).setScrollFactor(0).setDepth(10);
        this.eyes = this.add.graphics().setDepth(11);

        this.input.on('pointermove', p => { if (!p.wasTouch) this.mouse = true; });
        $('flashlight-btn').onpointerdown = () => this.toggleTorch();
        Music.play(this.level);

        if (this.mode === 'ready') {
            showStory();
            showSplash();
            showOverlay(
                `အခန်း ${this.level} / ${LAST}`,
                'သော့အားလုံးရှာပြီး တံခါးနီကနေ ထွက်ပါ။ သရဲကို ဓာတ်မီးနဲ့ ထိုးပြီး မောင်းထုတ်ပါ။<br>' +
                'ဖုန်း: မျက်နှာပြင်ကို ဖိဆွဲပြီး ရွှေ့ပါ၊ 🔦 နဲ့ မီးဖွင့်ပိတ်ပါ။<br>' +
                'ကွန်ပျူတာ: WASD / မြှားခလုတ်၊ mouse နဲ့ မီးချိန်၊ F / Space',
                'စကစားမယ်',
                () => { Sfx.init(); Music.play(this.level); this.mode = 'play'; }
            );
            this.addHeroPicker();
            if (this.level > 1) {
                const again = document.createElement('button');
                again.textContent = 'အခန်း ၁ က ပြန်စမယ်';
                again.onclick = () => {
                    overlay.classList.remove('show');
                    savedLevel(1);
                    Sfx.init();
                    this.scene.restart({ play: true, level: 1 });
                };
                overlay.append(again);
            }
        }
    }

    makeTextures() {
        if (this.textures.exists('wall')) return;
        const g = this.make.graphics({ add: false });
        const save = (key, w, h) => { g.generateTexture(key, w, h); g.clear(); };

        g.fillStyle(0x4a2c2c).fillRect(0, 0, T, T);
        g.lineStyle(2, 0x1c1010).strokeRect(0, 0, T, T)
            .lineBetween(0, 24, T, 24).lineBetween(24, 0, 24, 24)
            .lineBetween(12, 24, 12, T);
        save('wall', T, T);

        g.fillStyle(0x54473a).fillRect(0, 0, T, T);
        g.lineStyle(1, 0x31281f).strokeRect(0, 0, T, T)
            .lineBetween(0, 16, T, 16).lineBetween(0, 32, T, 32);
        save('floor', T, T);

        HEROES.forEach((h, n) => {
            for (let f = 0; f < 4; f++) {
                const step = [0, 7, 0, -7][f];
                g.fillStyle(0x000000, 0.35).fillEllipse(19, 22, 28, 32);
                g.fillStyle(0x1b2233).fillEllipse(20 + step, 13, 14, 8).fillEllipse(20 - step, 27, 14, 8);
                g.fillStyle(h.shirt).fillEllipse(19, 20, 17, 29);
                if (h.tail) g.fillStyle(h.hair).fillEllipse(10, 20 + step / 3, 18, 9);
                g.fillStyle(0xf1c9a5).fillCircle(23 - step / 2, 7, 4).fillCircle(28, 31, 4);
                g.fillStyle(0xb8c2cc).fillRect(29, 29, 10, 5);
                g.fillStyle(0xf1c9a5).fillCircle(23, 20, 9);
                g.fillStyle(h.hair).fillCircle(19, 20, 9);
                if (h.tail) g.fillStyle(0xffe04d).fillCircle(13, 20, 3);
                if (h.glasses) {
                    g.fillStyle(0xf1c9a5).fillCircle(20, 20, 5);
                    g.fillStyle(0x222222).fillRect(29, 15, 3, 4).fillRect(29, 21, 3, 4);
                }
                if (h.band) g.fillStyle(0xe63232).fillRect(21, 12, 4, 16).fillTriangle(5, 13 + step / 3, 22, 18, 8, 23);
                save(`hero${n}_${f}`, 40, 40);
            }
        });

        for (let f = 0; f < 4; f++) {
            g.fillStyle(0x9fc4ff, 0.12).fillCircle(32, 31, 31);
            g.fillStyle(0xbcd6ff, 0.25).fillCircle(32, 28, 23);
            g.fillStyle(0xeef4ff, 0.95).fillCircle(32, 26, 18).fillRect(14, 26, 36, 18);
            for (let i = 0; i < 4; i++) {
                const d = Math.sin((f + i) * Math.PI / 2) * 5;
                g.fillTriangle(14 + i * 9, 44, 23 + i * 9, 44, 18 + i * 9 + d, 58 + d / 2);
            }
            g.fillEllipse(12, 34 + (f % 2) * 4, 13, 7).fillEllipse(52, 38 - (f % 2) * 4, 13, 7);
            g.fillStyle(0x0a0010).fillEllipse(25, 23, 9, 12).fillEllipse(39, 23, 9, 12)
                .fillEllipse(32, 38, 9, 10 + (f % 2) * 5);
            save('ghost' + f, 64, 64);
        }
        for (let f = 0; f < 4; f++) {
            // poison: dripping green blob
            g.fillStyle(0x39ff5a, 0.18).fillCircle(32, 32, 31);
            g.fillStyle(0x3fae3a).fillCircle(32, 30, 20).fillEllipse(32, 42, 46, 18);
            for (let i = 0; i < 4; i++) g.fillCircle(15 + i * 11, 50 + ((f + i) % 4) * 3, 4);
            g.fillStyle(0xb6ff6a, 0.8).fillCircle(48, 16 - f * 2, 3).fillCircle(16, 20 - f, 2);
            g.fillStyle(0x0a1a00).fillCircle(24, 30, 6).fillCircle(40, 26, 4).fillEllipse(33, 42, 18, 6 + (f % 2) * 4);
            save('poison' + f, 64, 64);

            // demon: horns, fangs and flapping wings
            const w = (f % 2) * 10;
            g.fillStyle(0x6a1010).fillTriangle(20, 28, 0, 10 + w, 8, 42).fillTriangle(44, 28, 64, 10 + w, 56, 42);
            g.fillStyle(0xc4161c).fillCircle(32, 30, 17).fillTriangle(17, 36, 47, 36, 32, 62);
            g.fillStyle(0xf0d9b0).fillTriangle(18, 20, 14, 2, 28, 14).fillTriangle(46, 20, 50, 2, 36, 14);
            g.fillStyle(0x1a0000).fillEllipse(24, 27, 10, 7).fillEllipse(40, 27, 10, 7).fillEllipse(32, 39, 18, 8);
            g.fillStyle(0xffffff).fillTriangle(25, 36, 29, 36, 27, 42).fillTriangle(35, 36, 39, 36, 37, 42);
            save('demon' + f, 64, 64);

            // lurker: spiky shadow with one blinking eye
            g.fillStyle(0x4a2266);
            for (let i = 0; i < 10; i++) {
                const a = i * Math.PI / 5 + f * 0.16, r = 27 + ((i + f) % 2) * 5;
                const at = (angle, d) => [32 + Math.cos(angle) * d, 32 + Math.sin(angle) * d];
                g.fillTriangle(...at(a - 0.35, 16), ...at(a + 0.35, 16), ...at(a, r));
            }
            g.fillStyle(0x2a1040).fillCircle(32, 32, 19);
            g.fillStyle(0xf5f0c0).fillEllipse(32, 30, 24, f === 3 ? 5 : 17);
            save('lurker' + f, 64, 64);
        }
        g.fillStyle(0x3fd83f, 0.8).fillEllipse(20, 14, 34, 20).fillCircle(8, 8, 5).fillCircle(32, 20, 6);
        save('puddle', 40, 28);

        g.fillStyle(0x6b4423).fillRect(6, 2, 36, 44);
        g.lineStyle(2, 0x2a1808).strokeRect(6, 2, 36, 44).lineBetween(24, 2, 24, 46);
        g.fillStyle(0xffd34d).fillCircle(20, 24, 2).fillCircle(28, 24, 2);
        save('wardrobe', T, T);

        const frames = name => [0, 1, 2, 3].map(f => ({ key: name + f }));
        HEROES.forEach((h, n) =>
            this.anims.create({ key: 'walk' + n, frames: frames(`hero${n}_`), frameRate: 9, repeat: -1 }));
        ['poison', 'demon', 'lurker'].forEach(k =>
            this.anims.create({ key: k, frames: frames(k), frameRate: 6, repeat: -1 }));
        this.anims.create({ key: 'float', frames: frames('ghost'), frameRate: 7, repeat: -1 });

        g.fillStyle(0xffd34d).fillCircle(8, 12, 7).fillRect(12, 10, 14, 4)
            .fillRect(17, 14, 3, 4).fillRect(22, 14, 3, 6);
        g.fillStyle(0x54473a).fillCircle(8, 12, 3);
        save('key', 28, 24);

        g.fillStyle(0x52d66b).fillRect(6, 5, 12, 18).fillRect(9, 2, 6, 3);
        save('battery', 24, 24);

        g.fillStyle(0x8c1c1c).fillRect(0, 0, T, T);
        g.lineStyle(3, 0x2a0505).strokeRect(5, 4, 38, 44);
        g.fillStyle(0xffd34d).fillCircle(35, 26, 4);
        save('door', T, T);

        g.destroy();
    }

    // row of character buttons inside the overlay
    addHeroPicker() {
        const row = document.createElement('div');
        row.className = 'heroes';
        HEROES.forEach((h, n) => {
            const b = document.createElement('button');
            b.className = n === heroIndex ? 'picked' : '';
            b.innerHTML = `<img src="${this.textures.getBase64(`hero${n}_0`)}" alt="">${h.name}`;
            b.onclick = () => {
                heroIndex = n;
                try { localStorage.setItem('hallwayHero', n); } catch (e) { /* not saved */ }
                this.player.anims.stop();
                this.player.setTexture(`hero${n}_0`);
                [...row.children].forEach(x => x.classList.toggle('picked', x === b));
            };
            row.append(b);
        });
        overlay.querySelector('p').after(row);
    }

    toggleHide() {
        if (this.mode !== 'play') return;
        if (this.hidden) {
            this.hidden = false;
            this.cooldown = 8;
            this.torch = this.hadTorch && this.battery > 0;
        } else {
            if (!this.near || this.cooldown > 0) return;
            this.hidden = true;
            this.breath = 6;
            this.hadTorch = this.torch;
            this.torch = false;
            this.player.body.reset(this.near.x, this.near.y);
        }
        this.player.setVisible(!this.hidden);
        Sfx.door();
    }

    togglePause() {
        if (this.mode === 'pause') overlay.querySelector(':scope > button').click();
        else this.pauseGame();
    }

    pauseGame() {
        if (this.mode !== 'play') return;
        this.mode = 'pause';
        showOverlay('ခဏရပ်ထားတယ်', '', 'ဆက်ကစားမယ်', () => { Sfx.init(); this.mode = 'play'; });
        for (const [k, label] of [['music', 'သံစဉ်'], ['fx', 'အသံ effect']]) {
            const row = document.createElement('label');
            row.innerHTML = `${label} <input type="range" min="0" max="1" step="0.1" value="${Sfx.vol[k]}">`;
            row.querySelector('input').oninput = e => Sfx.setVolume(k, Number(e.target.value));
            overlay.querySelector('p').append(row);
        }
        this.addHeroPicker();
        const again = document.createElement('button');
        again.textContent = 'ဒီအခန်း ပြန်စမယ်';
        again.onclick = () => {
            overlay.classList.remove('show');
            this.scene.restart({ play: true, level: this.level });
        };
        overlay.append(again);
    }

    record() {
        const t = Math.round(this.elapsed);
        let best = t;
        try {
            const key = 'hallwayBest' + this.level;
            best = Math.min(t, Number(localStorage.getItem(key)) || t);
            localStorage.setItem(key, best);
        } catch (e) { /* storage blocked: show this run only */ }
        return `ကြာချိန် ${t} စက္ကန့်၊ အမြန်ဆုံး ${best} စက္ကန့်`;
    }

    say(text) {
        this.msg = text;
        this.msgTime = 2.5;
    }

    toggleTorch() {
        if (this.mode !== 'play' || this.hidden || this.battery <= 0) return;
        this.torch = !this.torch;
        Sfx.tone(900, 300, 0.06, 'square', 0.1);
    }

    collect(item) {
        if (this.mode !== 'play') return;
        if (item.getData('type') === 'K') {
            this.found++;
            const done = this.found >= this.cfg.keys;
            if (done) this.door.setTint(0x66ff99);
            if (done) Sfx.door();
            this.say(done ? 'သော့စုံပြီ! တံခါးဆီ ပြေး!' : 'သော့ ရပြီ!');
        } else {
            this.battery = Math.min(100, this.battery + 45);
            this.say('ဘက်ထရီ ရပြီ');
        }
        item.destroy();
        Sfx.tone(500, 1200, 0.25, 'triangle');
    }

    tryExit() {
        if (this.mode !== 'play') return;
        if (this.found < this.cfg.keys) this.say('သော့ လိုပါသေးတယ်');
        else this.finish(true);
    }

    finish(won, killer = 'ghost') {
        this.mode = 'end';
        this.player.setVelocity(0);
        if (won) {
            Sfx.win();
            Sfx.door();
        } else {
            // jump scare
            Sfx.scream();
            this.cameras.main.shake(700, 0.03);
            const face = this.add.image(this.scale.width / 2, this.scale.height / 2, killer + '0')
                .setScrollFactor(0).setDepth(20).setScale(2);
            this.tweens.add({ targets: face, scale: 9, duration: 500 });
        }
        const last = this.level === LAST;
        const next = !won ? this.level : last ? 1 : this.level + 1;
        if (won) savedLevel(next);
        this.time.delayedCall(900, () => {
            showOverlay(
            !won ? 'Game Over' : last ? 'လွတ်ပြီ!' : `အခန်း ${this.level} ပြီးပြီ`,
            !won ? 'သရဲ မိသွားပြီ...' : last ? 'တံခါးပွင့်ပြီး မနက်ခင်းအလင်းကို မြင်လိုက်ရပြီ။ အခန်း ၂၀ လုံး အောင်ပါပြီ။<br>' + this.record() : this.record(),
            !won ? 'ထပ်ကစားမယ်' : last ? 'အစက ကစားမယ်' : 'ဆက်သွားမယ်',
            () => { Sfx.init(); this.scene.restart({ play: true, level: next }); }
            );
            this.addHeroPicker();
        });
    }

    isWall(x, y) {
        const row = MAP[Math.floor(y / T)];
        const c = row && row[Math.floor(x / T)];
        return !c || c === '#';
    }

    canSee(x, y) {
        const p = this.player;
        const n = Math.ceil(Math.hypot(x - p.x, y - p.y) / 12);
        for (let i = 1; i < n; i++) {
            if (this.isWall(p.x + (x - p.x) * i / n, p.y + (y - p.y) * i / n)) return false;
        }
        return true;
    }

    // respawn a ghost among the floor tiles farthest from the player
    placeGhost(g) {
        const spots = [];
        MAP.forEach((row, r) => row.forEach((c, col) => {
            const x = col * T + T / 2, y = r * T + T / 2;
            if (c !== '#') spots.push({ x, y, d: Math.hypot(x - this.player.x, y - this.player.y) });
        }));
        spots.sort((a, b) => b.d - a.d);
        const s = spots[Math.floor(Math.random() * spots.length / 5)];
        g.setPosition(s.x, s.y);
        if (g.kind !== 'lurker') return;
        const p = this.player;
        const key = Phaser.Utils.Array.GetRandom(this.items.getChildren().filter(k =>
            k.getData('type') === 'K' && Math.hypot(k.x - p.x, k.y - p.y) > 200));
        if (key) g.setPosition(key.x, key.y);
        g.home = { x: g.x, y: g.y };
        g.awake = false;
    }

    dropPoison(x, y) {
        if (this.isWall(x, y)) return;
        const img = this.add.image(x, y, 'puddle').setDepth(11).setAlpha(0.4);
        this.puddles.push({ img, life: 6 });
    }

    moveGhost(g, dt, time) {
        const p = this.player;
        const dist = Math.hypot(g.x - p.x, g.y - p.y);
        g.setScale(1 + Math.sin(time / 250) * 0.06).setRotation(Math.sin(time / 400) * 0.12);
        g.wait -= dt;
        if (g.wait > 0) {
            g.alpha = 0.45;
            return;
        }
        if (this.hidden) {
            // ghosts lose track of the player and drift away
            if (dist < 220) {
                const a = Math.atan2(g.y - p.y, g.x - p.x);
                g.x += Math.cos(a) * 35 * dt;
                g.y += Math.sin(a) * 35 * dt;
            }
            return;
        }
        g.voice -= dt;
        if (g.voice <= 0) {
            g.voice = 2.5 + Math.random() * 3;
            if (dist < 420) Sfx.voice(g.kind, 0.14 * (1 - dist / 450));
        }
        const angle = Math.atan2(g.y - p.y, g.x - p.x);
        const lit = this.torch && dist < 250 &&
            Math.abs(Phaser.Math.Angle.Wrap(angle - this.aim)) < 0.55 && this.canSee(g.x, g.y);
        g.lit = lit ? g.lit + dt : Math.max(0, g.lit - dt);
        if (g.lit > this.cfg.stun) {
            g.lit = 0;
            g.wait = 3;
            Sfx.tone(800, 80, 0.8, 'sawtooth', 0.2);
            this.placeGhost(g);
            return;
        }
        let speed = this.cfg.speed + this.found * 3;
        let dir = angle;
        if (g.kind === 'poison') {
            speed *= 0.8;
            g.timer -= dt;
            if (g.timer <= 0) {
                g.timer = 1.6;
                this.dropPoison(g.x, g.y);
            }
        } else if (g.kind === 'demon') {
            // chase, then shake as a warning, then dash in a straight line
            g.timer -= dt;
            if (g.timer <= 0) g.timer = 4.5;
            if (g.timer < 0.7) {
                speed = Math.min(230, speed * 2.6);
                dir = g.dir;
            } else {
                g.dir = angle;
                if (g.timer < 1.5) {
                    if (g.timer + dt >= 1.5 && dist < 400) Sfx.tone(180, 600, 0.6, 'sawtooth', 0.15);
                    speed = 0;
                    g.x += Math.random() * 4 - 2;
                }
            }
        } else if (g.kind === 'lurker') {
            g.awake = dist < 170 || (g.awake && dist < 300);
            if (g.awake) {
                speed *= 1.25;
            } else {
                dir = Math.atan2(g.y - g.home.y, g.x - g.home.x);
                if (Math.hypot(g.x - g.home.x, g.y - g.home.y) < 4) speed = 0;
            }
        }
        if (lit) {
            speed = -30;
            dir = angle;
        }
        g.x -= Math.cos(dir) * speed * dt;
        g.y -= Math.sin(dir) * speed * dt;
        g.alpha = lit ? 0.4 + Math.random() * 0.6 : 0.95;
        if (dist < 28) this.finish(false, g.kind);
    }

    drawDarkness() {
        const c = this.dark.context;
        const cam = this.cameras.main;
        const p = this.player;
        const px = p.x - cam.scrollX;
        const py = p.y - cam.scrollY;
        const { width, height } = this.scale;

        // screen was rotated or resized
        if (this.dark.width !== width || this.dark.height !== height) {
            this.dark.setSize(width, height);
            this.darkImage.setSizeToFrame();
        }

        c.globalCompositeOperation = 'source-over';
        c.clearRect(0, 0, width, height);
        c.fillStyle = this.level <= 4 ? 'rgba(0,0,0,0.82)' : 'rgba(0,0,0,0.97)';
        c.fillRect(0, 0, width, height);
        c.globalCompositeOperation = 'destination-out';

        const glow = radius => {
            const g = c.createRadialGradient(px, py, 0, px, py, radius);
            g.addColorStop(0, 'rgba(0,0,0,1)');
            g.addColorStop(0.65, 'rgba(0,0,0,0.85)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            c.fillStyle = g;
            c.beginPath();
            c.moveTo(px, py);
        };

        glow(75);
        c.arc(px, py, 75, 0, Math.PI * 2);
        c.fill();

        const flicker = this.battery < 20 && Math.random() < 0.12;
        if (this.torch && !flicker) {
            glow(280);
            // cast rays so walls block the light
            for (let i = 0; i <= 48; i++) {
                const a = this.aim - 0.55 + 1.1 * i / 48;
                let d = 0;
                while (d < 270 && !this.isWall(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d)) d += 6;
                d += 14;
                c.lineTo(px + Math.cos(a) * d, py + Math.sin(a) * d);
            }
            c.fill();
        }
        this.dark.refresh();
    }

    update(time, delta) {
        const dt = Math.min(delta, 50) / 1000;
        const playing = this.mode === 'play';

        const on = (a, b) => (held.has(a) || held.has(b) ? 1 : 0);
        let x = stick.x + on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
        let y = stick.y + on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');
        const len = Math.hypot(x, y);
        if (len > 1) {
            x /= len;
            y /= len;
        }
        const p = this.player, cam = this.cameras.main;
        const v = !playing || this.hidden ? 0 : this.slow > 0 ? 85 : 160;
        p.setVelocity(x * v, y * v);
        p.setTint(this.slow > 0 ? 0x66ff66 : 0xffffff);
        if (playing && len > 0.15) {
            this.aim = Math.atan2(y, x);
            p.play('walk' + heroIndex, true);
        } else {
            p.stop();
        }
        cam.centerOn(p.x, p.y);
        const m = this.input.activePointer;
        if (playing && this.mouse && !m.wasTouch) {
            this.aim = Math.atan2(m.y - (p.y - cam.scrollY), m.x - (p.x - cam.scrollX));
        }
        p.setRotation(this.aim);

        if (playing) {
            if (this.torch) this.battery = Math.max(0, this.battery - this.cfg.drain * dt);
            if (this.battery === 0) this.torch = false;
            this.msgTime -= dt;
            this.slow -= dt;
            this.elapsed += dt;
            this.cooldown -= dt;
            this.step -= dt;
            if (len > 0.15 && !this.hidden && this.step <= 0) {
                this.step = 0.3;
                Sfx.noise(0.09, 600, 0.35);
            }
            if (this.hidden) {
                this.breath -= dt;
                if (this.breath <= 0) this.toggleHide();
            }
            this.puddles = this.puddles.filter(q => {
                q.life -= dt;
                const hit = Math.hypot(q.img.x - p.x, q.img.y - p.y) < 22;
                if (hit) {
                    this.slow = 2.5;
                    this.say('အဆိပ်မိပြီ! ခဏ နှေးသွားမယ်');
                    Sfx.tone(300, 80, 0.4, 'sawtooth', 0.2);
                }
                if (hit || q.life <= 0) q.img.destroy();
                return !hit && q.life > 0;
            });
            this.ghosts.forEach(g => { if (this.mode === 'play') this.moveGhost(g, dt, time); });

            const near = Math.min(...this.ghosts.map(g => Math.hypot(g.x - p.x, g.y - p.y)));
            this.beat -= dt;
            if (this.beat <= 0 && near < 330) {
                Sfx.heartbeat();
                this.beat = Math.max(0.4, near / 300);
            }
            // fading ghost trail
            this.trail -= dt;
            if (this.trail <= 0) {
                this.trail = 0.15;
                this.ghosts.forEach(g => {
                    const t = this.add.image(g.x, g.y, g.texture.key).setAlpha(0.2).setDepth(4);
                    this.tweens.add({ targets: t, alpha: 0, scale: 0.6, duration: 500, onComplete: () => t.destroy() });
                });
            }
        }
        this.near = this.wardrobes.find(w => Math.hypot(w.x - p.x, w.y - p.y) < 40);
        hideBtn.style.display = playing && (this.hidden || (this.near && this.cooldown <= 0)) ? 'block' : 'none';
        this.drawDarkness();

        this.eyes.clear();
        this.ghosts.forEach(g => {
            const [color, x1, y1, x2, y2] = EYES[g.kind];
            const r = g.kind === 'lurker' ? 5 : g.kind === 'demon' && g.timer < 1.5 ? 4 : 2;
            this.eyes.fillStyle(color, 0.9).fillCircle(g.x + x1, g.y + y1, r).fillCircle(g.x + x2, g.y + y2, r);
        });

        hud.textContent = `အခန်း ${this.level}/${LAST}\n🗝 ${this.found}/${this.cfg.keys}   🔋 ${Math.ceil(this.battery)}%` +
            (this.msgTime > 0 ? `\n${this.msg}` : '') +
            (this.hidden ? `\n🤫 ပုန်းနေတယ် ${Math.ceil(this.breath)}` : '');
    }
}

/* ---------- Start ---------- */
function viewSize() {
    const box = $('game');
    const ratio = box.clientWidth / box.clientHeight || 1;
    const BASE = 440;
    return {
        width: Math.round(ratio < 1 ? BASE : BASE * ratio),
        height: Math.round(ratio < 1 ? BASE / ratio : BASE)
    };
}

const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#000000',
    ...viewSize(),
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade' },
    scene: Hallway
});

window.addEventListener('resize', () => {
    if (!game.scale.canvas) return; // Phaser is still booting
    const { width, height } = viewSize();
    game.scale.getParentBounds();
    game.scale.setGameSize(width, height);
});

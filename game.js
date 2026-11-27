const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let gameRunning = false;
let playerScore = 0;
let enemyScore = 0;
let aiDifficulty = 1;
let shakeTime = 0;

const courtImg = new Image();
courtImg.src = 'court.jpg';

const sprites = {};
function loadSprite(key, src) {
    const img = new Image();
    img.src = src;
    sprites[key] = img;
}

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
    try {
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        if (type === 'hit') {
            osc.frequency.setValueAtTime(180, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(60, audioCtx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
            osc.start(); osc.stop(audioCtx.currentTime + 0.1);
        } else if (type === 'spike') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(250, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.18);
            gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
            osc.start(); osc.stop(audioCtx.currentTime + 0.18);
        } else if (type === 'whistle') {
            osc.frequency.setValueAtTime(2200, audioCtx.currentTime);
            gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
            osc.start(); osc.stop(audioCtx.currentTime + 0.25);
        }
    } catch (e) {}
}

const ball = { x: 0, y: 150, z: 0.5, vx: 0, vy: 0, vz: 0, radius: 14, isSuper: false };
let myTeamPlayers = [];
let enemyTeamPlayers = [];
let activePlayerIndex = 0;
const keys = { left: false, right: false, up: false, down: false };

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);

function loadTeamSprites(prefix, teamId) {
    const variants = teamId === 'blue' ? ['blue', 'blue_2', 'blue_7'] : [teamId, teamId, teamId];
    variants.forEach((v, idx) => {
        ['receive', 'set', 'spike', 'block'].forEach(action => {
            loadSprite(`${prefix}_${idx}_${action}`, `${v}_${action}.png`);
        });
    });
}

function startMatch(pTeam, eTeam, stageTitle, difficulty) {
    resizeCanvas();
    showScreen('game-screen');
    document.getElementById('result-modal').classList.add('hidden');
    document.getElementById('hud-player-name').innerText = pTeam.name;
    document.getElementById('hud-enemy-name').innerText = eTeam.name;
    document.getElementById('match-stage-label').innerText = stageTitle;
    playerScore = 0; enemyScore = 0; aiDifficulty = difficulty;
    updateScoreUI();
    loadTeamSprites('p', pTeam.id);
    loadTeamSprites('e', eTeam.id);
    setupTeams(pTeam, eTeam);
    resetBall('player');
    playSound('whistle');
    gameRunning = true;
    requestAnimationFrame(gameLoop);
}

function setupTeams(pTeam, eTeam) {
    const w = canvas.width;
    const pBP = (saveData.upgrades.power - 1) * 4;
    const pBJ = (saveData.upgrades.jump - 1) * 0.8;
    const pBS = (saveData.upgrades.speed - 1) * 0.4;
    myTeamPlayers = [
        { idx: 0, baseX: w * 0.18, baseZ: 0.5, x: w * 0.18, y: 0, z: 0.5, vy: 0, state: 'receive', speed: 4.5 + pBS, jumpPower: (pTeam.jump * 0.14) + pBJ, power: pTeam.power + pBP },
        { idx: 1, baseX: w * 0.36, baseZ: 0.28, x: w * 0.36, y: 0, z: 0.28, vy: 0, state: 'set', speed: 4.5 + pBS, jumpPower: (pTeam.jump * 0.14) + pBJ, power: pTeam.power + pBP },
        { idx: 2, baseX: w * 0.40, baseZ: 0.75, x: w * 0.40, y: 0, z: 0.75, vy: 0, state: 'receive', speed: 4.8 + pBS, jumpPower: (pTeam.jump * 0.15) + pBJ, power: pTeam.power + pBP }
    ];
    enemyTeamPlayers = [
        { idx: 0, baseX: w * 0.82, baseZ: 0.5, x: w * 0.82, y: 0, z: 0.5, vy: 0, state: 'receive', speed: 3.8 * aiDifficulty, jumpPower: eTeam.jump * 0.14, power: eTeam.power },
        { idx: 1, baseX: w * 0.64, baseZ: 0.28, x: w * 0.64, y: 0, z: 0.28, vy: 0, state: 'set', speed: 3.8 * aiDifficulty, jumpPower: eTeam.jump * 0.14, power: eTeam.power },
        { idx: 2, baseX: w * 0.60, baseZ: 0.75, x: w * 0.60, y: 0, z: 0.75, vy: 0, state: 'receive', speed: 4.0 * aiDifficulty, jumpPower: eTeam.jump * 0.15, power: eTeam.power }
    ];
}
function resetBall(server) {
    const w = canvas.width;
    ball.y = 190; ball.z = 0.5; ball.vy = 2; ball.vz = 0; ball.vx = 0; ball.isSuper = false;
    ball.x = server === 'player' ? w * 0.22 : w * 0.78;
}

function getScreenPos(x, y, z) {
    const h = canvas.height;
    const groundY = (h * 0.58) + z * (h * 0.34);
    return { screenX: x, groundY: groundY, drawY: groundY - y, scale: 0.65 + z * 0.45 };
}

function updatePhysics() {
    const w = canvas.width, netX = w * 0.5;
    if (shakeTime > 0) shakeTime--;

    if (ball.x < netX) {
        let minD = Infinity;
        myTeamPlayers.forEach((p, i) => {
            const d = Math.hypot(p.x - ball.x, (p.z - ball.z) * 200);
            if (d < minD) { minD = d; activePlayerIndex = i; }
        });
    }

    myTeamPlayers.forEach((p, i) => {
        if (i === activePlayerIndex) {
            if (keys.left && p.x > w * 0.08) p.x -= p.speed;
            if (keys.right && p.x < netX - 35) p.x += p.speed;
            if (keys.up && p.z > 0.1) p.z -= 0.016;
            if (keys.down && p.z < 0.9) p.z += 0.016;
        } else {
            p.x += (p.baseX - p.x) * 0.04;
            p.z += (p.baseZ - p.z) * 0.04;
        }
    });

    [...myTeamPlayers, ...enemyTeamPlayers].forEach(p => {
        if (p.y > 0 || p.vy > 0) {
            p.y += p.vy; p.vy -= 0.65;
            if (p.y <= 0) { p.y = 0; p.vy = 0; p.state = 'receive'; }
        }
    });

    let cIdx = 0, minED = Infinity;
    enemyTeamPlayers.forEach((ep, i) => {
        const d = Math.hypot(ep.x - ball.x, (ep.z - ball.z) * 200);
        if (d < minED) { minED = d; cIdx = i; }
    });

    enemyTeamPlayers.forEach((ep, i) => {
        if (ball.x > netX && i === cIdx) {
            ep.x += (ball.x - ep.x) * (0.05 * aiDifficulty);
            ep.z += (ball.z - ep.z) * (0.05 * aiDifficulty);
            if (Math.hypot(ep.x - ball.x, (ep.z - ball.z) * 200) < 55 && ball.y < 130) {
                if (ep.x > w * 0.68) {
                    ball.vx = -3.2; ball.vy = 11.5; ball.vz = (0.5 - ball.z) * 0.02;
                    ep.state = 'set'; playSound('hit');
                } else {
                    if (ep.y === 0) ep.vy = ep.jumpPower;
                    ball.vx = -(6.5 + (ep.power * 0.03) * aiDifficulty);
                    ball.vy = -1.5; ball.vz = (Math.random() - 0.5) * 0.03; ball.isSuper = true;
                    ep.state = 'spike'; playSound('spike');
                }
            }
        } else {
            ep.x += (ep.baseX - ep.x) * 0.04; ep.z += (ep.baseZ - ep.z) * 0.04;
        }
    });

    ball.x += ball.vx; ball.y += ball.vy; ball.z += ball.vz; ball.vy -= 0.35;
    if (ball.z < 0.05) { ball.z = 0.05; ball.vz *= -1; }
    if (ball.z > 0.95) { ball.z = 0.95; ball.vz *= -1; }
    if (Math.abs(ball.x - netX) < 12 && ball.y < 115) { ball.vx *= -0.7; ball.x += ball.vx * 2; playSound('hit'); }

    if (ball.y <= 0) {
        playSound('whistle');
        if (ball.x < netX) {
            enemyScore++; updateScoreUI();
            if (enemyScore >= 7 && enemyScore - playerScore >= 2) return endMatch(false);
            resetBall('enemy');
        } else {
            playerScore++; updateScoreUI();
            if (playerScore >= 7 && playerScore - enemyScore >= 2) return endMatch(true);
            resetBall('player');
        }
    }
}

function endMatch(won) {
    gameRunning = false;
    document.getElementById('result-modal').classList.remove('hidden');
    const title = document.getElementById('result-title'), desc = document.getElementById('result-desc'), next = document.getElementById('next-match-btn');
    if (won) {
        saveData.coins += 100; saveProgress();
        if (gameMode === 'tournament' && tournamentRound < 3) {
            title.innerText = 'تأهلت للدور القادم! 🔥'; desc.innerText = 'فوز رائع! حصلت على 100 نقطة تطوير.'; next.classList.remove('hidden');
        } else if (gameMode === 'tournament') {
            title.innerText = '🏆 بطل الدوري! 🏆'; desc.innerText = 'مبروك الفوز بالبطولة و300 نقطة إضافية!'; saveData.coins += 300; saveProgress(); next.classList.add('hidden');
        } else {
            title.innerText = 'فوز مستحق! 🎉'; desc.innerText = 'انتصرت وحصلت على 100 نقطة تطوير!'; next.classList.add('hidden');
        }
    } else {
        title.innerText = 'حظاً أوفر! 💔'; desc.innerText = 'طوّر مهارات فريقك وحاول مجدداً!'; next.classList.add('hidden');
    }
}

function handleNextStep() {
    tournamentRound++; opponentTeam = tournamentOpponents[tournamentRound - 1];
    startMatch(playerTeam, opponentTeam, tournamentRound === 2 ? 'نصف النهائي' : 'النهائي الكبير 🏆', 1 + (tournamentRound * 0.15));
}

function drawScene() {
    const w = canvas.width, h = canvas.height;
    ctx.save();
    if (shakeTime > 0) ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    ctx.clearRect(0, 0, w, h);
    if (courtImg.complete && courtImg.naturalWidth > 0) ctx.drawImage(courtImg, 0, 0, w, h);

    let list = [];
    myTeamPlayers.forEach((p, i) => list.push({ t: 'p', team: 'p', o: p, z: p.z, act: i === activePlayerIndex }));
    enemyTeamPlayers.forEach(p => list.push({ t: 'p', team: 'e', o: p, z: p.z, act: false }));
    list.push({ t: 'b', o: ball, z: ball.z });
    list.sort((a, b) => a.z - b.z);

    list.forEach(item => {
        if (item.t === 'p') {
            const p = item.o, pos = getScreenPos(p.x, p.y, p.z), pw = 85 * pos.scale, ph = 135 * pos.scale;
            ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(pos.screenX, pos.groundY, pw * 0.35, 10 * pos.scale, 0, 0, Math.PI * 2); ctx.fill();
            if (item.act) { ctx.strokeStyle = '#00d2ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(pos.screenX, pos.groundY, pw * 0.45, 14 * pos.scale, 0, 0, Math.PI * 2); ctx.stroke(); }
            const img = sprites[`${item.team}_${p.idx}_${p.state}`] || sprites[`${item.team}_${p.idx}_receive`];
            if (img && img.complete && img.naturalWidth > 0) {
                ctx.save(); ctx.translate(pos.screenX, pos.drawY - ph * 0.85);
                if (item.team === 'e') ctx.scale(-1, 1);
                ctx.drawImage(img, -pw / 2, 0, pw, ph); ctx.restore();
            }
        } else {
            const pos = getScreenPos(ball.x, ball.y, ball.z), r = ball.radius * pos.scale;
            ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(pos.screenX, pos.groundY, r, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
            if (ball.isSuper) { ctx.fillStyle = 'rgba(255,80,0,0.4)'; ctx.beginPath(); ctx.arc(pos.screenX, pos.drawY - r, r * 1.5, 0, Math.PI * 2); ctx.fill(); }
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(pos.screenX, pos.drawY - r, r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = ball.isSuper ? '#ff4500' : '#1e293b'; ctx.lineWidth = 2.5; ctx.stroke();
        }
    });
    ctx.restore();
}

function gameLoop() { if (gameRunning) { updatePhysics(); drawScene(); requestAnimationFrame(gameLoop); } }
function updateScoreUI() { document.getElementById('score-player').innerText = playerScore; document.getElementById('score-enemy').innerText = enemyScore; }
function exitMatch() { gameRunning = false; document.getElementById('result-modal').classList.add('hidden'); goHome(); }

function bindTouch(id, k) {
    const b = document.getElementById(id);
    b.addEventListener('touchstart', e => { e.preventDefault(); keys[k] = true; });
    b.addEventListener('touchend', e => { e.preventDefault(); keys[k] = false; });
}
bindTouch('btn-left', 'left'); bindTouch('btn-right', 'right'); bindTouch('btn-up', 'up'); bindTouch('btn-down', 'down');

document.getElementById('btn-jump').addEventListener('touchstart', e => { e.preventDefault(); const p = myTeamPlayers[activePlayerIndex]; if (p.y === 0) p.vy = p.jumpPower; });
document.getElementById('btn-receive').addEventListener('touchstart', e => {
    e.preventDefault(); const p = myTeamPlayers[activePlayerIndex]; p.state = p.y > 20 ? 'set' : 'receive';
    if (Math.hypot(p.x - ball.x, (p.z - ball.z) * 200) < 85 && Math.abs(p.y - ball.y) < 120) { ball.vx = 3.5; ball.vy = 12; ball.isSuper = false; playSound('hit'); }
});
document.getElementById('btn-spike').addEventListener('touchstart', e => {
    e.preventDefault(); const p = myTeamPlayers[activePlayerIndex]; p.state = p.x > canvas.width * 0.42 ? 'block' : 'spike';
    if (Math.hypot(p.x - ball.x, (p.z - ball.z) * 200) < 90 && Math.abs(p.y - ball.y) < 130) { ball.vx = 8.5 + (p.power * 0.04); ball.vy = -2.5; ball.vz = (Math.random() - 0.5) * 0.03; ball.isSuper = true; shakeTime = 8; playSound('spike'); }
});

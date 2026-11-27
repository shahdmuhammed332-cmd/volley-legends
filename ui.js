const teamsData = [
    { id: 'blue', name: 'نسور السماء', color: '#0088ff', power: 85, jump: 85, defense: 85 },
    { id: 'red', name: 'تنانين اللهب', color: '#ff2a2a', power: 95, jump: 80, defense: 75 },
    { id: 'orange', name: 'صقور الشمس', color: '#ff8800', power: 80, jump: 95, defense: 75 },
    { id: 'green', name: 'ذئاب العاصفة', color: '#00cc66', power: 75, jump: 80, defense: 95 },
    { id: 'black', name: 'ملوك الظل', color: '#222222', power: 92, jump: 92, defense: 90 },
    { id: 'yellow', name: 'صواعق البرق', color: '#ffcc00', power: 82, jump: 88, defense: 85 }
];

// نظام حفظ التقدم والنقاط تلقائياً
let saveData = JSON.parse(localStorage.getItem('volleyLegendsSave')) || {
    coins: 100,
    upgrades: { power: 1, jump: 1, speed: 1 }
};

function saveProgress() {
    localStorage.setItem('volleyLegendsSave', JSON.stringify(saveData));
    updateCoinsUI();
}

function updateCoinsUI() {
    document.getElementById('coins-count').innerText = saveData.coins;
    document.getElementById('upgrade-coins').innerText = saveData.coins;
    document.getElementById('lvl-power').innerText = saveData.upgrades.power;
    document.getElementById('lvl-jump').innerText = saveData.upgrades.jump;
    document.getElementById('lvl-speed').innerText = saveData.upgrades.speed;
}
updateCoinsUI();

let gameMode = 'tournament';
let playerTeam = null;
let opponentTeam = null;
let selectingStep = 'player';
let tournamentRound = 1; // 1: ربع النهائي، 2: نصف النهائي، 3: النهائي
let tournamentOpponents = [];

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

function goHome() {
    updateCoinsUI();
    showScreen('main-menu');
}

function openUpgrades() {
    updateCoinsUI();
    showScreen('upgrade-screen');
}

function buyUpgrade(type) {
    if (saveData.upgrades[type] >= 5) return alert('وصلت إلى الحد الأقصى لهذا التطوير!');
    if (saveData.coins < 100) return alert('تحتاج إلى 100 نقطة تطوير! العب مباريات لجمع النقاط.');
    
    saveData.coins -= 100;
    saveData.upgrades[type]++;
    saveProgress();
}

function openTeamSelect(mode) {
    gameMode = mode;
    playerTeam = null;
    opponentTeam = null;
    selectingStep = 'player';
    document.getElementById('select-title').innerText = 'اختر فريقك المفضل';
    document.getElementById('confirm-team-btn').classList.add('hidden');
    renderTeams();
    showScreen('team-select-screen');
}

function renderTeams() {
    const container = document.getElementById('teams-container');
    container.innerHTML = '';

    teamsData.forEach(team => {
        const card = document.createElement('div');
        card.className = 'team-card';
        if (playerTeam && playerTeam.id === team.id) card.classList.add('selected');
        if (opponentTeam && opponentTeam.id === team.id) card.classList.add('opponent-selected');

        card.innerHTML = `
            <div class="team-color-dot" style="background:${team.color}"></div>
            <h4>${team.name}</h4>
            <div class="team-stats">ضرب: ${team.power} | قفز: ${team.jump} | دفاع: ${team.defense}</div>
        `;

        card.onclick = () => handleTeamClick(team);
        container.appendChild(card);
    });
}

function handleTeamClick(team) {
    if (gameMode === 'tournament') {
        playerTeam = team;
        document.getElementById('confirm-team-btn').classList.remove('hidden');
    } else {
        if (selectingStep === 'player') {
            playerTeam = team;
            selectingStep = 'opponent';
            document.getElementById('select-title').innerText = 'الآن اختر الفريق الخصم ⚔️';
        } else {
            if (team.id === playerTeam.id) return alert('اختر فريقاً مختلفاً للخصم!');
            opponentTeam = team;
            document.getElementById('confirm-team-btn').classList.remove('hidden');
        }
    }
    renderTeams();
}

function confirmSelection() {
    if (gameMode === 'tournament') {
        tournamentRound = 1;
        const others = teamsData.filter(t => t.id !== playerTeam.id);
        // ترتيب الخصوم بحيث يكون ملوك الظل في النهائي
        tournamentOpponents = others.sort(() => Math.random() - 0.5).slice(0, 3);
        opponentTeam = tournamentOpponents[0];
        startMatch(playerTeam, opponentTeam, 'بطولة - ربع النهائي', 1);
    } else {
        startMatch(playerTeam, opponentTeam, 'مباراة ودية ⚔️', 1.1);
    }
}

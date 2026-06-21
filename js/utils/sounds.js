// =============================================================
// GERENCIADOR DE SONS
// =============================================================
window.soundManager = {
    playCorrect: function() { console.log('🔊 Som: Correto'); },
    playWrong: function() { console.log('🔊 Som: Errado'); },
    playGameStart: function() { console.log('🔊 Som: Início'); },
    playCelebration: function() { console.log('🔊 Som: Celebração'); },
    playFanfare: function() { console.log('🔊 Som: Fanfarra'); },
    playTimeUp: function() { console.log('🔊 Som: Tempo esgotado'); }
};

console.log('✅ Sounds carregado');
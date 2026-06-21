// =============================================================
// GERENCIADOR DE GAMEPAD
// =============================================================
window.GamepadManager = {
    BOTOES: {
        CONFIRMAR: 0,
        CANCELAR: 1,
        START: 9,
        BACK: 8,
        DPAD_CIMA: 12,
        DPAD_BAIXO: 13,
        DPAD_ESQUERDA: 14,
        DPAD_DIREITA: 15
    },
    on: function(event, callback) {
        console.log('🎮 Gamepad: evento', event);
    }
};

console.log('✅ Gamepad carregado');
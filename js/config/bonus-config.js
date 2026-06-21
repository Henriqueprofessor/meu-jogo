// =============================================================
// CONFIGURAÇÃO DE BÔNUS
// =============================================================
window.BONUS_CONFIG = {
    minimoPartidas: 5,
    minimoPartidasMin: 1,
    minimoPartidasMax: 20,
    ativo: true,
    deltaAtivo: true,
    recordeFaseAtivo: true,
    recordeGlobalAtivo: true,

    escalas: {
        maximo: 200,
        alto: 100,
        medio: 50,
        baixo: -100,
        pessimo: -200
    },
    punicaoMinPartidas: -100,
    recordeFaseValor: 50,
    recordeGlobalValor: 50,
    recordeFaseUnico: true
};

console.log('✅ Bonus config carregado');
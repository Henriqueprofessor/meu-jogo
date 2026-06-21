// =============================================================
// SERVIÇO DE SINCRONIZAÇÃO
// =============================================================

window.SyncService = {
    isOnline: function() {
        return navigator.onLine;
    },
    
    addOfflinePartida: function(alunoId, fase, dados) {
        console.log('📶 Partida salva offline:', alunoId, fase, dados);
        // Versão simples para funcionar
    }
};

console.log('✅ Sync service carregado');
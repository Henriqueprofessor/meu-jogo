// =============================================================
// CONFIGURAÇÃO DE NOTIFICAÇÕES
// =============================================================
window.NOTIFICATION_CONFIG = {
    DURACAO_PADRAO: 3,
    DURACAO_MIN: 1,
    DURACAO_MAX: 10,
    LIMITE_RAPIDO_MIN: 0.5,
    LIMITE_RAPIDO_MAX: 5,
    LIMITE_RAPIDO_PADRAO: 1.5,
    notificacoes: {
        seq5: { icone: '🔥', nome: 'Sequência 5', mensagem: '🎯 {nome} acertou 5 em sequência!', ativo: true, duracao: 3 },
        seq10: { icone: '⭐', nome: 'Sequência 10', mensagem: '🎯 {nome} acertou 10 em sequência!', ativo: true, duracao: 3 },
        seq15: { icone: '🌟', nome: 'Sequência 15', mensagem: '🎯 {nome} acertou 15 em sequência!', ativo: true, duracao: 3 },
        seq20: { icone: '🏆', nome: 'Sequência 20', mensagem: '🎯 {nome} acertou TODAS as 20 perguntas!', ativo: true, duracao: 4 },
        recordeFase: { icone: '📈', nome: 'Recorde da Fase', mensagem: '🔥 {nome} bateu o recorde da fase com {pontos} pts!', ativo: true, duracao: 3 },
        recordeGeral: { icone: '🏅', nome: 'Recorde Geral', mensagem: '🏅 {nome} bateu o RECORDE GERAL com {pontos} pts!', ativo: true, duracao: 4 },
        rapido: { icone: '⚡', nome: 'Resposta Rápida', mensagem: '⚡ {nome} respondeu em {tempo}s!', ativo: true, duracao: 2, limiteRapido: 1.5 },
        relampago: { icone: '💡', nome: 'Relâmpago', mensagem: '💡 {nome} foi RELÂMPAGO em {tempo}s!', ativo: true, duracao: 2, limiteRelampago: 1.0 },
        erro3: { icone: '😅', nome: 'Erro 3x', mensagem: '😅 {nome} errou 3 vezes seguidas...', ativo: true, duracao: 2 },
        erro5: { icone: '😰', nome: 'Erro 5x', mensagem: '😰 {nome} errou 5 vezes seguidas!', ativo: true, duracao: 2 }
    },
    salvar: function() {
        try {
            localStorage.setItem('notification_config', JSON.stringify({
                notificacoes: this.notificacoes,
                DURACAO_PADRAO: this.DURACAO_PADRAO,
                LIMITE_RAPIDO_PADRAO: this.LIMITE_RAPIDO_PADRAO
            }));
        } catch(e) { console.warn('Erro ao salvar notificações:', e); }
    }
};

console.log('✅ Notification config carregado');
// =============================================================
// SERVIÇO DO FIREBASE
// =============================================================

// FirebaseService (versão simples)
window.firebaseService = {
    getDb: function() {
        return firebase.database();
    },
    
    // ========== COPA ==========
    getCopaRef: function() {
        return firebase.database().ref('copa');
    },
    
    // ========== RESULTADOS ==========
    getResultadosRef: function(fase) {
        return firebase.database().ref(`copa/resultados/${fase}`);
    },
    
    // ========== PARTICIPANTES ==========
    getParticipantesRef: function(fase) {
        return firebase.database().ref(`copa/participantes/${fase}`);
    },
    
    // ========== CLASSIFICADOS ==========
    getClassificadosRef: function(fase) {
        return firebase.database().ref(`copa/classificados/${fase}`);
    },
    
    // ========== ONLINE ==========
    getOnlineRef: function() {
        return firebase.database().ref('online');
    },
    
    // ========== INTERVALOS ==========
    getIntervalosRef: function() {
        return firebase.database().ref('intervalos');
    },
    
    // ========== TURMAS ==========
    getTurmasRef: function() {
        return firebase.database().ref('turmas');
    },
    
    // ========== RESULTADOS TEMPORÁRIOS ==========
    getResultadosTempRef: function(fase) {
        return firebase.database().ref(`copa/resultados_temp/${fase}`);
    },
    
    // ========== MÉTODOS ADICIONAIS ==========
    updateCopa: function(data) {
        return this.getCopaRef().update(data);
    },
    
    setCopa: function(data) {
        return this.getCopaRef().set(data);
    },
    
    setPresence: function(id, data) {
        return this.getOnlineRef().child(id).set(data);
    },
    
    removePresence: function(id) {
        return this.getOnlineRef().child(id).remove();
    },
    
    // ========== LISTENERS ==========
    listenCopaMetadata: function(callback) {
        return this.getCopaRef().on('value', (snap) => {
            callback(snap.val() || {});
        });
    },
    
    listenOnline: function(callback) {
        return this.getOnlineRef().on('value', (snap) => {
            callback(snap.val() || {});
        });
    },
    
    listenResultados: function(fase, callback) {
        return this.getResultadosRef(fase).on('value', (snap) => {
            callback(snap.val() || {});
        });
    },
    
    listenParticipantes: function(fase, callback) {
        return this.getParticipantesRef(fase).on('value', (snap) => {
            callback(snap.val() || {});
        });
    },
    
    listenClassificados: function(fase, callback) {
        return this.getClassificadosRef(fase).on('value', (snap) => {
            callback(snap.val() || []);
        });
    },
    
    listenIntervalos: function(callback) {
        return this.getIntervalosRef().on('value', (snap) => {
            callback(snap.val() || {});
        });
    },
    
    listenConnected: function(callback) {
        const connectedRef = firebase.database().ref('.info/connected');
        return connectedRef.on('value', (snap) => {
            callback(snap.val() === true);
        });
    },
    
    // ========== GET ONCE ==========
    getIntervalosOnce: async function() {
        const snap = await this.getIntervalosRef().once('value');
        return snap.val() || {};
    },
    
    getTurmasOnce: async function() {
        const snap = await this.getTurmasRef().once('value');
        return snap.val() || [];
    },
    
    setTurmas: function(turmas) {
        return this.getTurmasRef().set(turmas);
    },
    
    removerResultados: function(fase, alunoId = null) {
        const ref = this.getResultadosRef(fase);
        if (alunoId) {
            return ref.child(alunoId).remove();
        }
        return ref.remove();
    },
    
    removerParticipantes: function(fase, alunoId = null) {
        const ref = this.getParticipantesRef(fase);
        if (alunoId) {
            return ref.child(alunoId).remove();
        }
        return ref.remove();
    },
    
    removerResultadosTemp: function(fase, alunoId = null) {
        const ref = this.getResultadosTempRef(fase);
        if (alunoId) {
            return ref.child(alunoId).remove();
        }
        return ref.remove();
    },
    
    removerClassificados: function(fase) {
        return this.getClassificadosRef(fase).remove();
    }
};

console.log('✅ Firebase service carregado');
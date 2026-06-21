// =============================================================
// SERVIÇO DE AUTENTICAÇÃO
// =============================================================

// AuthService (versão simples para funcionar com o código existente)
window.authService = {
    login: function(email, senha) {
        return firebase.auth().signInWithEmailAndPassword(email, senha);
    },
    logout: function() {
        return firebase.auth().signOut();
    },
    onAuthStateChanged: function(callback) {
        return firebase.auth().onAuthStateChanged(callback);
    },
    getCurrentUser: function() {
        return firebase.auth().currentUser;
    }
};

console.log('✅ Auth service carregado');
firebase.initializeApp(window.firebaseConfig);
    const db = firebase.database();

    // =================================================================
    // VARIÁVEIS GLOBAIS
    // =================================================================
    let meuTipo = null, alunoId = null, alunoNome = null, alunoTurma = null;
    let estadoAtual = null, jogoAtivo = false;
    let perguntas = [], perguntaIdx = 0, pontosPartida = 0, acertosPartida = 0, tempoTotalPartida = 0;
    let timerPergunta = null, tempoRestantePergunta = 10, timerFase = null;
    let intervaloTorcidaIndividual = null;
    let intervaloTorcidaEquipes = null;
    let intervaloRankingProfessor = null;
    let atualizacaoRankingAuto = true;
    let faseSelecionadaProf = 1;
    let modoTorcida = 'individual';
    let torcidaId = null;
    let faseTorcidaSelecionada = 1;
    let atualizandoSeletorTorcida = false;
    let torcidaModoAcumulado = false;

    let intervaloIndividualSegundos = 4;
    let intervaloEquipesSegundos = 60;
    let tempoEsgotadoProcessado = false;
    let posicaoAtualAluno = null;

    let listenerCopa = null;
    let listenerOnline = null;
    let listenerResultados = {};
    let listenerParticipantes = {};
    let listenerClassificados = {};

    let professorAutenticado = false;
    let listenerAuth = null;

    const poolPerguntas = {};

    // =================================================================
    // FUNÇÃO AUXILIAR: FORMATAR TEMPO
    // =================================================================
    function formatarTempo(segundos) {
        if (!segundos || segundos < 0) return '0s';
        segundos = Math.round(segundos);
        if (segundos < 60) return `${segundos}s`;
        const minutos = Math.floor(segundos / 60);
        const segs = segundos % 60;
        if (minutos < 60) return `${minutos}min ${segs}s`;
        const horas = Math.floor(minutos / 60);
        const mins = minutos % 60;
        return `${horas}h ${mins}min`;
    }

    function formatarDelta(delta) {
        if (delta === undefined || delta === null || isNaN(delta)) return '--';
        return (delta * 100).toFixed(1) + '%';
    }

    function getBonusIcon(bonus) {
        if (bonus > 0) return '🟢';
        if (bonus < 0) return '🔴';
        return '⚪';
    }

    function getBonusClass(bonus) {
        if (bonus > 0) return 'bonus-positivo';
        if (bonus < 0) return 'bonus-negativo';
        return 'bonus-zero';
    }

    // =================================================================
    // FUNÇÕES AUXILIARES
    // =================================================================
    function gerarPoolPerguntas(modalidade) {
        const config = window.MODALIDADE_CONFIG[modalidade];
        if (!config) return [];
        const minFator = config.min, maxFator = config.max;
        const pool = [];
        for (let i = 0; i < 100; i++) {
            let a = window.randInt(minFator, maxFator);
            let b = window.randInt(minFator, maxFator);
            let r = a * b;
            let opts = [r];
            while (opts.length < 4) {
                let x = r + window.randInt(-5, 5);
                if (x >= 0 && !opts.includes(x)) opts.push(x);
            }
            window.shuffleArray(opts);
            pool.push({ a, b, opts });
        }
        return pool;
    }

    function obterPerguntas(modalidade) {
        if (!poolPerguntas[modalidade]) {
            poolPerguntas[modalidade] = gerarPoolPerguntas(modalidade);
        }
        const pool = poolPerguntas[modalidade];
        const shuffled = [...pool];
        window.shuffleArray(shuffled);
        return shuffled.slice(0, window.TOTAL_PERGUNTAS);
    }

    // =================================================================
    // AUTENTICAÇÃO
    // =================================================================
    let ultimoElementoFocado = null;

    function mostrarModalLogin() {
        ultimoElementoFocado = document.activeElement;
        document.getElementById('login-modal').classList.remove('hidden');
        document.getElementById('login-erro').style.display = 'none';
        document.getElementById('login-email').value = '';
        document.getElementById('login-senha').value = '';
        setTimeout(() => document.getElementById('login-email').focus(), 100);
    }
    function esconderModalLogin() {
        document.getElementById('login-modal').classList.add('hidden');
        if (ultimoElementoFocado) {
            ultimoElementoFocado.focus();
            ultimoElementoFocado = null;
        }
    }
    function exibirErroLogin(mensagem) {
        const erroDiv = document.getElementById('login-erro');
        erroDiv.innerText = mensagem;
        erroDiv.style.display = 'block';
        erroDiv.focus();
    }
    async function realizarLogin() {
        const email = document.getElementById('login-email').value.trim();
        const senha = document.getElementById('login-senha').value.trim();
        if (!email || !senha) {
            exibirErroLogin('Preencha e-mail e senha.');
            return;
        }
        try {
            await window.authService.login(email, senha);
            esconderModalLogin();
        } catch (error) {
            let mensagem = 'Erro ao fazer login.';
            if (error.code === 'auth/user-not-found') mensagem = 'Usuário não encontrado.';
            else if (error.code === 'auth/wrong-password') mensagem = 'Senha incorreta.';
            else if (error.code === 'auth/invalid-email') mensagem = 'E-mail inválido.';
            else if (error.code === 'auth/too-many-requests') mensagem = 'Muitas tentativas. Tente novamente mais tarde.';
            exibirErroLogin(mensagem);
            console.error('Erro de login:', error);
        }
    }
    function realizarLogout() {
        window.authService.logout().then(() => {
            window.toast('🔒 Logout realizado com sucesso.');
        }).catch(err => {
            console.error('Erro ao fazer logout:', err);
        });
    }

    // =================================================================
    // PERFIL DO ALUNO
    // =================================================================
    let chartPerfilEvolucao = null;
    let chartPerfilPizza = null;
    let ultimoElementoFocadoPerfil = null;

    function renderPerfilAluno() {
        if (!alunoId || !estadoAtual) return;

        const todasFases = estadoAtual.resultados || {};
        let todasPartidas = [];
        let totalAcertos = 0;
        let totalPartidas = 0;
        let somaPontos = 0;
        let melhorPontos = 0;
        let somaTempo = 0;
        let somaAcertos = 0;

        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const partidasFase = todasFases[fase]?.[alunoId] || [];
            partidasFase.forEach(p => {
                todasPartidas.push({
                    ...p,
                    fase: fase,
                    index: totalPartidas
                });
                totalPartidas++;
                const pontuacaoFinal = p.pontuacaoFinal || p.pontos || 0;
                somaPontos += pontuacaoFinal;
                totalAcertos += p.acertos || 0;
                somaTempo += p.tempo || 0;
                somaAcertos += p.acertos || 0;
                if (pontuacaoFinal > melhorPontos) melhorPontos = pontuacaoFinal;
            });
        }

        todasPartidas.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

        const mediaPontos = totalPartidas > 0 ? (somaPontos / totalPartidas).toFixed(1) : 0;
        const mediaAcertos = totalPartidas > 0 ? (somaAcertos / totalPartidas).toFixed(1) : 0;
        const tempoMedio = totalPartidas > 0 ? (somaTempo / totalPartidas).toFixed(1) : 0;

        document.getElementById('perfil-partidas').innerText = totalPartidas;
        document.getElementById('perfil-media-pontos').innerText = mediaPontos;
        document.getElementById('perfil-melhor-pontos').innerText = melhorPontos;
        document.getElementById('perfil-total-acertos').innerText = totalAcertos;
        document.getElementById('perfil-media-acertos').innerText = mediaAcertos;
        document.getElementById('perfil-tempo-medio').innerText = tempoMedio;

        const ctxEvolucao = document.getElementById('perfil-chart-evolucao').getContext('2d');
        if (chartPerfilEvolucao) chartPerfilEvolucao.destroy();

        const labels = todasPartidas.map((_, idx) => `#${idx+1}`);
        const dataPontos = todasPartidas.map(p => p.pontuacaoFinal || p.pontos || 0);

        chartPerfilEvolucao = new Chart(ctxEvolucao, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Pontuação Final',
                    data: dataPontos,
                    borderColor: '#f39c12',
                    backgroundColor: 'rgba(243, 156, 18, 0.1)',
                    fill: true,
                    tension: 0.3,
                    pointBackgroundColor: '#f39c12',
                    pointRadius: 4
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    y: { beginAtZero: true }
                }
            }
        });

        const ctxPizza = document.getElementById('perfil-chart-pizza').getContext('2d');
        if (chartPerfilPizza) chartPerfilPizza.destroy();

        const totalErros = (totalPartidas * 20) - totalAcertos;

        chartPerfilPizza = new Chart(ctxPizza, {
            type: 'pie',
            data: {
                labels: ['Acertos', 'Erros'],
                datasets: [{
                    data: [totalAcertos, Math.max(0, totalErros)],
                    backgroundColor: ['#2ecc71', '#e74c3c'],
                    borderColor: '#fff',
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { position: 'bottom' }
                }
            }
        });
    }

    function abrirPerfilAluno() {
        ultimoElementoFocadoPerfil = document.activeElement;
        document.getElementById('modal-perfil-aluno').classList.remove('hidden');
        renderPerfilAluno();
        setTimeout(() => document.getElementById('btn-fechar-perfil').focus(), 100);
    }

    function fecharPerfilAluno() {
        document.getElementById('modal-perfil-aluno').classList.add('hidden');
        if (chartPerfilEvolucao) { chartPerfilEvolucao.destroy(); chartPerfilEvolucao = null; }
        if (chartPerfilPizza) { chartPerfilPizza.destroy(); chartPerfilPizza = null; }
        if (ultimoElementoFocadoPerfil) {
            ultimoElementoFocadoPerfil.focus();
            ultimoElementoFocadoPerfil = null;
        }
    }

    // =================================================================
    // PAINEL DE NOTIFICAÇÕES (PROFESSOR)
    // =================================================================
    function renderPainelNotificacoes() {
        const container = document.getElementById('notificacoes-container');
        if (!container) return;

        const config = window.NOTIFICATION_CONFIG;
        if (!config) {
            container.innerHTML = '<p>Erro ao carregar configurações.</p>';
            return;
        }

        let html = '';
        const notificacoes = config.notificacoes;
        const ordem = ['seq5', 'seq10', 'seq15', 'seq20', 'recordeFase', 'recordeGeral', 'rapido', 'relampago', 'erro3', 'erro5'];

        ordem.forEach(key => {
            const n = notificacoes[key];
            if (!n) return;
            const isRapido = key === 'rapido';
            const extraLabel = isRapido ? ` (limite: ${(n.limiteRapido || 1.5).toFixed(1)}s)` : '';

            html += `
                <div class="config-card ${n.ativo ? '' : 'desativado'}" data-id="${key}">
                    <div class="config-info">
                        <span class="icone">${n.icone}</span>
                        <div>
                            <div class="nome">${n.nome} ${extraLabel}</div>
                            <div class="descricao">${n.mensagem.replace(/\{[^}]+\}/g, '...')}</div>
                        </div>
                    </div>
                    <div class="config-controles">
                        ${isRapido ? `
                            <div style="display:flex; align-items:center; gap:6px;">
                                <label style="font-size:12px;">Limite:</label>
                                <input type="range" min="${config.LIMITE_RAPIDO_MIN}" max="${config.LIMITE_RAPIDO_MAX}" step="0.1" 
                                       value="${n.limiteRapido || 1.5}" data-param="limiteRapido" data-id="${key}">
                                <span class="duracao-value" style="min-width:30px;">${(n.limiteRapido || 1.5).toFixed(1)}s</span>
                            </div>
                        ` : ''}
                        <div style="display:flex; align-items:center; gap:6px;">
                            <label style="font-size:12px;">Duração:</label>
                            <input type="range" min="${config.DURACAO_MIN}" max="${config.DURACAO_MAX}" step="0.1" 
                                   value="${n.duracao || 3}" data-param="duracao" data-id="${key}">
                            <span class="duracao-value" style="min-width:30px;">${(n.duracao || 3).toFixed(1)}s</span>
                        </div>
                        <div class="toggle-switch ${n.ativo ? 'ativo' : ''}" data-id="${key}">
                            <div class="slider"></div>
                        </div>
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;

        document.querySelectorAll('.toggle-switch').forEach(el => {
            el.addEventListener('click', function() {
                const id = this.dataset.id;
                const notif = config.notificacoes[id];
                if (notif) {
                    notif.ativo = !notif.ativo;
                    this.classList.toggle('ativo');
                    this.closest('.config-card').classList.toggle('desativado');
                    config.salvar();
                    atualizarStatusNotificacoes();
                }
            });
        });

        document.querySelectorAll('.config-controles input[type="range"]').forEach(input => {
            input.addEventListener('input', function() {
                const id = this.dataset.id;
                const param = this.dataset.param;
                const notif = config.notificacoes[id];
                if (notif && param) {
                    const val = parseFloat(this.value);
                    notif[param] = val;
                    const display = this.closest('.config-controles').querySelector('.duracao-value');
                    if (display) display.innerText = val.toFixed(1) + 's';
                    config.salvar();
                    if (id === 'rapido' && param === 'limiteRapido') {
                        const card = this.closest('.config-card');
                        const nomeDiv = card.querySelector('.nome');
                        if (nomeDiv) {
                            nomeDiv.innerHTML = `${notif.nome} (limite: ${val.toFixed(1)}s)`;
                        }
                    }
                }
            });
        });

        document.getElementById('btn-reset-notificacoes')?.addEventListener('click', function() {
            if (confirm('Resetar todas as configurações de notificações para os valores padrão?')) {
                const padrao = window.NOTIFICATION_CONFIG_PADRAO;
                if (padrao) {
                    Object.keys(padrao.notificacoes).forEach(key => {
                        if (config.notificacoes[key]) {
                            Object.assign(config.notificacoes[key], padrao.notificacoes[key]);
                        }
                    });
                    config.DURACAO_PADRAO = padrao.DURACAO_PADRAO;
                    config.LIMITE_RAPIDO_PADRAO = padrao.LIMITE_RAPIDO_PADRAO;
                    if (config.notificacoes.rapido) {
                        config.notificacoes.rapido.limiteRapido = padrao.LIMITE_RAPIDO_PADRAO;
                    }
                    config.salvar();
                    renderPainelNotificacoes();
                    atualizarStatusNotificacoes();
                    window.toast('✅ Configurações resetadas para os padrões.');
                }
            }
        });

        document.getElementById('btn-salvar-notificacoes')?.addEventListener('click', function() {
            config.salvar();
            window.toast('💾 Configurações salvas com sucesso!');
            atualizarStatusNotificacoes();
        });

        atualizarStatusNotificacoes();
    }

    function atualizarStatusNotificacoes() {
        const status = document.getElementById('notificacoes-status');
        if (!status) return;
        const config = window.NOTIFICATION_CONFIG;
        if (!config) return;
        const ativas = Object.values(config.notificacoes).filter(n => n.ativo).length;
        const total = Object.keys(config.notificacoes).length;
        status.innerText = `📊 ${ativas}/${total} notificações ativas. Duração padrão: ${config.DURACAO_PADRAO}s.`;
    }

    window.NOTIFICATION_CONFIG_PADRAO = JSON.parse(JSON.stringify(window.NOTIFICATION_CONFIG));

    // =================================================================
    // LISTENERS GRANULARES
    // =================================================================
    function iniciarListeners() {
        if (listenerCopa) listenerCopa();
        listenerCopa = window.firebaseService.listenCopaMetadata((metadata) => {
            estadoAtual = estadoAtual || {};
            Object.keys(metadata).forEach(key => {
                if (key !== 'resultados' && key !== 'participantes' && key !== 'classificados') {
                    estadoAtual[key] = metadata[key];
                }
            });
            if (!estadoAtual.resultados) estadoAtual.resultados = metadata.resultados || {};
            if (!estadoAtual.participantes) estadoAtual.participantes = metadata.participantes || {};
            if (!estadoAtual.classificados) estadoAtual.classificados = metadata.classificados || {};
            if (!estadoAtual.recordeFase) estadoAtual.recordeFase = metadata.recordeFase || {};
            if (!estadoAtual.recordeGlobal) estadoAtual.recordeGlobal = metadata.recordeGlobal || {};

            if (meuTipo === 'aluno' && alunoId) {
                const faseAnterior = sessionStorage.getItem('ultimaFase');
                if (faseAnterior && parseInt(faseAnterior) !== estadoAtual.fase) {
                    sessionStorage.removeItem('modalExibido_' + faseAnterior);
                    location.reload();
                }
                sessionStorage.setItem('ultimaFase', estadoAtual.fase);
            }
            atualizarUI();
            if (meuTipo === 'professor' && professorAutenticado) {
                const modalSelect = document.getElementById('select-modalidade');
                if (modalSelect) {
                    modalSelect.value = estadoAtual.modalidade;
                    const hasResults = Object.keys(estadoAtual.resultados).some(f => Object.keys(estadoAtual.resultados[f] || {}).length > 0);
                    if (estadoAtual.fase > 1 || hasResults) {
                        modalSelect.disabled = true;
                        modalSelect.title = "Modalidade fixa durante a competição.";
                    } else {
                        modalSelect.disabled = false;
                        modalSelect.title = "";
                    }
                }
                popularSelectFases();
                renderListaTurmas();
                renderRecordistas();
            }
        });

        Object.values(listenerResultados).forEach(unsub => unsub());
        listenerResultados = {};
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const f = fase;
            listenerResultados[f] = window.firebaseService.listenResultados(f, (data) => {
                if (!estadoAtual) estadoAtual = {};
                if (!estadoAtual.resultados) estadoAtual.resultados = {};
                estadoAtual.resultados[f] = data || {};
                if (meuTipo === 'professor' || meuTipo === 'projecao') atualizarUI();
                if (meuTipo === 'aluno' && !document.getElementById('modal-perfil-aluno').classList.contains('hidden')) {
                    renderPerfilAluno();
                }
                if (meuTipo === 'professor') {
                    renderRecordistas();
                }
            });
        }

        Object.values(listenerParticipantes).forEach(unsub => unsub());
        listenerParticipantes = {};
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const f = fase;
            listenerParticipantes[f] = window.firebaseService.listenParticipantes(f, (data) => {
                if (!estadoAtual) estadoAtual = {};
                if (!estadoAtual.participantes) estadoAtual.participantes = {};
                estadoAtual.participantes[f] = data || {};
                atualizarUI();
            });
        }

        Object.values(listenerClassificados).forEach(unsub => unsub());
        listenerClassificados = {};
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const f = fase;
            listenerClassificados[f] = window.firebaseService.listenClassificados(f, (data) => {
                if (!estadoAtual) estadoAtual = {};
                if (!estadoAtual.classificados) estadoAtual.classificados = {};
                estadoAtual.classificados[f] = data || [];
                atualizarUI();
            });
        }

        if (listenerOnline) listenerOnline();
        listenerOnline = window.firebaseService.listenOnline((snap) => {
            let totalAlunos = 0, totalTorcida = 0;
            if (snap) {
                Object.keys(snap).forEach(key => {
                    const val = snap[key];
                    if (val && val.tipo === 'torcida') totalTorcida++;
                    else totalAlunos++;
                });
            }
            const totalOnline = totalAlunos + totalTorcida;
            if (document.getElementById('jogadores-online')) document.getElementById('jogadores-online').innerText = totalOnline;
            if (document.getElementById('prof-online-count')) document.getElementById('prof-online-count').innerText = totalOnline;

            if (meuTipo === 'professor' && professorAutenticado) {
                let html = '<div class="online-list"><strong>👥 Jogadores:</strong><ul style="list-style:none; margin:5px 0 10px 0;">';
                if (totalAlunos === 0) html += '<li>Nenhum jogador online</li>';
                if (snap) {
                    Object.keys(snap).forEach(key => {
                        const val = snap[key];
                        if (!val || val.tipo === 'torcida') return;
                        html += `<li>🟢 ${window.escapeHtml(val.nome)} (${window.escapeHtml(val.turma)})</li>`;
                    });
                }
                html += '</ul><strong>📺 Espectadores (Torcida):</strong><ul style="list-style:none; margin:5px 0 0 0;">';
                if (totalTorcida === 0) html += '<li>Nenhum espectador online</li>';
                if (snap) {
                    Object.keys(snap).forEach(key => {
                        const val = snap[key];
                        if (val && val.tipo === 'torcida') html += `<li>👀 Espectador conectado</li>`;
                    });
                }
                html += '</ul></div>';
                const listaDiv = document.getElementById('lista-participantes');
                if (listaDiv) listaDiv.innerHTML = html;
            }
        });
    }

    // =================================================================
    // CARREGAR DADOS
    // =================================================================
    async function carregarTurmas() {
        let turmas = await window.firebaseService.getTurmasOnce();
        if (!turmas || !Array.isArray(turmas) || turmas.length === 0) {
            await window.firebaseService.setTurmas(window.TURMAS_PADRAO);
            return window.TURMAS_PADRAO;
        }
        return turmas;
    }
    async function carregarIntervalos() {
        const config = await window.firebaseService.getIntervalosOnce();
        if (config) {
            intervaloIndividualSegundos = config.individual || 4;
            intervaloEquipesSegundos = config.equipes || 60;
        } else {
            await window.firebaseService.getIntervalosRef().set({ individual: 4, equipes: 60 });
        }
        const inputInd = document.getElementById('intervalo-individual');
        const inputEq = document.getElementById('intervalo-equipes');
        if (inputInd) inputInd.value = intervaloIndividualSegundos;
        if (inputEq) inputEq.value = intervaloEquipesSegundos;
        if (meuTipo === 'projecao') reiniciarIntervalosTorcida();
    }

    // =================================================================
    // DASHBOARD
    // =================================================================
    function renderDashboard() {
        if (meuTipo !== 'professor' || !professorAutenticado) return;
        const container = document.getElementById('tab-dashboard');
        if (!container || container.classList.contains('hidden')) return;

        const todasFases = estadoAtual.resultados || {};
        const participantesPorFase = estadoAtual.participantes || {};
        const alunosSet = new Set();
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const partFase = participantesPorFase[fase] || {};
            Object.keys(partFase).forEach(id => alunosSet.add(id));
        }
        const totalAlunos = alunosSet.size;

        let somaPontos = 0;
        let melhorAluno = { nome: '-', pontos: 0 };
        const pontuacoesPorAluno = new Map();
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const resFase = todasFases[fase] || {};
            const partFase = participantesPorFase[fase] || {};
            for (let id in resFase) {
                const partidas = resFase[id];
                if (!partidas || partidas.length === 0) continue;
                const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                const nome = partFase[id]?.nome || 'Anônimo';
                const pontuacao = melhor.pontuacaoFinal || melhor.pontos || 0;
                if (!pontuacoesPorAluno.has(id) || pontuacao > pontuacoesPorAluno.get(id).pontos) {
                    pontuacoesPorAluno.set(id, { nome, pontos: pontuacao });
                }
            }
        }
        let melhorNome = '-', melhorPontos = 0;
        let soma = 0;
        for (let [id, info] of pontuacoesPorAluno) {
            soma += info.pontos;
            if (info.pontos > melhorPontos) {
                melhorPontos = info.pontos;
                melhorNome = info.nome;
            }
        }
        const mediaGeral = pontuacoesPorAluno.size > 0 ? (soma / pontuacoesPorAluno.size) : 0;

        const turmasMap = new Map();
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const resFase = todasFases[fase] || {};
            const partFase = participantesPorFase[fase] || {};
            for (let id in resFase) {
                const partidas = resFase[id];
                if (!partidas || partidas.length === 0) continue;
                const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                let turma = partFase[id]?.turma || '?';
                if (!turmasMap.has(turma)) {
                    turmasMap.set(turma, { soma: 0, count: 0 });
                }
                turmasMap.get(turma).soma += (melhor.pontuacaoFinal || melhor.pontos || 0);
                turmasMap.get(turma).count++;
            }
        }
        let melhorTurma = '-', melhorMedia = 0;
        for (let [turma, data] of turmasMap) {
            const media = data.count > 0 ? (data.soma / data.count) : 0;
            if (media > melhorMedia) {
                melhorMedia = media;
                melhorTurma = turma;
            }
        }

        const faseAtual = estadoAtual.fase || 1;
        const status = estadoAtual.status || 'aguardando';
        const fim = estadoAtual.fim || 0;
        let tempoRestante = '--:--';
        if (status === 'em_andamento') {
            const restante = Math.max(0, fim - Date.now());
            const min = Math.floor(restante / 60000);
            const sec = Math.floor((restante % 60000) / 1000);
            tempoRestante = `${min}:${sec.toString().padStart(2,'0')}`;
        } else if (status === 'pausado') {
            const pausado = estadoAtual.tempoRestantePausa || 0;
            const min = Math.floor(pausado / 60000);
            const sec = Math.floor((pausado % 60000) / 1000);
            tempoRestante = `${min}:${sec.toString().padStart(2,'0')} (pausado)`;
        } else {
            tempoRestante = '--:--';
        }
        const vagas = window.VAGAS_POR_FASE[faseAtual] || 30;
        const classificadosIds = estadoAtual.classificados?.[faseAtual] || [];
        const numClassificados = classificadosIds.length;

        const ultimos = [];
        for (let fase = window.TOTAL_FASES; fase >= 1; fase--) {
            const resFase = todasFases[fase] || {};
            const partFase = participantesPorFase[fase] || {};
            for (let id in resFase) {
                const partidas = resFase[id];
                if (!partidas || partidas.length === 0) continue;
                const ultima = partidas[partidas.length - 1];
                const nome = partFase[id]?.nome || 'Anônimo';
                ultimos.push({ nome, pontos: ultima.pontuacaoFinal || ultima.pontos || 0, timestamp: ultima.timestamp || Date.now() });
            }
        }
        ultimos.sort((a,b) => b.timestamp - a.timestamp);
        const topUltimos = ultimos.slice(0, 5);

        document.getElementById('dashboard-total-alunos').innerText = totalAlunos;
        document.getElementById('dashboard-media-geral').innerText = mediaGeral.toFixed(1);
        document.getElementById('dashboard-melhor-aluno').innerText = melhorNome;
        document.getElementById('dashboard-melhor-aluno-pontos').innerText = `${melhorPontos} pts`;
        document.getElementById('dashboard-melhor-turma').innerText = melhorTurma;
        document.getElementById('dashboard-melhor-turma-media').innerText = `Média: ${melhorMedia.toFixed(1)} pts`;
        document.getElementById('dashboard-fase-num').innerText = faseAtual;
        document.getElementById('dashboard-status-text').innerText = status === 'em_andamento' ? '▶️ Em andamento' :
                                                                   status === 'pausado' ? '⏸️ Pausado' :
                                                                   status === 'finalizado' ? '🏁 Finalizado' :
                                                                   '⏳ Aguardando';
        document.getElementById('dashboard-tempo-restante').innerText = tempoRestante;
        document.getElementById('dashboard-classificados').innerText = numClassificados;
        document.getElementById('dashboard-vagas').innerText = vagas;

        const containerUltimos = document.getElementById('dashboard-ultimos-alunos');
        if (topUltimos.length === 0) {
            containerUltimos.innerHTML = '<p style="opacity:0.6;">Nenhum aluno ativo ainda.</p>';
        } else {
            let html = '<ul style="list-style:none; padding:0;">';
            topUltimos.forEach((item, idx) => {
                html += `<li style="padding: 4px 0; border-bottom: 1px solid var(--glass-border);">
                            ${idx+1}. ${window.escapeHtml(item.nome)} — ${item.pontos} pts
                        </li>`;
            });
            html += '</ul>';
            containerUltimos.innerHTML = html;
        }

        const liveBadge = document.getElementById('live-badge-prof');
        if (liveBadge) {
            liveBadge.innerText = status === 'em_andamento' ? '🔴 LIVE' : '⏸️';
        }
    }

    // =================================================================
    // RANKING DA FASE (COM BÔNUS)
    // =================================================================
    let cacheRanking = {};

    async function renderRanking(faseNum, containerId, tipo = 'individual', exibirClassificacao = false) {
        if (!estadoAtual) return;
        const cacheKey = `${faseNum}_${tipo}_${exibirClassificacao}_bonus`;
        if (cacheRanking[cacheKey] && (Date.now() - cacheRanking[cacheKey].timestamp < 2000)) {
            document.getElementById(containerId).innerHTML = cacheRanking[cacheKey].html;
            return;
        }

        const container = document.getElementById(containerId);
        container.innerHTML = `
            <div class="skeleton skeleton-line" style="width:100%;"></div>
            <div class="skeleton skeleton-line" style="width:90%;"></div>
            <div class="skeleton skeleton-line" style="width:80%;"></div>
            <div class="skeleton skeleton-line" style="width:70%;"></div>
            <div class="skeleton skeleton-line" style="width:60%;"></div>
        `;

        if (tipo === 'turmas') {
            await renderRankingTurmas(containerId);
            return;
        }

        try {
            const snapFinal = await window.firebaseService.getResultadosRef(faseNum).once('value');
            const snapTemp = await window.firebaseService.getResultadosTempRef(faseNum).once('value');
            const participantes = estadoAtual.participantes?.[faseNum] || {};

            const snapRecordeFase = await window.firebaseService.getCopaRef().child('recordeFase').child(faseNum.toString()).once('value');
            const recordeFase = snapRecordeFase.val() || null;

            let recordeGlobal = null;
            if (faseNum === 5) {
                const snapRecordeGlobal = await window.firebaseService.getCopaRef().child('recordeGlobal').once('value');
                recordeGlobal = snapRecordeGlobal.val() || null;
            }

            const statusMap = new Map();
            if (snapTemp.val()) {
                Object.keys(snapTemp.val()).forEach(key => {
                    const data = snapTemp.val()[key];
                    if (data) {
                        statusMap.set(key, {
                            status: 'em_jogo',
                            progresso: data.perguntas || 0,
                            nome: data.nome || "Anônimo",
                            turma: data.turma || "?"
                        });
                    }
                });
            }
            if (snapFinal.val()) {
                Object.keys(snapFinal.val()).forEach(key => {
                    const partidas = snapFinal.val()[key];
                    if (partidas && partidas.length) {
                        const existente = statusMap.get(key);
                        if (!existente) {
                            statusMap.set(key, {
                                status: 'finalizado',
                                progresso: 20,
                                nome: "Anônimo",
                                turma: "?"
                            });
                        } else if (existente.status === 'em_jogo' && existente.progresso >= 20) {
                            existente.status = 'finalizado';
                        }
                    }
                });
            }

            const todasFases = estadoAtual.resultados || {};

            let mapa = new Map();
            if (snapFinal.val()) {
                Object.keys(snapFinal.val()).forEach(key => {
                    const partidas = snapFinal.val()[key];
                    if (partidas && partidas.length) {
                        const melhor = [...partidas].sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                        let info = participantes[key];
                        const nome = info?.nome || melhor.nome || "Anônimo";
                        const turma = info?.turma || melhor.turma || "?";
                        const statusInfo = statusMap.get(key) || { status: 'aguardando', progresso: 0 };
                        let progresso = statusInfo.progresso;
                        if (statusInfo.status === 'aguardando') progresso = 0;
                        const ultimaPartida = partidas[partidas.length - 1];
                        const ultimaPosicao = ultimaPartida?.posicao || null;
                        let tempoTotalFase = 0;
                        partidas.forEach(p => { tempoTotalFase += p.tempo || 0; });
                        
                        let melhorVelocidade = null;
                        partidas.forEach(p => {
                            if (p.acertos > 0 && p.tempo > 0) {
                                const v = p.tempo / p.acertos;
                                if (melhorVelocidade === null || v < melhorVelocidade) {
                                    melhorVelocidade = v;
                                }
                            }
                        });

                        mapa.set(key, {
                            nome, turma,
                            pontos: melhor.pontos || 0,
                            pontuacaoFinal: melhor.pontuacaoFinal || melhor.pontos || 0,
                            bonusConsistencia: melhor.bonusConsistencia || 0,
                            bonusRecordeFase: melhor.bonusRecordeFase || 0,
                            bonusRecordeGlobal: melhor.bonusRecordeGlobal || 0,
                            bonusTotal: melhor.bonusTotal || 0,
                            delta: melhor.delta || 0,
                            acertos: melhor.acertos || 0,
                            tempo: melhor.tempo || 0,
                            tempoTotal: tempoTotalFase,
                            perguntas: 20,
                            isTemp: false,
                            partidas: partidas.length,
                            status: statusInfo.status,
                            progresso: progresso,
                            ultimaPosicao: ultimaPosicao,
                            velocidade: melhorVelocidade
                        });
                    }
                });
            }
            if (snapTemp.val()) {
                Object.keys(snapTemp.val()).forEach(key => {
                    const data = snapTemp.val()[key];
                    const existente = mapa.get(key);
                    const statusInfo = statusMap.get(key) || { status: 'em_jogo', progresso: data.perguntas || 0 };
                    if (!existente) {
                        mapa.set(key, {
                            nome: data.nome,
                            turma: data.turma,
                            pontos: data.pontos || 0,
                            pontuacaoFinal: data.pontos || 0,
                            bonusConsistencia: 0,
                            bonusRecordeFase: 0,
                            bonusRecordeGlobal: 0,
                            bonusTotal: 0,
                            delta: 0,
                            acertos: data.acertos || 0,
                            tempo: data.tempo || 0,
                            tempoTotal: data.tempo || 0,
                            perguntas: data.perguntas || 0,
                            isTemp: true,
                            partidas: 1,
                            status: statusInfo.status,
                            progresso: statusInfo.progresso,
                            ultimaPosicao: null,
                            velocidade: data.acertos > 0 && data.tempo > 0 ? data.tempo / data.acertos : null
                        });
                    } else {
                        existente.partidas = (existente.partidas || 0) + 1;
                        if ((data.pontos || 0) > existente.pontos) {
                            existente.pontos = data.pontos || 0;
                            existente.pontuacaoFinal = data.pontos || 0;
                            existente.acertos = data.acertos || 0;
                            existente.tempo = data.tempo || 0;
                            existente.perguntas = data.perguntas || 0;
                            existente.isTemp = true;
                        }
                        if (statusInfo) {
                            existente.status = statusInfo.status;
                            existente.progresso = statusInfo.progresso;
                        }
                        if (data.tempo) {
                            existente.tempoTotal = (existente.tempoTotal || 0) + data.tempo;
                        }
                        if (data.acertos > 0 && data.tempo > 0) {
                            const v = data.tempo / data.acertos;
                            if (existente.velocidade === null || v < existente.velocidade) {
                                existente.velocidade = v;
                            }
                        }
                    }
                });
            }

            let listaComId = [];
            for (let [id, dados] of mapa.entries()) {
                listaComId.push({ id, ...dados });
            }

            if (recordeFase && window.BONUS_CONFIG.ativo && window.BONUS_CONFIG.recordeFaseAtivo) {
                const recordistaId = recordeFase.alunoId;
                const bonusValor = window.BONUS_CONFIG.recordeFaseValor || 50;
                listaComId.forEach(item => {
                    if (item.id === recordistaId && !item.isTemp) {
                        item.bonusRecordeFase = bonusValor;
                        item.pontuacaoFinal = (item.pontos || 0) + (item.bonusConsistencia || 0) + bonusValor;
                    }
                });
            }

            if (faseNum === 5 && recordeGlobal && window.BONUS_CONFIG.ativo && window.BONUS_CONFIG.recordeGlobalAtivo) {
                const globalId = recordeGlobal.alunoId;
                const bonusValor = window.BONUS_CONFIG.recordeGlobalValor || 50;
                listaComId.forEach(item => {
                    if (item.id === globalId && !item.isTemp) {
                        item.bonusRecordeGlobal = bonusValor;
                        item.pontuacaoFinal = (item.pontos || 0) + (item.bonusConsistencia || 0) + (item.bonusRecordeFase || 0) + bonusValor;
                    }
                });
            }

            listaComId.forEach(item => {
                if (!item.isTemp) {
                    item.bonusTotal = (item.bonusConsistencia || 0) + (item.bonusRecordeFase || 0) + (item.bonusRecordeGlobal || 0);
                    item.pontuacaoFinal = (item.pontos || 0) + item.bonusTotal;
                }
            });

            listaComId.sort((a,b) => b.pontuacaoFinal - a.pontuacaoFinal || b.acertos - a.acertos || a.tempo - b.tempo);

            if (listaComId.length === 0) {
                container.innerHTML = '<p>⏳ Nenhum resultado registrado ainda. Aguarde os primeiros jogadores...</p>';
                cacheRanking[cacheKey] = { html: container.innerHTML, timestamp: Date.now() };
                return;
            }

            const maxPontos = listaComId[0].pontuacaoFinal || 0;
            const vagas = window.VAGAS_POR_FASE[faseNum] || 30;
            const mostrarClassificacao = (containerId === 'ranking-torcida-container' && !torcidaModoAcumulado) ? true : exibirClassificacao;
            const isFase5 = (faseNum === 5);

            let html = `<table class="ranking-table"><thead><tr>
                <th>Pos</th>
                <th>Nome</th>
                <th>Turma</th>
                <th>Pontuação</th>
                <th>Δ Veloc.</th>
                <th>Bônus Consist.</th>
                <th>🏁 Melhor Volta</th>
                ${isFase5 ? '<th>🌍 Recorde Global</th>' : ''}
                <th>Bônus Total</th>
                <th>Pont. Final</th>
                <th>Partidas</th>
                ${mostrarClassificacao ? '<th>Classificação</th>' : ''}
             </tr></thead><tbody>`;

            const alunoLogadoId = (meuTipo === 'aluno') ? alunoId : null;

            for (let idx = 0; idx < listaComId.length; idx++) {
                const j = listaComId[idx];
                const posAtual = idx + 1;
                const posAnterior = j.ultimaPosicao || null;
                let classePos = '';
                if (posAnterior !== null && posAnterior > 0) {
                    if (posAtual < posAnterior) classePos = 'posicao-subiu';
                    else if (posAtual > posAnterior) classePos = 'posicao-desceu';
                }

                const deltaLider = maxPontos - j.pontuacaoFinal;
                const deltaText = deltaLider === 0 ? "🏆 Líder" : `+${deltaLider}`;

                const bonusConsistencia = j.bonusConsistencia || 0;
                const bonusConsistenciaStr = bonusConsistencia !== 0 ? `${getBonusIcon(bonusConsistencia)} ${bonusConsistencia}` : '0';
                const bonusConsistenciaClass = getBonusClass(bonusConsistencia);

                const bonusFaseStr = j.bonusRecordeFase > 0 ? `✅ +${j.bonusRecordeFase}` : '❌';
                const bonusGlobalStr = j.bonusRecordeGlobal > 0 ? `✅ +${j.bonusRecordeGlobal}` : '❌';

                let rowClass = '';
                if (alunoLogadoId && j.id === alunoLogadoId) {
                    rowClass = 'destaque-aluno';
                }

                const deltaFormatado = formatarDelta(j.delta);

                let colunaStatus = "";
                if (mostrarClassificacao) {
                    const classificado = idx < vagas;
                    if (faseNum === 5) {
                        colunaStatus = classificado ? `<td class="classificado-sim">🏆 Finalista</td>` : `<td class="classificado-nao">Eliminado</td>`;
                    } else {
                        colunaStatus = classificado ? `<td class="classificado-sim">Top${vagas}</td>` : `<td class="classificado-nao">Eliminado</td>`;
                    }
                }

                html += `<tr class="${rowClass}">
                    <td class="${classePos}">${idx+1}º</td>
                    <td>${window.escapeHtml(j.nome)}</td>
                    <td>${window.escapeHtml(j.turma)}</td>
                    <td>${j.pontos || 0}</td>
                    <td>${deltaFormatado}</td>
                    <td class="${bonusConsistenciaClass}">${bonusConsistenciaStr}</td>
                    <td>${bonusFaseStr}</td>
                    ${isFase5 ? `<td>${bonusGlobalStr}</td>` : ''}
                    <td>${j.bonusTotal || 0}</td>
                    <td><strong>${j.pontuacaoFinal || j.pontos || 0}</strong></td>
                    <td>${j.partidas || 0}</td>
                    ${mostrarClassificacao ? colunaStatus : ''}
                 </tr>`;
            }
            html += '</tbody></table>';
            container.innerHTML = html;
            const rows = container.querySelectorAll('tbody tr');
            rows.forEach((row, index) => {
                row.classList.add('animate-stagger');
                row.style.animationDelay = `${0.05 * (index + 1)}s`;
            });

            if (containerId === 'ranking-torcida-container' && document.getElementById('torcida-last-update')) {
                document.getElementById('torcida-last-update').innerText = new Date().toLocaleTimeString('pt-BR');
            }
            cacheRanking[cacheKey] = { html: container.innerHTML, timestamp: Date.now() };
        } catch (e) {
            console.error('Erro ao renderizar ranking:', e);
            container.innerHTML = '<p>❌ Erro ao carregar ranking. Tente novamente.</p>';
        }
    }

    // =================================================================
    // RANKING ACUMULADO (COM BÔNUS)
    // =================================================================
    async function renderRankingAcumulado(containerId) {
        if (!estadoAtual) return;
        const container = document.getElementById(containerId);
        container.innerHTML = `
            <div class="skeleton skeleton-line" style="width:100%;"></div>
            <div class="skeleton skeleton-line" style="width:90%;"></div>
            <div class="skeleton skeleton-line" style="width:80%;"></div>
            <div class="skeleton skeleton-line" style="width:70%;"></div>
            <div class="skeleton skeleton-line" style="width:60%;"></div>
        `;

        try {
            const snapAcumulado = await window.firebaseService.getCopaRef().child('acumulado').once('value');
            const acumulado = snapAcumulado.val() || {};
            const participantesPorFase = estadoAtual.participantes || {};
            const resultados = estadoAtual.resultados || {};

            let lista = [];
            for (let id in acumulado) {
                let nome = 'Anônimo', turma = '?';
                for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
                    const partFase = participantesPorFase[fase] || {};
                    if (partFase[id]) {
                        nome = partFase[id].nome || 'Anônimo';
                        turma = partFase[id].turma || '?';
                        break;
                    }
                }
                if (nome === 'Anônimo') {
                    for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
                        const resFase = resultados[fase] || {};
                        if (resFase[id] && resFase[id].length > 0) {
                            nome = resFase[id][0].nome || 'Anônimo';
                            turma = resFase[id][0].turma || '?';
                            break;
                        }
                    }
                }
                lista.push({
                    id,
                    nome,
                    turma,
                    acumulado: acumulado[id] || 0
                });
            }

            lista.sort((a, b) => b.acumulado - a.acumulado);

            if (lista.length === 0) {
                container.innerHTML = '<p>📭 Nenhum dado acumulado ainda. Aguarde os primeiros jogadores...</p>';
                return;
            }

            let html = `<table class="ranking-table"><thead><tr>
                <th>Pos</th>
                <th>Nome</th>
                <th>Turma</th>
                <th>Pontos Acumulados</th>
             </tr></thead><tbody>`;

            lista.forEach((item, idx) => {
                const posAtual = idx + 1;
                html += `<tr>
                    <td>${posAtual}º</td>
                    <td>${window.escapeHtml(item.nome)}</td>
                    <td>${window.escapeHtml(item.turma)}</td>
                    <td><strong>${item.acumulado}</strong></td>
                 </tr>`;
            });
            html += '</tbody></table>';
            container.innerHTML = html;
            const rows = container.querySelectorAll('tbody tr');
            rows.forEach((row, index) => {
                row.classList.add('animate-stagger');
                row.style.animationDelay = `${0.05 * (index + 1)}s`;
            });
        } catch (e) {
            console.error('Erro ao renderizar ranking acumulado:', e);
            container.innerHTML = '<p>❌ Erro ao carregar ranking acumulado. Tente novamente.</p>';
        }
    }

    // =================================================================
    // RANKING POR TURMAS (COM BÔNUS)
    // =================================================================
    async function renderRankingTurmas(containerId) {
        if (!estadoAtual) return;
        let turmasMap = new Map();
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const resultados = estadoAtual.resultados?.[fase] || {};
            const participantes = estadoAtual.participantes?.[fase] || {};
            for (let id in resultados) {
                const partidas = resultados[id];
                if (!partidas || partidas.length === 0) continue;
                const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                let turma = participantes[id]?.turma;
                if (!turma && fase > 1 && estadoAtual.participantes?.[fase-1]?.[id]) {
                    turma = estadoAtual.participantes[fase-1][id].turma;
                }
                if (!turma) turma = "?";
                let nome = participantes[id]?.nome;
                if (!nome && fase > 1 && estadoAtual.participantes?.[fase-1]?.[id]) {
                    nome = estadoAtual.participantes[fase-1][id].nome;
                }
                if (!nome) nome = "Anônimo";

                if (!turmasMap.has(turma)) {
                    turmasMap.set(turma, {
                        alunos: new Map(),
                        totalAlunos: 0,
                        somaPontos: 0,
                        melhorAlunoNome: "",
                        melhorAlunoPontos: 0,
                        totalPartidas: 0
                    });
                }
                let turmaData = turmasMap.get(turma);
                const pontuacao = melhor.pontuacaoFinal || melhor.pontos || 0;
                if (!turmaData.alunos.has(id) || pontuacao > turmaData.alunos.get(id).pontos) {
                    turmaData.alunos.set(id, { pontos: pontuacao, nome: nome });
                }
                turmaData.totalPartidas += partidas.length;
            }
        }
        for (let [turma, data] of turmasMap.entries()) {
            let soma = 0, melhorPontos = 0, melhorNome = "";
            for (let [id, info] of data.alunos.entries()) {
                soma += info.pontos;
                if (info.pontos > melhorPontos) {
                    melhorPontos = info.pontos;
                    melhorNome = info.nome;
                }
            }
            data.somaPontos = soma;
            data.totalAlunos = data.alunos.size;
            data.melhorAlunoPontos = melhorPontos;
            data.melhorAlunoNome = melhorNome;
        }
        let ranking = [];
        for (let [turma, data] of turmasMap.entries()) {
            let media = data.totalAlunos > 0 ? (data.somaPontos / data.totalAlunos) : 0;
            ranking.push({
                turma: turma,
                media: media,
                totalAlunos: data.totalAlunos,
                melhorNome: data.melhorAlunoNome,
                melhorPontos: data.melhorAlunoPontos,
                totalPartidas: data.totalPartidas
            });
        }
        ranking.sort((a,b) => b.media - a.media);
        if (ranking.length === 0) {
            document.getElementById(containerId).innerHTML = '<p>📭 Nenhum dado registrado ainda.</p>';
            return;
        }
        let html = `<table class="ranking-table"><thead><tr>
            <th>Pos</th><th>Turma</th><th>Média da Turma</th><th>Participantes</th><th>Total de Partidas</th><th>Maior Pontuação (Aluno)</th>
         </tr></thead><tbody>`;
        ranking.forEach((r, idx) => {
            html += `<tr>
                <td>${idx+1}º</td>
                <td>${window.escapeHtml(r.turma)}</td>
                <td>${r.media.toFixed(1)} pts</td>
                <td>${r.totalAlunos}</td>
                <td>${r.totalPartidas}</td>
                <td>${window.escapeHtml(r.melhorNome)} (${r.melhorPontos} pts)</td>
             </tr>`;
        });
        html += '</tbody></table>';
        document.getElementById(containerId).innerHTML = html;
        const rows = document.querySelectorAll(`#${containerId} tbody tr`);
        rows.forEach((row, index) => {
            row.classList.add('animate-stagger');
            row.style.animationDelay = `${0.05 * (index + 1)}s`;
        });
    }

    // =================================================================
    // RANKING GERAL (COM BÔNUS)
    // =================================================================
    function renderRankingGeral() {
        if (!estadoAtual) return;
        const todasFases = estadoAtual.resultados || {};
        const participantesPorFase = estadoAtual.participantes || {};
        const classificadosPorFase = estadoAtual.classificados || {};
        let jogadores = new Map();
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const resultadosFase = todasFases[fase] || {};
            const participantesFase = participantesPorFase[fase] || {};
            for (let id in resultadosFase) {
                const partidas = resultadosFase[id];
                if (!partidas || partidas.length === 0) continue;
                const melhor = [...partidas].sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                let nome = participantesFase[id]?.nome;
                if (!nome && fase > 1 && participantesPorFase[fase-1]?.[id]) nome = participantesPorFase[fase-1][id].nome;
                if (!nome) nome = "Anônimo";
                let turma = participantesFase[id]?.turma;
                if (!turma && fase > 1 && participantesPorFase[fase-1]?.[id]) turma = participantesPorFase[fase-1][id].turma;
                if (!turma) turma = "?";
                if (!jogadores.has(id)) {
                    let tempoTotal = 0;
                    partidas.forEach(p => { tempoTotal += p.tempo || 0; });
                    jogadores.set(id, {
                        id, nome, turma,
                        melhorPontuacao: melhor.pontuacaoFinal || melhor.pontos || 0,
                        melhorAcertos: melhor.acertos || 0,
                        melhorTempo: melhor.tempo || 0,
                        tempoTotal: tempoTotal,
                        ultimaFase: fase,
                        faseEliminacao: null,
                        totalPartidas: partidas.length,
                        melhorVelocidade: null,
                        melhorBonus: melhor.bonusTotal || 0
                    });
                } else {
                    const existente = jogadores.get(id);
                    if (fase > existente.ultimaFase) {
                        existente.ultimaFase = fase;
                        existente.melhorPontuacao = melhor.pontuacaoFinal || melhor.pontos || 0;
                        existente.melhorAcertos = melhor.acertos || 0;
                        existente.melhorTempo = melhor.tempo || 0;
                        existente.melhorBonus = melhor.bonusTotal || 0;
                    }
                    existente.totalPartidas += partidas.length;
                    partidas.forEach(p => { existente.tempoTotal += p.tempo || 0; });
                }
                const jogador = jogadores.get(id);
                for (let partida of partidas) {
                    if (partida.acertos > 0 && partida.tempo > 0) {
                        const velocidade = partida.tempo / partida.acertos;
                        if (jogador.melhorVelocidade === null || velocidade < jogador.melhorVelocidade) {
                            jogador.melhorVelocidade = velocidade;
                        }
                    }
                }
            }
        }
        for (let [id, info] of jogadores.entries()) {
            const classificadosUltima = classificadosPorFase[info.ultimaFase] || [];
            if (!classificadosUltima.includes(id)) info.faseEliminacao = info.ultimaFase;
            else info.faseEliminacao = null;
        }
        let rankingArray = Array.from(jogadores.values());
        rankingArray.sort((a,b) => {
            if (a.ultimaFase !== b.ultimaFase) return b.ultimaFase - a.ultimaFase;
            return b.melhorPontuacao - a.melhorPontuacao || b.melhorAcertos - a.melhorAcertos || a.melhorTempo - b.melhorTempo;
        });
        if (rankingArray.length === 0) { document.getElementById('ranking-geral-container').innerHTML = '<p>Nenhum dado ainda.</p>'; return; }
        let html = `<table class="ranking-table"><thead><tr>
            <th>Pos</th>
            <th>Nome</th>
            <th>Melhor Pontuação</th>
            <th>Melhor Bônus</th>
            <th>Tempo Total</th>
            <th>Melhor Velocidade</th>
            <th>Fase Máxima</th>
            <th>Status</th>
            <th>Turma</th>
            <th>Total Partidas</th>
        </tr></thead><tbody>`;
        rankingArray.forEach((r, i) => {
            let status = `🎯 Fase ${r.ultimaFase}`;
            if (r.faseEliminacao) status += ` (Eliminado na Fase ${r.faseEliminacao})`;
            else if (r.ultimaFase === 5) status = "🏆 Finalista";
            else status += ` (Classificado para Fase ${r.ultimaFase+1})`;
            const vel = r.melhorVelocidade !== null ? r.melhorVelocidade.toFixed(2) + " s" : "-";
            const bonusStr = r.melhorBonus !== 0 ? `${getBonusIcon(r.melhorBonus)} ${r.melhorBonus}` : '0';
            html += `<tr>
                <td>${i+1}º</td>
                <td>${window.escapeHtml(r.nome)}</td>
                <td>${r.melhorPontuacao}</td>
                <td>${bonusStr}</td>
                <td>${formatarTempo(r.tempoTotal)}</td>
                <td>${vel}</td>
                <td>${r.ultimaFase}</td>
                <td>${status}</td>
                <td>${window.escapeHtml(r.turma)}</td>
                <td>${r.totalPartidas}</td>
            </tr>`;
        });
        document.getElementById('ranking-geral-container').innerHTML = html + '</tbody></table>';
        const rows = document.querySelectorAll('#ranking-geral-container tbody tr');
        rows.forEach((row, index) => {
            row.classList.add('animate-stagger');
            row.style.animationDelay = `${0.05 * (index + 1)}s`;
        });
    }

    // =================================================================
    // RECORDISTAS POR FASE
    // =================================================================
    function renderRecordistas() {
        const container = document.getElementById('recordistas-container');
        if (!container || meuTipo !== 'professor') return;

        const recordeFase = estadoAtual?.recordeFase || {};
        const participantes = estadoAtual?.participantes || {};
        const resultados = estadoAtual?.resultados || {};

        let html = '';
        for (let fase = 1; fase <= 5; fase++) {
            const recFase = recordeFase[fase] || null;
            let info = '';
            if (recFase) {
                let nome = 'Desconhecido';
                let turma = '?';
                for (let f = 1; f <= 5; f++) {
                    if (participantes[f] && participantes[f][recFase.alunoId]) {
                        nome = participantes[f][recFase.alunoId].nome || 'Desconhecido';
                        turma = participantes[f][recFase.alunoId].turma || '?';
                        break;
                    }
                }
                if (nome === 'Desconhecido') {
                    for (let f = 1; f <= 5; f++) {
                        if (resultados[f] && resultados[f][recFase.alunoId] && resultados[f][recFase.alunoId].length > 0) {
                            nome = resultados[f][recFase.alunoId][0].nome || 'Desconhecido';
                            turma = resultados[f][recFase.alunoId][0].turma || '?';
                            break;
                        }
                    }
                }
                const bonusValor = window.BONUS_CONFIG.recordeFaseValor || 50;
                info = `
                    <div style="padding: 10px; background: var(--bg-card); border-radius: 10px; border: 1px solid var(--glass-border);">
                        <strong>🏁 Fase ${fase}</strong><br>
                        <span>${window.escapeHtml(nome)}</span><br>
                        <span style="font-size: 12px; opacity: 0.7;">${window.escapeHtml(turma)}</span><br>
                        <span style="color: #f39c12;">⚡ ${recFase.velocidade ? recFase.velocidade.toFixed(2) : '--'}s por acerto</span><br>
                        <span style="color: #2ecc71;">✅ +${bonusValor} pts (Melhor Volta)</span>
                    </div>
                `;
            } else {
                info = `
                    <div style="padding: 10px; background: var(--bg-card); border-radius: 10px; border: 1px solid var(--glass-border); opacity: 0.5;">
                        <strong>🏁 Fase ${fase}</strong><br>
                        <span style="font-size: 12px;">Nenhum recorde ainda</span>
                    </div>
                `;
            }
            html += info;
        }

        const recGlobal = estadoAtual?.recordeGlobal || null;
        if (recGlobal) {
            let nome = 'Desconhecido';
            let turma = '?';
            for (let f = 1; f <= 5; f++) {
                if (participantes[f] && participantes[f][recGlobal.alunoId]) {
                    nome = participantes[f][recGlobal.alunoId].nome || 'Desconhecido';
                    turma = participantes[f][recGlobal.alunoId].turma || '?';
                    break;
                }
            }
            if (nome === 'Desconhecido') {
                for (let f = 1; f <= 5; f++) {
                    if (resultados[f] && resultados[f][recGlobal.alunoId] && resultados[f][recGlobal.alunoId].length > 0) {
                        nome = resultados[f][recGlobal.alunoId][0].nome || 'Desconhecido';
                        turma = resultados[f][recGlobal.alunoId][0].turma || '?';
                        break;
                    }
                }
            }
            const bonusValor = window.BONUS_CONFIG.recordeGlobalValor || 50;
            html += `
                <div style="padding: 10px; background: var(--bg-card); border-radius: 10px; border: 2px solid #f39c12; grid-column: 1 / -1;">
                    <strong style="color: #f39c12;">🌍 RECORDE GLOBAL</strong><br>
                    <span>${window.escapeHtml(nome)}</span><br>
                    <span style="font-size: 12px; opacity: 0.7;">${window.escapeHtml(turma)}</span><br>
                    <span style="color: #f39c12;">⚡ ${recGlobal.velocidade ? recGlobal.velocidade.toFixed(2) : '--'}s por acerto</span><br>
                    <span style="color: #2ecc71;">✅ +${bonusValor} pts (Recorde Global - Fase 5)</span>
                </div>
            `;
        }

        container.innerHTML = html;
    }

    // =================================================================
    // ATUALIZAÇÃO DE RANKINGS
    // =================================================================
    async function atualizarRankingProfessor() {
        if (meuTipo === 'professor' && professorAutenticado && atualizacaoRankingAuto && document.getElementById('tab-ranking-fase') && !document.getElementById('tab-ranking-fase').classList.contains('hidden')) {
            const faseSelecionada = document.getElementById('select-fase-ranking').value;
            if (faseSelecionada) {
                faseSelecionadaProf = parseInt(faseSelecionada);
                await renderRanking(faseSelecionadaProf, 'ranking-parcial', 'individual', true);
            }
        }
    }
    function iniciarAtualizacaoProfessor() {
        if (intervaloRankingProfessor) clearInterval(intervaloRankingProfessor);
        intervaloRankingProfessor = setInterval(() => { atualizarRankingProfessor(); }, 4000);
    }

    async function atualizarTorcidaIndividual() {
        if (meuTipo !== 'projecao' || modoTorcida !== 'individual') return;
        if (!estadoAtual) return;
        let fase = parseInt(document.getElementById('select-fase-torcida').value);
        if (isNaN(fase) || fase < 1 || fase > window.TOTAL_FASES) {
            fase = estadoAtual.fase;
        }
        faseTorcidaSelecionada = fase;
        if (torcidaModoAcumulado) {
            await renderRankingAcumulado('ranking-torcida-container');
        } else {
            await renderRanking(fase, 'ranking-torcida-container', 'individual', true);
        }
        const infoSpan = document.getElementById('fase-torcida-info');
        if (infoSpan) {
            infoSpan.innerText = torcidaModoAcumulado ? '(Acumulado)' : (fase === estadoAtual.fase ? '(Fase atual)' : '(Fase anterior)');
        }
    }

    async function atualizarTorcidaEquipes() {
        if (meuTipo !== 'projecao' || modoTorcida !== 'equipes') return;
        if (!estadoAtual) return;
        await renderRanking(null, 'ranking-torcida-container', 'turmas', true);
    }

    function reiniciarIntervalosTorcida() {
        if (intervaloTorcidaIndividual) clearInterval(intervaloTorcidaIndividual);
        if (intervaloTorcidaEquipes) clearInterval(intervaloTorcidaEquipes);
        intervaloTorcidaIndividual = setInterval(() => {
            if (meuTipo === 'projecao' && modoTorcida === 'individual' && 
                document.getElementById('tela-torcida') && !document.getElementById('tela-torcida').classList.contains('hidden')) {
                atualizarTorcidaIndividual();
            }
        }, intervaloIndividualSegundos * 1000);
        intervaloTorcidaEquipes = setInterval(() => {
            if (meuTipo === 'projecao' && modoTorcida === 'equipes' && 
                document.getElementById('tela-torcida') && !document.getElementById('tela-torcida').classList.contains('hidden')) {
                atualizarTorcidaEquipes();
            }
        }, intervaloEquipesSegundos * 1000);
        const spanInd = document.getElementById('torcida-individual-intervalo');
        const spanEq = document.getElementById('torcida-equipes-intervalo');
        if (spanInd) spanInd.innerText = intervaloIndividualSegundos;
        if (spanEq) spanEq.innerText = intervaloEquipesSegundos;
    }

    function iniciarAtualizacaoTorcida() {
        reiniciarIntervalosTorcida();
        popularSelectFasesTorcida();
        if (modoTorcida === 'individual') {
            const select = document.getElementById('select-fase-torcida');
            if (select && estadoAtual) {
                select.value = estadoAtual.fase;
                faseTorcidaSelecionada = estadoAtual.fase;
            }
            atualizarTorcidaIndividual();
        } else {
            atualizarTorcidaEquipes();
        }
    }
    function pararAtualizacaoTorcida() {
        if (intervaloTorcidaIndividual) clearInterval(intervaloTorcidaIndividual);
        if (intervaloTorcidaEquipes) clearInterval(intervaloTorcidaEquipes);
        intervaloTorcidaIndividual = null;
        intervaloTorcidaEquipes = null;
    }

    // =================================================================
    // GERENCIAMENTO DE TURMAS
    // =================================================================
    async function adicionarTurma(novaTurma) {
        const turmas = await carregarTurmas();
        if (!turmas.includes(novaTurma)) {
            turmas.push(novaTurma);
            await window.firebaseService.setTurmas(turmas);
            window.toast(`Turma ${novaTurma} adicionada!`);
            renderListaTurmas();
        } else {
            window.toast("Turma já existe!");
        }
    }
    async function removerTurma(turma) {
        let turmas = await carregarTurmas();
        turmas = turmas.filter(t => t !== turma);
        await window.firebaseService.setTurmas(turmas);
        window.toast(`Turma ${turma} removida!`);
        renderListaTurmas();
    }
    async function renderListaTurmas() {
        const container = document.getElementById('lista-turmas-gerenciavel');
        if (!container) return;
        const turmas = await carregarTurmas();
        if (turmas.length === 0) {
            container.innerHTML = '<p>📭 Nenhuma turma cadastrada. Adicione usando o botão acima.</p>';
            return;
        }
        let html = '<ul style="list-style: none; padding: 0;">';
        turmas.forEach(turma => {
            html += `<li style="display: flex; justify-content: space-between; align-items: center; padding: 8px; border-bottom: 1px solid var(--glass-border);">
                        <span>🏷️ ${window.escapeHtml(turma)}</span>
                        <div>
                            <button class="btn-editar-turma btn-warning" data-turma="${turma}" style="padding: 4px 12px; margin: 0 4px;">✏️ Editar</button>
                            <button class="btn-excluir-turma btn-danger" data-turma="${turma}" style="padding: 4px 12px; margin: 0 4px;">🗑️ Excluir</button>
                        </div>
                    </li>`;
        });
        html += '</ul>';
        container.innerHTML = html;
        document.querySelectorAll('.btn-editar-turma').forEach(btn => {
            btn.addEventListener('click', async () => {
                const turmaAntiga = btn.getAttribute('data-turma');
                const novaTurma = prompt("Digite o novo nome da turma:", turmaAntiga);
                if (novaTurma && novaTurma !== turmaAntiga) {
                    let turmas = await carregarTurmas();
                    const index = turmas.indexOf(turmaAntiga);
                    if (index !== -1) {
                        turmas[index] = novaTurma;
                        await window.firebaseService.setTurmas(turmas);
                        window.toast(`Turma alterada de ${turmaAntiga} para ${novaTurma}`);
                        renderListaTurmas();
                    }
                }
            });
        });
        document.querySelectorAll('.btn-excluir-turma').forEach(btn => {
            btn.addEventListener('click', async () => {
                const turma = btn.getAttribute('data-turma');
                if (confirm(`Remover turma "${turma}"?`)) await removerTurma(turma);
            });
        });
    }

    // =================================================================
    // CONTROLE DE INTERVALOS
    // =================================================================
    async function atualizarIntervaloIndividual(segundos) {
        intervaloIndividualSegundos = segundos;
        await window.firebaseService.getIntervalosRef().update({ individual: segundos });
        if (meuTipo === 'projecao' && modoTorcida === 'individual') reiniciarIntervalosTorcida();
        window.toast(`Intervalo individual alterado para ${segundos} segundos`);
    }
    async function atualizarIntervaloEquipes(segundos) {
        intervaloEquipesSegundos = segundos;
        await window.firebaseService.getIntervalosRef().update({ equipes: segundos });
        if (meuTipo === 'projecao' && modoTorcida === 'equipes') reiniciarIntervalosTorcida();
        window.toast(`Intervalo por equipes alterado para ${segundos} segundos`);
    }

    // =================================================================
    // RELATÓRIOS (CSV e PDF)
    // =================================================================
    function gerarDadosCSV() {
        if (!estadoAtual) return null;
        const todasFases = estadoAtual.resultados || {};
        const participantes = estadoAtual.participantes || {};
        const dados = [];
        const alunosMap = new Map();
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const resultadosFase = todasFases[fase] || {};
            const participantesFase = participantes[fase] || {};
            for (let id in resultadosFase) {
                const partidas = resultadosFase[id];
                if (!partidas || partidas.length === 0) continue;
                const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                let nome = participantesFase[id]?.nome || "Anônimo";
                let turma = participantesFase[id]?.turma || "?";
                if (!alunosMap.has(id)) {
                    alunosMap.set(id, { nome, turma, fases: {}, bonus: {} });
                }
                alunosMap.get(id).fases[fase] = melhor.pontuacaoFinal || melhor.pontos || 0;
                alunosMap.get(id).bonus[fase] = melhor.bonusTotal || 0;
            }
        }
        for (let [id, info] of alunosMap) {
            const linha = { Nome: info.nome, Turma: info.turma };
            for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
                linha[`Fase ${fase}`] = info.fases[fase] || 0;
                linha[`Bônus F${fase}`] = info.bonus[fase] || 0;
            }
            dados.push(linha);
        }
        return dados;
    }

    function exportarCSV() {
        const dados = gerarDadosCSV();
        if (!dados || dados.length === 0) {
            window.toast("Nenhum dado para exportar.");
            return;
        }
        const csv = Papa.unparse(dados);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'ranking_copa_tabuada.csv';
        link.click();
        window.toast("📥 CSV baixado!");
    }

    function exportarPDF() {
        const dados = gerarDadosCSV();
        if (!dados || dados.length === 0) {
            window.toast("Nenhum dado para exportar.");
            return;
        }
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF('landscape', 'mm', 'a4');
        doc.setFontSize(18);
        doc.text('Relatório - Copa Tabuada CEIB 2026', 14, 22);
        doc.setFontSize(10);
        doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, 14, 30);
        const colunas = ['Pos', 'Nome', 'Turma', ...Array.from({length: window.TOTAL_FASES}, (_,i) => `F${i+1}`), ...Array.from({length: window.TOTAL_FASES}, (_,i) => `Bônus F${i+1}`)];
        const linhas = dados.map((d, idx) => {
            const linha = [idx+1, d.Nome, d.Turma];
            for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
                linha.push(d[`Fase ${fase}`] || 0);
            }
            for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
                linha.push(d[`Bônus F${fase}`] || 0);
            }
            return linha;
        });
        doc.autoTable({
            head: [colunas],
            body: linhas,
            startY: 35,
            styles: { fontSize: 7 },
            headStyles: { fillColor: [41, 128, 185], textColor: 255 },
            alternateRowStyles: { fillColor: [240, 240, 240] }
        });
        doc.save('relatorio_copa_tabuada.pdf');
        window.toast("📄 PDF baixado!");
    }

    // =================================================================
    // PÓDIO FINAL (baseado no acumulado com bônus)
    // =================================================================
    function renderPodioFinal(containerId) {
        if (!estadoAtual || estadoAtual.fase !== 5) return;

        window.firebaseService.getCopaRef().child('acumulado').once('value').then((snap) => {
            const acumulado = snap.val() || {};
            const participantesPorFase = estadoAtual.participantes || {};
            const resultados = estadoAtual.resultados || {};

            let lista = [];
            for (let id in acumulado) {
                let nome = 'Anônimo', turma = '?';
                for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
                    const partFase = participantesPorFase[fase] || {};
                    if (partFase[id]) {
                        nome = partFase[id].nome || 'Anônimo';
                        turma = partFase[id].turma || '?';
                        break;
                    }
                }
                if (nome === 'Anônimo') {
                    for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
                        const resFase = resultados[fase] || {};
                        if (resFase[id] && resFase[id].length > 0) {
                            nome = resFase[id][0].nome || 'Anônimo';
                            turma = resFase[id][0].turma || '?';
                            break;
                        }
                    }
                }
                lista.push({ id, nome, turma, acumulado: acumulado[id] || 0 });
            }

            lista.sort((a, b) => b.acumulado - a.acumulado);
            const top5 = lista.slice(0, 5);
            const container = document.getElementById(containerId);
            if (!container) return;
            if (top5.length === 0) { container.classList.add('hidden'); return; }

            let podiumHtml = '<h3>🏆 PÓDIO FINAL (Pontos Acumulados com Bônus) - COPA TABUADA CEIB 2026 🏆</h3><div class="podium">';
            const medals = ['🥇', '🥈', '🥉', '4º', '5º'];
            top5.forEach((jogador, idx) => {
                podiumHtml += `<div class="podium-card podium-${idx+1}">
                            <div class="medalha">${medals[idx]}</div>
                            <strong>${window.escapeHtml(jogador.nome)}</strong><br>${window.escapeHtml(jogador.turma)}<br>${jogador.acumulado} pts (acumulado)
                           </div>`;
            });
            podiumHtml += '</div>';
            container.innerHTML = podiumHtml;
            container.classList.remove('hidden');
        }).catch(err => {
            console.error('Erro ao carregar acumulado para pódio:', err);
        });
    }

    // =================================================================
    // CONTROLE DE FASE
    // =================================================================
    async function pausarFase() {
        if (!estadoAtual || estadoAtual.status !== 'em_andamento') return;
        const agora = Date.now();
        const tempoRestante = Math.max(0, estadoAtual.fim - agora);
        await window.firebaseService.updateCopa({ status: 'pausado', tempoRestantePausa: tempoRestante, fim: 0 });
        window.toast("⏸️ Fase pausada.");
    }
    async function continuarFase() {
        if (!estadoAtual || estadoAtual.status !== 'pausado') return;
        const tempoRestante = estadoAtual.tempoRestantePausa || 0;
        if (tempoRestante <= 0) { window.toast("⚠️ Tempo esgotado."); return; }
        const novoFim = Date.now() + tempoRestante;
        await window.firebaseService.updateCopa({ status: 'em_andamento', fim: novoFim, tempoRestantePausa: null });
        window.toast("▶️ Fase retomada!");
    }
    async function resetarFase() {
        const faseAtual = estadoAtual.fase;
        if (!confirm(`⚠️ Resetar a Fase ${faseAtual}? Todos os resultados, cadastros e classificações desta fase serão apagados.`)) return;
        await window.firebaseService.removerResultados(faseAtual);
        await window.firebaseService.removerParticipantes(faseAtual);
        await window.firebaseService.removerResultadosTemp(faseAtual);
        await window.firebaseService.removerClassificados(faseAtual);
        await window.firebaseService.getCopaRef().child('recordeFase').child(faseAtual.toString()).remove();
        await window.firebaseService.updateCopa({ status: 'aguardando', fim: 0, tempoRestantePausa: null });
        window.toast(`✅ Fase ${faseAtual} resetada!`);
        atualizarUI();
    }
    async function avancarFase() {
        const faseAtual = estadoAtual.fase;
        if (faseAtual > window.TOTAL_FASES) { window.toast("Competição já finalizada!"); return; }
        
        const resultadosFase = estadoAtual.resultados?.[faseAtual] || {};
        const participantesFase = estadoAtual.participantes?.[faseAtual] || {};
        
        let recordistaId = null;
        let melhorVelocidade = Infinity;
        
        for (let id in resultadosFase) {
            const partidas = resultadosFase[id] || [];
            let melhorVel = Infinity;
            let totalAcertos = 0;
            let totalTempo = 0;
            partidas.forEach(p => {
                if (p.acertos > 0 && p.tempo > 0) {
                    const v = p.tempo / p.acertos;
                    if (v < melhorVel) melhorVel = v;
                    totalAcertos += p.acertos;
                    totalTempo += p.tempo;
                }
            });
            if (totalAcertos > 0 && totalTempo > 0) {
                if (melhorVel < melhorVelocidade) {
                    melhorVelocidade = melhorVel;
                    recordistaId = id;
                }
            }
        }

        if (recordistaId && melhorVelocidade !== Infinity) {
            await window.firebaseService.getCopaRef().child('recordeFase').child(faseAtual.toString()).set({
                alunoId: recordistaId,
                velocidade: melhorVelocidade,
                timestamp: Date.now()
            });
            
            if (faseAtual === 5 && window.BONUS_CONFIG.ativo && window.BONUS_CONFIG.recordeGlobalAtivo) {
                const snapGlobal = await window.firebaseService.getCopaRef().child('recordeGlobal').once('value');
                const recordeGlobal = snapGlobal.val();
                if (!recordeGlobal || melhorVelocidade < recordeGlobal.velocidade) {
                    await window.firebaseService.getCopaRef().child('recordeGlobal').set({
                        alunoId: recordistaId,
                        fase: faseAtual,
                        velocidade: melhorVelocidade,
                        timestamp: Date.now()
                    });
                }
            }
        }

        const bonusConsistenciaConfig = window.BONUS_CONFIG;
        const bonusRecordeFaseValor = bonusConsistenciaConfig.recordeFaseValor || 50;
        const bonusRecordeGlobalValor = bonusConsistenciaConfig.recordeGlobalValor || 50;

        let recordeGlobalData = null;
        if (faseAtual === 5) {
            const snapGlobal = await window.firebaseService.getCopaRef().child('recordeGlobal').once('value');
            recordeGlobalData = snapGlobal.val();
        }

        for (let id in resultadosFase) {
            const partidas = resultadosFase[id] || [];
            if (partidas.length === 0) continue;

            const partidasComBonus = partidas.map(p => {
                const delta = window.BonusCalculator.calcularDelta(partidas);
                const bonusConsistencia = window.BonusCalculator.calcularBonusConsistencia(partidas);
                
                let bonusRecordeFase = 0;
                if (bonusConsistenciaConfig.ativo && bonusConsistenciaConfig.recordeFaseAtivo) {
                    if (id === recordistaId) {
                        bonusRecordeFase = bonusRecordeFaseValor;
                    }
                }

                let bonusRecordeGlobal = 0;
                if (faseAtual === 5 && bonusConsistenciaConfig.ativo && bonusConsistenciaConfig.recordeGlobalAtivo) {
                    if (recordeGlobalData && id === recordeGlobalData.alunoId) {
                        bonusRecordeGlobal = bonusRecordeGlobalValor;
                    }
                }

                const bonusTotal = (bonusConsistencia || 0) + bonusRecordeFase + bonusRecordeGlobal;
                const pontuacaoFinal = (p.pontos || 0) + bonusTotal;

                return {
                    ...p,
                    delta: delta || 0,
                    bonusConsistencia: bonusConsistencia || 0,
                    bonusRecordeFase: bonusRecordeFase,
                    bonusRecordeGlobal: bonusRecordeGlobal,
                    bonusTotal: bonusTotal,
                    pontuacaoFinal: pontuacaoFinal
                };
            });

            await window.firebaseService.getResultadosRef(faseAtual).child(id).set(partidasComBonus);

            const melhor = partidasComBonus.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
            const pontuacaoAcumulada = melhor.pontuacaoFinal || melhor.pontos || 0;
            await window.firebaseService.getCopaRef().child('acumulado').child(id).transaction((current) => {
                return (current || 0) + pontuacaoAcumulada;
            });
        }

        let lista = [];
        for (let id in resultadosFase) {
            const partidas = resultadosFase[id] || [];
            if (partidas?.length) {
                const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                lista.push({ 
                    id, 
                    pontos: melhor.pontuacaoFinal || melhor.pontos || 0, 
                    acertos: melhor.acertos || 0, 
                    tempo: melhor.tempo || 0 
                });
            }
        }
        lista.sort((a,b) => b.pontos - a.pontos || b.acertos - a.acertos || a.tempo - b.tempo);
        const vagas = window.VAGAS_POR_FASE[faseAtual];
        const classificadosIds = lista.slice(0, vagas).map(l => l.id);
        await window.firebaseService.getClassificadosRef(faseAtual).set(classificadosIds);

        const participantesAtual = estadoAtual.participantes?.[faseAtual] || {};
        const participantesProxima = {};
        for (let id of classificadosIds) {
            if (participantesAtual[id]) participantesProxima[id] = participantesAtual[id];
            else {
                for (let f = faseAtual-1; f >= 1; f--) {
                    if (estadoAtual.participantes?.[f]?.[id]) {
                        participantesProxima[id] = estadoAtual.participantes[f][id];
                        break;
                    }
                }
            }
        }
        if (Object.keys(participantesProxima).length > 0) {
            await window.firebaseService.getParticipantesRef(faseAtual+1).set(participantesProxima);
        }
        await window.firebaseService.removerResultadosTemp(faseAtual);

        for (let id of classificadosIds) {
            const partidas = estadoAtual.resultados?.[faseAtual]?.[id] || [];
            const dadosAluno = {
                totalPartidas: partidas.length,
                melhorAcertos: partidas.length > 0 ? Math.max(...partidas.map(p => p.acertos)) : 0,
                classificado: true,
                faseMaxima: faseAtual,
                campeao: (faseAtual === window.TOTAL_FASES),
                melhorTempoTotal: partidas.length > 0 ? Math.min(...partidas.map(p => p.tempo)) : 999
            };
            window.achievementManager.verificarConquistas(id, dadosAluno);
        }

        if (faseAtual === window.TOTAL_FASES) {
            window.toast("🏆 COMPETIÇÃO FINALIZADA!");
            if (window.soundManager) window.soundManager.playCelebration();
            await window.firebaseService.updateCopa({ status: 'finalizado', fim: 0, tempoRestantePausa: null });
            renderPodioFinal('podium-container');
            renderPodioFinal('podium-torcida-container');
            renderPodioFinal('podium-aluno-container');
            if (meuTipo === 'projecao' && modoTorcida === 'equipes') setTimeout(() => atualizarTorcidaEquipes(), 500);
            forcarAlunosParaMenu();
            return;
        }

        await window.firebaseService.updateCopa({ fase: faseAtual + 1, status: 'aguardando', fim: 0, tempoRestantePausa: null });
        window.toast(`✅ Fase ${faseAtual} finalizada! ${vagas} classificados para a fase ${faseAtual+1}.`);
        if (meuTipo === 'projecao') {
            const select = document.getElementById('select-fase-torcida');
            if (select) {
                select.value = faseAtual + 1;
                faseTorcidaSelecionada = faseAtual + 1;
                if (modoTorcida === 'individual') atualizarTorcidaIndividual();
            }
        }
        forcarAlunosParaMenu();
    }
    function forcarAlunosParaMenu() {
        if (meuTipo === 'aluno') location.reload();
    }
    async function verificarTempoEsgotado() {
        if (!estadoAtual) return;
        if (estadoAtual.status === 'em_andamento' && Date.now() >= estadoAtual.fim && !tempoEsgotadoProcessado) {
            tempoEsgotadoProcessado = true;
            window.toast("⏰ TEMPO ESGOTADO! Fase finalizada.");
            await avancarFase();
        }
    }

    // =================================================================
    // FUNÇÕES DO ALUNO
    // =================================================================
    async function exibirResultadoFinalParaAluno() {
        if (!alunoId || !estadoAtual) return;
        const faseAtual = estadoAtual.fase;
        if (estadoAtual.status !== 'em_andamento' || (estadoAtual.fim && Date.now() >= estadoAtual.fim)) {
            const ranking = await obterRankingCompleto(faseAtual);
            const posicao = ranking.findIndex(r => r.id === alunoId) + 1;
            const vagas = window.VAGAS_POR_FASE[faseAtual];
            const classificado = posicao > 0 && posicao <= vagas;
            let modalHtml = `
                <div class="modal-resultados ${classificado ? 'modal-classificado' : 'modal-eliminado'}" id="modal-fim-tempo" role="dialog" aria-modal="true" aria-labelledby="modal-fim-tempo-title">
                    <h2 id="modal-fim-tempo-title">${classificado ? '✅ PARABÉNS! VOCÊ CLASSIFICOU!' : '❌ VOCÊ FOI ELIMINADO'}</h2>
                    <div style="font-size: 48px; margin: 15px 0;" aria-hidden="true">${classificado ? '🏆' : '😢'}</div>
                    <div>Sua posição final: <strong>${posicao}º lugar</strong></div>
                    <div class="dica">${classificado ? 'Prepare-se para a próxima fase!' : 'Continue treinando e tente novamente na próxima competição.'}</div>
                    <button class="fechar" id="btn-fechar-modal-fim">Voltar ao Menu</button>
                </div>
            `;
            if (classificado) {
                if (window.soundManager) window.soundManager.playCelebration();
                if (window.confettiManager) window.confettiManager.fireCelebration();
            } else {
                if (window.soundManager) window.soundManager.playWrong();
            }
            const modalExistente = document.getElementById('modal-fim-tempo');
            if (modalExistente) modalExistente.remove();
            document.body.insertAdjacentHTML('beforeend', modalHtml);
            document.getElementById('btn-fechar-modal-fim')?.addEventListener('click', () => {
                document.getElementById('modal-fim-tempo')?.remove();
                location.reload();
            });
            setTimeout(() => document.getElementById('btn-fechar-modal-fim')?.focus(), 100);
        }
    }
    async function obterRankingCompleto(fase) {
        const snapFinal = await window.firebaseService.getResultadosRef(fase).once('value');
        let lista = [];
        if (snapFinal.val()) {
            Object.keys(snapFinal.val()).forEach(key => {
                const partidas = snapFinal.val()[key];
                if (partidas && partidas.length) {
                    const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                    lista.push({ id: key, pontos: melhor.pontuacaoFinal || melhor.pontos || 0 });
                }
            });
        }
        lista.sort((a,b) => b.pontos - a.pontos);
        return lista;
    }

    function renderListaAlunosGerenciar() {
        if (!estadoAtual) return;
        const faseAtual = estadoAtual.fase;
        const participantes = estadoAtual.participantes?.[faseAtual] || {};
        const container = document.getElementById('lista-alunos-gerenciavel');
        if (!container) return;
        const ids = Object.keys(participantes);
        if (ids.length === 0) { container.innerHTML = '<p>📭 Nenhum aluno cadastrado.</p>'; return; }
        let html = '';
        for (let id of ids) {
            const aluno = participantes[id];
            html += `<div class="aluno-item"><div class="aluno-info"><strong>${window.escapeHtml(aluno.nome)}</strong> (${window.escapeHtml(aluno.turma)})<br><small>ID: ${id.substring(0,8)}...</small></div>
                    <div class="aluno-actions"><button class="btn-editar-aluno btn-warning" data-id="${id}" data-nome="${aluno.nome}" data-turma="${aluno.turma}">✏️ Editar</button>
                    <button class="btn-excluir-aluno btn-danger" data-id="${id}">🗑️ Excluir</button></div></div>`;
        }
        container.innerHTML = html;
        document.querySelectorAll('.btn-editar-aluno').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = btn.getAttribute('data-id');
                const novoNome = prompt("Novo nome:", btn.getAttribute('data-nome'));
                if (novoNome) {
                    const novaTurma = prompt("Nova turma:", btn.getAttribute('data-turma'));
                    if (novaTurma) await window.firebaseService.getParticipantesRef(faseAtual).child(id).update({ nome: novoNome, turma: novaTurma });
                    renderListaAlunosGerenciar();
                }
            });
        });
        document.querySelectorAll('.btn-excluir-aluno').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = btn.getAttribute('data-id');
                if (confirm("Excluir aluno?")) {
                    await window.firebaseService.removerParticipantes(faseAtual, id);
                    await window.firebaseService.removerResultados(faseAtual, id);
                    await window.firebaseService.removerResultadosTemp(faseAtual, id);
                    renderListaAlunosGerenciar();
                }
            });
        });
    }

    // =================================================================
    // SELECTS
    // =================================================================
    function popularSelectFasesTorcida() {
        const select = document.getElementById('select-fase-torcida');
        if (!select) return;
        let options = '';
        for (let i = 1; i <= window.TOTAL_FASES; i++) options += `<option value="${i}">Fase ${i}</option>`;
        select.innerHTML = options;
        if (estadoAtual) {
            select.value = estadoAtual.fase;
            faseTorcidaSelecionada = estadoAtual.fase;
        }
        select.removeEventListener('change', onSelectFaseTorcidaChange);
        select.addEventListener('change', onSelectFaseTorcidaChange);
    }
    function onSelectFaseTorcidaChange() {
        if (meuTipo !== 'projecao' || modoTorcida !== 'individual') return;
        const select = document.getElementById('select-fase-torcida');
        const fase = parseInt(select.value);
        if (!isNaN(fase) && fase >= 1 && fase <= window.TOTAL_FASES) {
            faseTorcidaSelecionada = fase;
            atualizarTorcidaIndividual();
        }
    }
    function popularSelectFases() {
        const select = document.getElementById('select-fase-ranking');
        if (!select) return;
        let options = '';
        for (let i = 1; i <= window.TOTAL_FASES; i++) options += `<option value="${i}">Fase ${i}</option>`;
        select.innerHTML = options;
        select.value = faseSelecionadaProf;
    }

    // =================================================================
    // UI PRINCIPAL
    // =================================================================
    function atualizarPosicaoAluno(novaPosicao) {
        const posSpan = document.getElementById('posicao-numero');
        if (!posSpan) return;
        if (novaPosicao !== posicaoAtualAluno) {
            posicaoAtualAluno = novaPosicao;
            posSpan.innerText = novaPosicao || '--';
            const indicador = document.getElementById('indicador-posicao');
            if (indicador) {
                indicador.classList.remove('atualizado');
                void indicador.offsetWidth;
                indicador.classList.add('atualizado');
            }
        }
    }

    function renderAluno() {
        if (!estadoAtual) return;
        const agora = Date.now();
        const encerrado = (estadoAtual.status === 'em_andamento' && agora >= estadoAtual.fim) || estadoAtual.status === 'finalizado';
        const liberado = estadoAtual.status === 'em_andamento' && !encerrado;
        document.getElementById('aluno-nome-display').innerText = alunoNome;
        document.getElementById('aluno-turma-display').innerText = alunoTurma;
        const modalidadeNome = window.MODALIDADE_CONFIG[estadoAtual.modalidade]?.nome || "Tabuada 2-5";
        document.getElementById('aluno-modalidade').innerText = modalidadeNome;
        const msgDiv = document.getElementById('msg-status-aluno');
        const btnJogar = document.getElementById('btn-iniciar-partida');

        if (estadoAtual.fase > 1 && !isClassificado(estadoAtual.fase, alunoId)) {
            msgDiv.innerText = "❌ Você NÃO foi classificado para esta fase.";
            btnJogar.classList.add('hidden');
            atualizarPosicaoAluno(null);
            if (alunoId) {
                window.achievementManager.renderizarMedalhas(alunoId, 'aluno-medalhas-container');
            }
            return;
        }

        if (!liberado) {
            msgDiv.innerText = estadoAtual.status === 'pausado' ? "⏸️ Fase pausada." : 
                              (estadoAtual.status === 'finalizado' ? "🏆 Competição finalizada!" : "⏳ Aguardando liberação...");
            btnJogar.classList.add('hidden');
            atualizarPosicaoAluno(null);
        } else if (encerrado) {
            msgDiv.innerText = "⏰ TEMPO ESGOTADO!";
            btnJogar.classList.add('hidden');
            if (!sessionStorage.getItem('modalExibido_' + estadoAtual.fase)) {
                sessionStorage.setItem('modalExibido_' + estadoAtual.fase, 'true');
                exibirResultadoFinalParaAluno();
            }
            obterRankingCompleto(estadoAtual.fase).then(ranking => {
                const pos = ranking.findIndex(r => r.id === alunoId) + 1;
                if (pos > 0) atualizarPosicaoAluno(pos);
            });
        } else {
            msgDiv.innerText = "✅ Fase liberada! Clique em JOGAR.";
            btnJogar.classList.remove('hidden');
            obterRankingCompleto(estadoAtual.fase).then(ranking => {
                const pos = ranking.findIndex(r => r.id === alunoId) + 1;
                if (pos > 0) atualizarPosicaoAluno(pos);
                else atualizarPosicaoAluno(null);
            });
        }
        const minhasPartidas = estadoAtual.resultados?.[estadoAtual.fase]?.[alunoId] || [];
        const melhor = minhasPartidas.length ? Math.max(...minhasPartidas.map(p => p.pontuacaoFinal || p.pontos || 0)) : 0;
        document.getElementById('aluno-melhor-score').innerText = melhor;
        let histHtml = '<ul style="list-style:none; padding:0;">';
        minhasPartidas.slice().reverse().forEach(p => {
            const bonusStr = p.bonusTotal ? ` (${getBonusIcon(p.bonusTotal)} +${p.bonusTotal})` : '';
            histHtml += `<li style="padding:4px 0;">🏆 Pontos: ${p.pontuacaoFinal || p.pontos || 0}${bonusStr} | Acertos: ${p.acertos}</li>`;
        });
        histHtml += '</ul>';
        document.getElementById('historico-aluno').innerHTML = histHtml;

        if (alunoId) {
            window.achievementManager.renderizarMedalhas(alunoId, 'aluno-medalhas-container');
        }

        if (estadoAtual.status === 'finalizado') renderPodioFinal('podium-aluno-container');
        else {
            const podiumAluno = document.getElementById('podium-aluno-container');
            if (podiumAluno) podiumAluno.classList.add('hidden');
        }
    }

    function atualizarExibicaoFase() {
        if (!estadoAtual) return;
        const faseAtual = estadoAtual.fase;
        const texto = `${faseAtual}/${window.TOTAL_FASES}`;
        const elementos = [
            document.getElementById('fase-progresso'),
            document.getElementById('prof-fase-info'),
            document.getElementById('aluno-fase-info'),
            document.getElementById('torcida-fase-info')
        ];
        elementos.forEach(el => { if (el) el.innerText = texto; });
        const tituloFase = document.getElementById('fase-atual-titulo');
        if (tituloFase) tituloFase.innerText = faseAtual;
    }

    function isClassificado(fase, alunoId) {
        if (fase <= 1) return true;
        const classificados = estadoAtual?.classificados?.[fase-1] || [];
        return classificados.includes(alunoId);
    }

    function atualizarUI() {
        if (!estadoAtual) return;
        const modalidadeNome = window.MODALIDADE_CONFIG[estadoAtual.modalidade]?.nome || "Tabuada 2-5";
        document.getElementById('modalidade-titulo').innerText = modalidadeNome;
        if (document.getElementById('torcida-modalidade')) document.getElementById('torcida-modalidade').innerText = modalidadeNome;
        document.getElementById('fase-atual-titulo').innerText = estadoAtual.fase;
        atualizarExibicaoFase();

        if (estadoAtual.status === 'em_andamento') {
            if (timerFase) clearInterval(timerFase);
            timerFase = setInterval(() => {
                const restante = Math.max(0, estadoAtual.fim - Date.now());
                if (restante <= 0 && estadoAtual.status === 'em_andamento') {
                    clearInterval(timerFase);
                    document.getElementById('timer-fase').innerText = "ENCERRADO";
                    if(document.getElementById('torcida-timer')) document.getElementById('torcida-timer').innerText = "ENCERRADO";
                    verificarTempoEsgotado();
                } else {
                    const min = Math.floor(restante / 60000);
                    const sec = Math.floor((restante % 60000) / 1000);
                    const timeStr = `${min}:${sec.toString().padStart(2,'0')}`;
                    document.getElementById('timer-fase').innerText = timeStr;
                    if(document.getElementById('torcida-timer')) document.getElementById('torcida-timer').innerText = timeStr;
                }
            }, 1000);
        } else if (estadoAtual.status === 'pausado') {
            if (timerFase) clearInterval(timerFase);
            const tempoPausado = estadoAtual.tempoRestantePausa || 0;
            const min = Math.floor(tempoPausado / 60000);
            const sec = Math.floor((tempoPausado % 60000) / 1000);
            const timeStr = `${min}:${sec.toString().padStart(2,'0')}`;
            document.getElementById('timer-fase').innerText = timeStr;
            if(document.getElementById('torcida-timer')) document.getElementById('torcida-timer').innerText = timeStr;
        } else {
            if (timerFase) clearInterval(timerFase);
            document.getElementById('timer-fase').innerText = estadoAtual.status === 'finalizado' ? "FIM" : "PAUSADO";
            if(document.getElementById('torcida-timer')) document.getElementById('torcida-timer').innerText = estadoAtual.status === 'finalizado' ? "FIM" : "PAUSADO";
        }
        const btnPararContinuar = document.getElementById('btn-continuar-parar-fase');
        if (btnPararContinuar) {
            if (estadoAtual.status === 'em_andamento') {
                btnPararContinuar.innerText = "⏹️ Parar Fase";
                btnPararContinuar.classList.remove('btn-success');
                btnPararContinuar.classList.add('btn-danger');
                btnPararContinuar.disabled = false;
                btnPararContinuar.onclick = () => pausarFase();
            } else if (estadoAtual.status === 'pausado') {
                btnPararContinuar.innerText = "▶️ Continuar Fase";
                btnPararContinuar.classList.remove('btn-danger');
                btnPararContinuar.classList.add('btn-success');
                btnPararContinuar.disabled = false;
                btnPararContinuar.onclick = () => continuarFase();
            } else {
                btnPararContinuar.disabled = true;
                btnPararContinuar.innerText = "⏹️ Parar Fase";
            }
        }
        if (meuTipo === 'professor' && professorAutenticado) {
            renderRankingGeral();
            if (estadoAtual.status === 'finalizado' && estadoAtual.fase === 5) renderPodioFinal('podium-container');
            else { const pd = document.getElementById('podium-container'); if(pd) pd.classList.add('hidden'); }
            renderListaAlunosGerenciar();
            if (document.getElementById('tab-ranking-turmas') && !document.getElementById('tab-ranking-turmas').classList.contains('hidden')) {
                renderRanking(null, 'ranking-turmas-container', 'turmas', false);
            }
            popularSelectFases();
            renderListaTurmas();
            const tabEstat = document.getElementById('tab-estatisticas');
            if (tabEstat && !tabEstat.classList.contains('hidden')) {
                renderizarGraficos();
            }
            const tabDash = document.getElementById('tab-dashboard');
            if (tabDash && !tabDash.classList.contains('hidden')) {
                renderDashboard();
            }
            const tabNotif = document.getElementById('tab-notificacoes');
            if (tabNotif && !tabNotif.classList.contains('hidden')) {
                renderPainelNotificacoes();
            }
            const tabAcumulado = document.getElementById('tab-ranking-acumulado');
            if (tabAcumulado && !tabAcumulado.classList.contains('hidden')) {
                renderRankingAcumulado('ranking-acumulado-container');
            }
            const tabBonus = document.getElementById('tab-bonus');
            if (tabBonus && !tabBonus.classList.contains('hidden')) {
                renderPainelBonus();
            }
        } else if (meuTipo === 'aluno') renderAluno();
        else if (meuTipo === 'projecao') {
            if (estadoAtual.status === 'finalizado' && estadoAtual.fase === 5) {
                renderPodioFinal('podium-torcida-container');
                if (modoTorcida === 'equipes') atualizarTorcidaEquipes();
                else {
                    const select = document.getElementById('select-fase-torcida');
                    if (select) { select.value = 5; faseTorcidaSelecionada = 5; }
                    atualizarTorcidaIndividual();
                }
            } else {
                const pt = document.getElementById('podium-torcida-container');
                if (pt) pt.classList.add('hidden');
                const select = document.getElementById('select-fase-torcida');
                if (select && estadoAtual) {
                    const faseAtual = estadoAtual.fase;
                    if (!atualizandoSeletorTorcida && parseInt(select.value) !== faseAtual) {
                        if (document.activeElement !== select) {
                            atualizandoSeletorTorcida = true;
                            select.value = faseAtual;
                            faseTorcidaSelecionada = faseAtual;
                            atualizandoSeletorTorcida = false;
                            if (modoTorcida === 'individual') atualizarTorcidaIndividual();
                        }
                    }
                }
                if (!intervaloTorcidaIndividual && !intervaloTorcidaEquipes) iniciarAtualizacaoTorcida();
            }
        }
    }

    // =================================================================
    // PAINEL DE BÔNUS (PROFESSOR)
    // =================================================================
    function renderPainelBonus() {
        const config = window.BONUS_CONFIG;
        if (!config) return;

        document.getElementById('bonus-geral-ativo').checked = config.ativo;
        document.getElementById('bonus-delta-ativo').checked = config.deltaAtivo;
        document.getElementById('bonus-recorde-fase-ativo').checked = config.recordeFaseAtivo;
        document.getElementById('bonus-recorde-global-ativo').checked = config.recordeGlobalAtivo;
        
        document.getElementById('bonus-delta-max').value = config.escalas.maximo;
        document.getElementById('bonus-delta-alto').value = config.escalas.alto;
        document.getElementById('bonus-delta-medio').value = config.escalas.medio;
        document.getElementById('bonus-delta-baixo').value = config.escalas.baixo;
        document.getElementById('bonus-delta-pessimo').value = config.escalas.pessimo;
        
        document.getElementById('min-partidas').value = config.minimoPartidas;
        document.getElementById('min-partidas-valor').innerText = config.minimoPartidas;
        document.getElementById('punicao-min-partidas').value = config.punicaoMinPartidas;
        
        document.getElementById('bonus-recorde-fase-valor').value = config.recordeFaseValor;
        document.getElementById('bonus-recorde-fase-unico').checked = config.recordeFaseUnico;
        document.getElementById('bonus-recorde-global-valor').value = config.recordeGlobalValor;

        document.getElementById('min-partidas').addEventListener('input', function() {
            document.getElementById('min-partidas-valor').innerText = this.value;
        });

        document.getElementById('btn-salvar-bonus-config').onclick = function() {
            config.ativo = document.getElementById('bonus-geral-ativo').checked;
            config.deltaAtivo = document.getElementById('bonus-delta-ativo').checked;
            config.recordeFaseAtivo = document.getElementById('bonus-recorde-fase-ativo').checked;
            config.recordeGlobalAtivo = document.getElementById('bonus-recorde-global-ativo').checked;
            
            config.escalas.maximo = parseInt(document.getElementById('bonus-delta-max').value) || 200;
            config.escalas.alto = parseInt(document.getElementById('bonus-delta-alto').value) || 100;
            config.escalas.medio = parseInt(document.getElementById('bonus-delta-medio').value) || 50;
            config.escalas.baixo = parseInt(document.getElementById('bonus-delta-baixo').value) || -100;
            config.escalas.pessimo = parseInt(document.getElementById('bonus-delta-pessimo').value) || -200;
            
            config.minimoPartidas = parseInt(document.getElementById('min-partidas').value) || 5;
            config.punicaoMinPartidas = parseInt(document.getElementById('punicao-min-partidas').value) || -100;
            
            config.recordeFaseValor = parseInt(document.getElementById('bonus-recorde-fase-valor').value) || 50;
            config.recordeFaseUnico = document.getElementById('bonus-recorde-fase-unico').checked;
            config.recordeGlobalValor = parseInt(document.getElementById('bonus-recorde-global-valor').value) || 50;

            config.salvar();
            window.toast('💾 Configurações de bônus salvas!');
            document.getElementById('bonus-config-status').innerText = '✅ Configurações salvas com sucesso!';
            renderRecordistas();
        };

        document.getElementById('btn-reset-bonus-config').onclick = function() {
            if (confirm('Resetar configurações de bônus para os valores padrão?')) {
                const padrao = {
                    minimoPartidas: 5,
                    ativo: true,
                    deltaAtivo: true,
                    recordeFaseAtivo: true,
                    recordeGlobalAtivo: true,
                    escalas: { maximo: 200, alto: 100, medio: 50, baixo: -100, pessimo: -200 },
                    punicaoMinPartidas: -100,
                    recordeFaseValor: 50,
                    recordeGlobalValor: 50,
                    recordeFaseUnico: true
                };
                Object.assign(config, padrao);
                config.salvar();
                renderPainelBonus();
                renderRecordistas();
                window.toast('🔄 Configurações resetadas para os padrões.');
                document.getElementById('bonus-config-status').innerText = '🔄 Configurações resetadas para os padrões.';
            }
        };

        document.getElementById('bonus-config-status').innerText = '📊 Configurações carregadas.';
        renderRecordistas();
    }

    // =================================================================
    // NOTIFICAÇÕES
    // =================================================================
    let sequenciaAcertos = 0;
    let sequenciaErros = 0;
    let recordeFaseAtual = 0;
    let recordeGeralAtual = 0;
    let notificacaoPendente = false;
    let ultimoTempoResposta = 0;

    function verificarNotificacoes(acertou, tempoResposta, pontosAtuais) {
        const config = window.NOTIFICATION_CONFIG;
        if (!config) return;

        if (acertou) {
            sequenciaAcertos++;
            sequenciaErros = 0;
        } else {
            sequenciaErros++;
            sequenciaAcertos = 0;
        }

        if (acertou) {
            if (sequenciaAcertos === 5 && config.notificacoes.seq5.ativo) {
                mostrarNotificacao('seq5');
            } else if (sequenciaAcertos === 10 && config.notificacoes.seq10.ativo) {
                mostrarNotificacao('seq10');
            } else if (sequenciaAcertos === 15 && config.notificacoes.seq15.ativo) {
                mostrarNotificacao('seq15');
            } else if (sequenciaAcertos === 20 && config.notificacoes.seq20.ativo) {
                mostrarNotificacao('seq20');
            }
        }

        if (!acertou) {
            if (sequenciaErros === 3 && config.notificacoes.erro3.ativo) {
                mostrarNotificacao('erro3');
            } else if (sequenciaErros === 5 && config.notificacoes.erro5.ativo) {
                mostrarNotificacao('erro5');
            }
        }

        const limiteRapido = config.notificacoes.rapido.limiteRapido || 1.5;
        if (acertou && tempoResposta < limiteRapido && config.notificacoes.rapido.ativo) {
            mostrarNotificacao('rapido', { tempo: tempoResposta });
        }

        const limiteRelampago = config.notificacoes.relampago.limiteRelampago || 1.0;
        if (acertou && tempoResposta < limiteRelampago && config.notificacoes.relampago.ativo) {
            mostrarNotificacao('relampago', { tempo: tempoResposta });
        }

        if (acertou && pontosAtuais > recordeFaseAtual && config.notificacoes.recordeFase.ativo) {
            recordeFaseAtual = pontosAtuais;
            mostrarNotificacao('recordeFase', { pontos: pontosAtuais });
        }

        if (acertou && pontosAtuais > recordeGeralAtual && config.notificacoes.recordeGeral.ativo) {
            recordeGeralAtual = pontosAtuais;
            mostrarNotificacao('recordeGeral', { pontos: pontosAtuais });
        }
    }

    function mostrarNotificacao(id, dados = {}) {
        if (notificacaoPendente) return;
        notificacaoPendente = true;
        window.NotificationManager.mostrar(id, dados);
        window._onNotificationEnd = function() {
            notificacaoPendente = false;
            if (window._proximaPerguntaPendente) {
                window._proximaPerguntaPendente();
                window._proximaPerguntaPendente = null;
            }
        };
    }

    // =================================================================
    // LÓGICA DO JOGO
    // =================================================================
    let animFrameId = null;

    function startTimer() {
        tempoRestantePergunta = 10;
        const barra = document.getElementById('progresso-tempo');
        if (timerPergunta) {
            clearInterval(timerPergunta);
            timerPergunta = null;
        }
        if (animFrameId) cancelAnimationFrame(animFrameId);
        let inicio = performance.now();

        function atualizarBarra(timestamp) {
            const decorrido = (timestamp - inicio) / 1000;
            tempoRestantePergunta = Math.max(0, 10 - decorrido);
            if (barra) {
                barra.style.width = (tempoRestantePergunta * 10) + '%';
                barra.setAttribute('aria-valuenow', tempoRestantePergunta * 10);
            }
            if (tempoRestantePergunta > 0) {
                animFrameId = requestAnimationFrame(atualizarBarra);
            } else {
                if (window.soundManager) window.soundManager.playTimeUp();
                responder(-1);
            }
        }
        animFrameId = requestAnimationFrame(atualizarBarra);
        if (timerPergunta) clearInterval(timerPergunta);
        timerPergunta = setInterval(() => {
            if (tempoRestantePergunta <= 0) {
                clearInterval(timerPergunta);
                timerPergunta = null;
            }
        }, 100);
    }

    function proxima() {
        if (perguntaIdx >= window.TOTAL_PERGUNTAS) { 
            finalizar(); 
            return; 
        }
        const p = perguntas[perguntaIdx];
        document.getElementById('pergunta').innerText = `${p.a} x ${p.b} = ?`;
        const btns = document.querySelectorAll('.opcao');
        p.opts.forEach((o, i) => { 
            btns[i].innerText = o; 
            btns[i].disabled = false; 
            btns[i].style.background = ''; 
            btns[i].style.transform = ''; 
        });
        document.getElementById('pergunta-num').innerText = perguntaIdx + 1;
        opcaoSelecionadaGamepad = -1;
        startTimer();
    }

    window.responder = async function(idx) {
        document.querySelectorAll('.opcao').forEach(btn => {
            btn.style.border = '';
            btn.style.boxShadow = '';
        });
        opcaoSelecionadaGamepad = -1;

        if (timerPergunta) {
            clearInterval(timerPergunta);
            timerPergunta = null;
        }
        if (animFrameId) {
            cancelAnimationFrame(animFrameId);
            animFrameId = null;
        }
        const tempoGasto = 10 - Math.max(0, tempoRestantePergunta);
        tempoTotalPartida += tempoGasto;
        ultimoTempoResposta = tempoGasto;

        const p = perguntas[perguntaIdx];
        const respCerta = p.a * p.b;
        const botoes = document.querySelectorAll('.opcao');
        let acertou = false;

        if (idx !== -1) {
            const resp = parseInt(botoes[idx].innerText);
            if (resp === respCerta) {
                acertou = true;
                acertosPartida++;
                const pontosGanhos = Math.round(100 * (Math.max(0, tempoRestantePergunta) / 10));
                pontosPartida += pontosGanhos;
                if (window.soundManager) window.soundManager.playCorrect();

                verificarNotificacoes(true, tempoGasto, pontosPartida);

                if (acertosPartida === 10 || acertosPartida === 20) {
                    if (window.confettiManager) {
                        window.confettiManager.fireHit();
                    }
                }
                if (acertosPartida === 20) {
                    const key = `recorde_${alunoId}_fase${estadoAtual.fase}`;
                    const recordeAnterior = parseInt(localStorage.getItem(key)) || 0;
                    if (acertosPartida > recordeAnterior) {
                        localStorage.setItem(key, acertosPartida);
                        if (window.confettiManager) {
                            window.confettiManager.fireRecord();
                        }
                    }
                }
            } else {
                acertou = false;
                if (window.soundManager) window.soundManager.playWrong();
                verificarNotificacoes(false, tempoGasto, pontosPartida);
            }
        }

        botoes.forEach((btn, i) => {
            const valor = parseInt(btn.innerText);
            if (valor === respCerta) {
                btn.style.background = '#27ae60';
                btn.style.borderColor = '#2ecc71';
                btn.style.transform = 'scale(1.05)';
            } else if (i === idx && idx !== -1 && !acertou) {
                btn.style.background = '#e74c3c';
                btn.style.borderColor = '#e74c3c';
                btn.style.transform = 'scale(0.95)';
            }
            btn.disabled = true;
        });

        const pontuacaoSpan = document.getElementById('pontuacao-acumulada');
        if (pontuacaoSpan) pontuacaoSpan.innerText = pontosPartida;

        perguntaIdx++;
        await atualizarPontuacaoParcial();

        if (notificacaoPendente) {
            window._proximaPerguntaPendente = function() {
                setTimeout(() => {
                    botoes.forEach(btn => {
                        btn.style.background = '';
                        btn.style.borderColor = '';
                        btn.style.transform = '';
                    });
                    proxima();
                }, 300);
            };
        } else {
            setTimeout(() => {
                botoes.forEach(btn => {
                    btn.style.background = '';
                    btn.style.borderColor = '';
                    btn.style.transform = '';
                });
                proxima();
            }, 600);
        }
    };

    async function atualizarPontuacaoParcial() {
        if (!alunoId || !estadoAtual) return;
        const faseAtual = estadoAtual.fase;
        const ref = window.firebaseService.getResultadosTempRef(faseAtual).child(alunoId);
        await ref.set({
            nome: alunoNome,
            turma: alunoTurma,
            pontos: pontosPartida,
            acertos: acertosPartida,
            tempo: tempoTotalPartida,
            perguntas: perguntaIdx,
            timestamp: Date.now()
        });
    }

    function exibirModalResultadosSimples(posicao, pontos, bonus = null) {
        let posEmoji = "";
        if (posicao === 1) posEmoji = "🥇";
        else if (posicao === 2) posEmoji = "🥈";
        else if (posicao === 3) posEmoji = "🥉";
        else posEmoji = "🏆";

        if (window.soundManager) window.soundManager.playFanfare();

        let bonusHtml = '';
        if (bonus && bonus.bonusTotal !== 0) {
            const icon = bonus.bonusTotal > 0 ? '🟢' : '🔴';
            const cor = bonus.bonusTotal > 0 ? 'var(--text-success)' : 'var(--text-danger)';
            bonusHtml = `
                <hr style="border-color: var(--glass-border); margin: 10px 0;">
                <div style="font-size: 18px;">
                    <div>📊 Bônus de Consistência: <span style="color: ${cor};">${icon} ${bonus.bonusConsistencia || 0}</span></div>
                    <div>🏁 Melhor Volta: <span style="color: var(--text-highlight);">${bonus.bonusRecordeFase > 0 ? '✅ +' + bonus.bonusRecordeFase : '❌'}</span></div>
                    ${bonus.bonusRecordeGlobal !== undefined ? `<div>🌍 Recorde Global: <span style="color: var(--text-highlight);">${bonus.bonusRecordeGlobal > 0 ? '✅ +' + bonus.bonusRecordeGlobal : '❌'}</span></div>` : ''}
                    <div style="font-size: 20px; font-weight: bold; margin-top: 5px;">Total Bônus: ${bonus.bonusTotal}</div>
                    <div style="font-size: 24px; font-weight: bold; color: var(--text-highlight);">🏆 Pontuação Final: ${pontos + bonus.bonusTotal}</div>
                </div>
            `;
        }

        let htmlModal = `
            <div class="modal-resultados" id="modal-pos-jogo" role="dialog" aria-modal="true" aria-labelledby="modal-pos-jogo-title">
                <h2 id="modal-pos-jogo-title">🏁 RESULTADO DA PARTIDA</h2>
                <div style="font-size: 48px; margin: 10px 0;" aria-hidden="true">${posEmoji}</div>
                <div style="font-size: 28px; font-weight: bold;">${posicao}º lugar</div>
                <hr style="border-color: var(--glass-border); margin: 15px 0;">
                <div style="font-size: 24px; font-weight: bold;">⭐ ${pontos} pts</div>
                <div>✅ Acertos: ${acertosPartida}/20</div>
                <div>⏱️ Tempo médio: ${(tempoTotalPartida / 20).toFixed(1)} s/pergunta</div>
                ${bonusHtml}
                <div style="margin-top: 20px;">
                    <button class="fechar" id="btn-fechar-modal">Fechar</button>
                    ${estadoAtual?.status === 'em_andamento' && Date.now() < estadoAtual.fim ? '<button class="jogar-novamente" id="btn-jogar-novamente">🔄 Tentar melhorar</button>' : ''}
                </div>
            </div>`;
        const modalExistente = document.getElementById('modal-pos-jogo');
        if (modalExistente) modalExistente.remove();
        document.body.insertAdjacentHTML('beforeend', htmlModal);
        document.getElementById('btn-fechar-modal')?.addEventListener('click', () => {
            document.getElementById('modal-pos-jogo')?.remove();
        });
        const btnNovamente = document.getElementById('btn-jogar-novamente');
        if (btnNovamente) {
            btnNovamente.addEventListener('click', () => {
                document.getElementById('modal-pos-jogo')?.remove();
                iniciarNovaPartida();
            });
        }
        setTimeout(() => document.getElementById('btn-fechar-modal')?.focus(), 100);
    }

    async function iniciarNovaPartida() {
        if (jogoAtivo) return;
        if (estadoAtual.status !== 'em_andamento') { window.toast("Fase inativa!"); return; }
        if (Date.now() >= estadoAtual.fim) { window.toast("Tempo esgotado!"); return; }
        if (estadoAtual.fase > 1 && !isClassificado(estadoAtual.fase, alunoId)) {
            window.toast("❌ Não classificado para esta fase!");
            return;
        }
        if (window.soundManager) window.soundManager.playGameStart();

        sequenciaAcertos = 0;
        sequenciaErros = 0;
        notificacaoPendente = false;
        recordeFaseAtual = 0;
        recordeGeralAtual = 0;

        perguntas = obterPerguntas(estadoAtual.modalidade);
        perguntaIdx = 0; pontosPartida = 0; acertosPartida = 0; tempoTotalPartida = 0;
        document.getElementById('pontuacao-acumulada').innerText = "0";
        jogoAtivo = true;
        document.getElementById('jogo-area').classList.remove('hidden');
        document.getElementById('aguardando-aluno').classList.add('hidden');
        proxima();
    }

    async function finalizar() {
        jogoAtivo = false;
        document.getElementById('jogo-area').classList.add('hidden');
        document.getElementById('aguardando-aluno').classList.remove('hidden');

        const faseAtual = estadoAtual.fase;
        const refResultado = window.firebaseService.getResultadosRef(faseAtual).child(alunoId);

        const partidasExistentes = estadoAtual.resultados?.[faseAtual]?.[alunoId] || [];
        const todasPartidas = [...partidasExistentes, { pontos: pontosPartida, acertos: acertosPartida, tempo: tempoTotalPartida }];
        
        const delta = window.BonusCalculator.calcularDelta(todasPartidas);
        const bonusConsistencia = window.BonusCalculator.calcularBonusConsistencia(todasPartidas);

        const bonusRecordeFase = 0;
        const bonusRecordeGlobal = 0;
        const bonusTotal = (bonusConsistencia || 0) + bonusRecordeFase + bonusRecordeGlobal;
        const pontuacaoFinal = pontosPartida + bonusTotal;

        const dadosPartida = {
            pontos: pontosPartida,
            acertos: acertosPartida,
            tempo: tempoTotalPartida,
            timestamp: Date.now(),
            delta: delta || 0,
            bonusConsistencia: bonusConsistencia || 0,
            bonusRecordeFase: bonusRecordeFase,
            bonusRecordeGlobal: bonusRecordeGlobal,
            bonusTotal: bonusTotal,
            pontuacaoFinal: pontuacaoFinal
        };

        if (window.SyncService && window.SyncService.isOnline()) {
            try {
                await refResultado.transaction((currentData) => {
                    const lista = currentData || [];
                    lista.push(dadosPartida);
                    return lista;
                });
                console.log('[Partida] Salva no Firebase com sucesso.');
                
                await window.firebaseService.getCopaRef().child('acumulado').child(alunoId).transaction((current) => {
                    return (current || 0) + pontuacaoFinal;
                });
                
            } catch (error) {
                console.warn('[Partida] Falha ao salvar no Firebase, salvando offline:', error);
                window.SyncService.addOfflinePartida(alunoId, faseAtual, dadosPartida);
            }
        } else {
            console.log('[Partida] Offline, salvando partida localmente.');
            window.SyncService.addOfflinePartida(alunoId, faseAtual, dadosPartida);
        }

        await window.firebaseService.removerResultadosTemp(faseAtual, alunoId);

        let posicao = 0;
        if (window.SyncService && window.SyncService.isOnline()) {
            const snapRanking = await window.firebaseService.getResultadosRef(faseAtual).once('value');
            let rankingPosicoes = [];
            if (snapRanking.val()) {
                Object.keys(snapRanking.val()).forEach(key => {
                    const partidas = snapRanking.val()[key];
                    if (partidas && partidas.length) {
                        const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                        rankingPosicoes.push({ id: key, pontos: melhor.pontuacaoFinal || melhor.pontos || 0 });
                    }
                });
            }
            rankingPosicoes.sort((a,b) => b.pontos - a.pontos);
            posicao = rankingPosicoes.findIndex(p => p.id === alunoId) + 1;
        } else {
            posicao = 0;
        }

        if (alunoId) {
            const minhasPartidas = estadoAtual.resultados?.[faseAtual]?.[alunoId] || [];
            const partidasAtualizadas = [...minhasPartidas, { acertos: acertosPartida, tempo: tempoTotalPartida }];
            const dadosAluno = {
                totalPartidas: partidasAtualizadas.length,
                melhorAcertos: Math.max(...partidasAtualizadas.map(p => p.acertos)),
                classificado: false,
                faseMaxima: estadoAtual.fase,
                campeao: false,
                melhorTempoTotal: Math.min(...partidasAtualizadas.map(p => p.tempo))
            };
            window.achievementManager.verificarConquistas(alunoId, dadosAluno);
        }

        const bonusInfo = {
            bonusConsistencia: bonusConsistencia || 0,
            bonusRecordeFase: 0,
            bonusRecordeGlobal: 0,
            bonusTotal: bonusTotal
        };

        if (posicao > 0) {
            atualizarPosicaoAluno(posicao);
            exibirModalResultadosSimples(posicao, pontosPartida, bonusInfo);
        } else {
            window.toast('📶 Partida salva. A posição será atualizada quando a conexão for restabelecida.');
            exibirModalResultadosSimples('?', pontosPartida, bonusInfo);
            renderAluno();
        }
    }

    // =================================================================
    // GAMEPAD
    // =================================================================
    let opcaoSelecionadaGamepad = -1;

    function configurarGamepad() {
        window._gamepadCallbacks = {
            onButtonPress: function(index, gp) {
                const confirmar = window.GamepadManager.BOTOES.CONFIRMAR;
                const cancelar = window.GamepadManager.BOTOES.CANCELAR;
                const start = window.GamepadManager.BOTOES.START;
                const back = window.GamepadManager.BOTOES.BACK;
                const dpadCima = window.GamepadManager.BOTOES.DPAD_CIMA;
                const dpadBaixo = window.GamepadManager.BOTOES.DPAD_BAIXO;
                const dpadEsquerda = window.GamepadManager.BOTOES.DPAD_ESQUERDA;
                const dpadDireita = window.GamepadManager.BOTOES.DPAD_DIREITA;

                if (meuTipo === 'aluno' && !jogoAtivo) {
                    const btnJogar = document.getElementById('btn-iniciar-partida');
                    if (btnJogar && !btnJogar.classList.contains('hidden')) {
                        if (index === confirmar || index === start) {
                            btnJogar.click();
                            return;
                        }
                    }
                }

                if (jogoAtivo && document.getElementById('jogo-area') && !document.getElementById('jogo-area').classList.contains('hidden')) {
                    const opcoes = document.querySelectorAll('.opcao:not([disabled])');
                    if (opcoes.length === 0) return;

                    if (index === dpadDireita || index === dpadBaixo) {
                        opcaoSelecionadaGamepad = (opcaoSelecionadaGamepad + 1) % opcoes.length;
                        destacarOpcaoGamepad(opcaoSelecionadaGamepad);
                    } else if (index === dpadEsquerda || index === dpadCima) {
                        opcaoSelecionadaGamepad = (opcaoSelecionadaGamepad - 1 + opcoes.length) % opcoes.length;
                        destacarOpcaoGamepad(opcaoSelecionadaGamepad);
                    }

                    if (index === confirmar && opcaoSelecionadaGamepad >= 0 && opcaoSelecionadaGamepad < opcoes.length) {
                        const btn = opcoes[opcaoSelecionadaGamepad];
                        if (!btn.disabled) {
                            btn.click();
                        }
                    }

                    if (index === back) {
                        const sairBtn = document.getElementById('btn-sair-aluno');
                        if (sairBtn) sairBtn.click();
                    }
                }

                if (index === cancelar || index === back) {
                    const modalPerfil = document.getElementById('modal-perfil-aluno');
                    if (modalPerfil && !modalPerfil.classList.contains('hidden')) {
                        fecharPerfilAluno();
                    }
                    const modalLogin = document.getElementById('login-modal');
                    if (modalLogin && !modalLogin.classList.contains('hidden')) {
                        esconderModalLogin();
                    }
                }
            },
            onAxisMove: function(axis, value, gp) {
                if (axis === 0 && jogoAtivo) {
                    const opcoes = document.querySelectorAll('.opcao:not([disabled])');
                    if (opcoes.length === 0) return;
                    if (value > 0.5) {
                        opcaoSelecionadaGamepad = (opcaoSelecionadaGamepad + 1) % opcoes.length;
                        destacarOpcaoGamepad(opcaoSelecionadaGamepad);
                    } else if (value < -0.5) {
                        opcaoSelecionadaGamepad = (opcaoSelecionadaGamepad - 1 + opcoes.length) % opcoes.length;
                        destacarOpcaoGamepad(opcaoSelecionadaGamepad);
                    }
                }
            }
        };

        window.GamepadManager.on('onConnect', function() {
            document.getElementById('gamepad-indicator').style.display = 'flex';
        });
        window.GamepadManager.on('onDisconnect', function() {
            document.getElementById('gamepad-indicator').style.display = 'none';
        });
    }

    function destacarOpcaoGamepad(index) {
        const opcoes = document.querySelectorAll('.opcao:not([disabled])');
        opcoes.forEach((btn, i) => {
            if (i === index) {
                btn.style.border = '3px solid #f39c12';
                btn.style.boxShadow = '0 0 20px rgba(243, 156, 18, 0.5)';
            } else {
                btn.style.border = '';
                btn.style.boxShadow = '';
            }
        });
    }

    // =================================================================
    // GRÁFICOS
    // =================================================================
    let chartTurmas = null, chartDistribuicao = null, chartEvolucao = null;

    function gerarDadosTurmas() {
        if (!estadoAtual) return null;
        const todasFases = estadoAtual.resultados || {};
        const participantes = estadoAtual.participantes || {};
        const turmasMap = new Map();
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const resultadosFase = todasFases[fase] || {};
            const participantesFase = participantes[fase] || {};
            for (let id in resultadosFase) {
                const partidas = resultadosFase[id];
                if (!partidas || partidas.length === 0) continue;
                const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                let turma = participantesFase[id]?.turma;
                if (!turma && fase > 1 && participantes[fase-1]?.[id]) turma = participantes[fase-1][id].turma;
                if (!turma) turma = "?";
                if (!turmasMap.has(turma)) {
                    turmasMap.set(turma, { soma: 0, count: 0 });
                }
                turmasMap.get(turma).soma += (melhor.pontuacaoFinal || melhor.pontos || 0);
                turmasMap.get(turma).count++;
            }
        }
        const labels = [], data = [];
        turmasMap.forEach((val, key) => {
            labels.push(key);
            data.push(parseFloat((val.soma / val.count).toFixed(1)));
        });
        return { labels, data };
    }

    function gerarDadosDistribuicao() {
        if (!estadoAtual) return null;
        const todasFases = estadoAtual.resultados || {};
        const participantes = estadoAtual.participantes || {};
        const classificados = estadoAtual.classificados || {};
        const totalAlunos = new Set();
        const eliminados = new Set();
        for (let fase = 1; fase <= window.TOTAL_FASES; fase++) {
            const participantesFase = participantes[fase] || {};
            Object.keys(participantesFase).forEach(id => totalAlunos.add(id));
            const classificadosFase = classificados[fase] || [];
            if (fase < window.TOTAL_FASES) {
                classificadosFase.forEach(id => {
                    if (totalAlunos.has(id)) eliminados.delete(id);
                });
                const participantesFaseIds = Object.keys(participantesFase);
                participantesFaseIds.forEach(id => {
                    if (!classificadosFase.includes(id)) {
                        eliminados.add(id);
                    }
                });
            }
        }
        const finalistas = new Set();
        const classificadosFase5 = classificados[5] || [];
        classificadosFase5.forEach(id => finalistas.add(id));
        const classificadosSet = new Set([...classificadosFase5]);
        const eliminadosCount = [...eliminados].filter(id => !classificadosSet.has(id)).length;
        const classificadosCount = classificadosSet.size;
        return {
            labels: ['Classificados (Finalistas)', 'Eliminados'],
            data: [classificadosCount, eliminadosCount]
        };
    }

    function gerarDadosEvolucao() {
        if (!estadoAtual) return null;
        const todasFases = estadoAtual.resultados || {};
        const participantes = estadoAtual.participantes || {};
        let ultimaFase = estadoAtual.fase;
        let melhores = [];
        for (let fase = ultimaFase; fase >= 1; fase--) {
            const resultadosFase = todasFases[fase] || {};
            const participantesFase = participantes[fase] || {};
            let lista = [];
            for (let id in resultadosFase) {
                const partidas = resultadosFase[id];
                if (!partidas || partidas.length === 0) continue;
                const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                lista.push({ id, pontos: melhor.pontuacaoFinal || melhor.pontos || 0, nome: participantesFase[id]?.nome || "Anônimo" });
            }
            lista.sort((a,b) => b.pontos - a.pontos);
            melhores = lista.slice(0, 5);
            if (melhores.length > 0) break;
        }
        if (melhores.length === 0) return null;

        const datasets = melhores.map((aluno, idx) => {
            const pontosPorFase = [];
            for (let fase = 1; fase <= ultimaFase; fase++) {
                const resultadosFase = todasFases[fase] || {};
                const partidas = resultadosFase[aluno.id] || [];
                if (partidas.length > 0) {
                    const melhor = partidas.sort((a,b) => (b.pontuacaoFinal || b.pontos || 0) - (a.pontuacaoFinal || a.pontos || 0))[0];
                    pontosPorFase.push(melhor.pontuacaoFinal || melhor.pontos || 0);
                } else {
                    pontosPorFase.push(null);
                }
            }
            const data = pontosPorFase.map(p => p || 0);
            return {
                label: `Top ${idx+1}: ${aluno.nome}`,
                data: data,
                borderColor: ['#e74c3c', '#f39c12', '#2ecc71', '#3498db', '#9b59b6'][idx % 5],
                backgroundColor: ['#e74c3c', '#f39c12', '#2ecc71', '#3498db', '#9b59b6'][idx % 5] + '33',
                borderWidth: 2,
                fill: true,
                tension: 0.3
            };
        });
        const labels = Array.from({ length: ultimaFase }, (_, i) => `Fase ${i+1}`);
        return { labels, datasets };
    }

    function renderizarGraficos() {
        if (meuTipo !== 'professor' || !professorAutenticado) return;
        const dadosTurmas = gerarDadosTurmas();
        if (dadosTurmas && dadosTurmas.labels.length > 0) {
            const ctx = document.getElementById('chart-turmas').getContext('2d');
            if (chartTurmas) chartTurmas.destroy();
            chartTurmas = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: dadosTurmas.labels,
                    datasets: [{
                        label: 'Média de Pontos',
                        data: dadosTurmas.data,
                        backgroundColor: ['#3498db', '#2ecc71', '#e74c3c', '#f39c12', '#9b59b6', '#1abc9c', '#e67e22', '#34495e'],
                        borderColor: '#fff',
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    plugins: {
                        legend: { display: false }
                    },
                    scales: {
                        y: { beginAtZero: true }
                    }
                }
            });
        }

        const dadosDist = gerarDadosDistribuicao();
        if (dadosDist && dadosDist.data.some(v => v > 0)) {
            const ctx2 = document.getElementById('chart-distribuicao').getContext('2d');
            if (chartDistribuicao) chartDistribuicao.destroy();
            chartDistribuicao = new Chart(ctx2, {
                type: 'pie',
                data: {
                    labels: dadosDist.labels,
                    datasets: [{
                        data: dadosDist.data,
                        backgroundColor: ['#2ecc71', '#e74c3c'],
                        borderColor: '#fff',
                        borderWidth: 2
                    }]
                },
                options: {
                    responsive: true,
                    plugins: {
                        legend: { position: 'bottom' }
                    }
                }
            });
        }

        const dadosEvol = gerarDadosEvolucao();
        if (dadosEvol && dadosEvol.datasets.length > 0) {
            const ctx3 = document.getElementById('chart-evolucao').getContext('2d');
            if (chartEvolucao) chartEvolucao.destroy();
            chartEvolucao = new Chart(ctx3, {
                type: 'line',
                data: {
                    labels: dadosEvol.labels,
                    datasets: dadosEvol.datasets
                },
                options: {
                    responsive: true,
                    plugins: {
                        legend: { position: 'top' }
                    },
                    scales: {
                        y: { beginAtZero: true }
                    }
                }
            });
        }
    }

    // =================================================================
    // INICIALIZAÇÃO
    // =================================================================
    async function init() {
        try {
            await carregarIntervalos();
            await carregarTurmas();
        } catch (e) {
            console.error('Erro ao carregar dados iniciais:', e);
            window.toast('Erro ao carregar dados. Recarregue a página.');
        }

        // Exibir versão do app
        document.getElementById('app-version-display').innerText = APP_VERSION;

        // Botão de verificar atualizações
        document.getElementById('btn-verificar-atualizacao')?.addEventListener('click', function() {
            this.disabled = true;
            this.innerText = '⏳ Verificando...';
            verificarAtualizacao(true).finally(() => {
                this.disabled = false;
                this.innerText = '🔄 Verificar Atualizações';
            });
        });

        // --- LISTENER DE AUTENTICAÇÃO ---
        listenerAuth = window.authService.onAuthStateChanged((user) => {
            if (user) {
                professorAutenticado = true;
                meuTipo = 'professor';
                document.querySelectorAll('.card').forEach(c => c.classList.add('hidden'));
                document.getElementById('painel-professor').classList.remove('hidden');
                document.getElementById('online-stats').classList.remove('hidden');
                if (!listenerCopa) iniciarListeners();
                iniciarAtualizacaoProfessor();
                atualizarUI();
                window.toast('🔓 Logado como professor.');
            } else {
                if (professorAutenticado) {
                    professorAutenticado = false;
                    meuTipo = null;
                    document.querySelectorAll('.card').forEach(c => c.classList.add('hidden'));
                    document.getElementById('online-stats').classList.add('hidden');
                    document.getElementById('painel-professor').classList.add('hidden');
                    window.toast('🔒 Logout realizado.');
                }
            }
        });

        // --- EVENTOS DAS ABAS ---
        document.querySelectorAll('.tab-btn[role="tab"]').forEach(btn => {
            btn.addEventListener('click', function(e) {
                document.querySelectorAll('.tab-btn[role="tab"]').forEach(b => {
                    b.classList.remove('active');
                    b.setAttribute('aria-selected', 'false');
                });
                this.classList.add('active');
                this.setAttribute('aria-selected', 'true');
                document.querySelectorAll('.tab-content').forEach(content => content.classList.add('hidden'));
                const tabId = this.getAttribute('data-tab');
                const target = document.getElementById(`tab-${tabId}`);
                if (target) {
                    target.classList.remove('hidden');
                    if (tabId === 'estatisticas') {
                        setTimeout(() => renderizarGraficos(), 300);
                    }
                    if (tabId === 'ranking-geral') renderRankingGeral();
                    if (tabId === 'ranking-fase') { atualizarRankingProfessor(); popularSelectFases(); }
                    if (tabId === 'ranking-turmas') renderRanking(null, 'ranking-turmas-container', 'turmas', false);
                    if (tabId === 'gerenciar-alunos') renderListaAlunosGerenciar();
                    if (tabId === 'gerenciar-turmas') renderListaTurmas();
                    if (tabId === 'dashboard') renderDashboard();
                    if (tabId === 'notificacoes') renderPainelNotificacoes();
                    if (tabId === 'ranking-acumulado') renderRankingAcumulado('ranking-acumulado-container');
                    if (tabId === 'bonus') renderPainelBonus();
                }
            });
        });

        // --- BOTÃO ALTERNAR RANKING NA TORCIDA ---
        document.getElementById('btn-alternar-ranking-torcida')?.addEventListener('click', function() {
            torcidaModoAcumulado = !torcidaModoAcumulado;
            this.textContent = torcidaModoAcumulado ? '🔄 Ver Fase' : '🔄 Ver Acumulado';
            const infoSpan = document.getElementById('fase-torcida-info');
            if (infoSpan) {
                infoSpan.innerText = torcidaModoAcumulado ? '(Acumulado)' : (faseTorcidaSelecionada === estadoAtual.fase ? '(Fase atual)' : '(Fase anterior)');
            }
            if (modoTorcida === 'individual') {
                atualizarTorcidaIndividual();
            }
        });

        // --- CONFIGURAÇÃO DO GAMEPAD ---
        configurarGamepad();

        // --- PERFIL DO ALUNO ---
        document.getElementById('btn-meu-perfil')?.addEventListener('click', abrirPerfilAluno);
        document.getElementById('btn-fechar-perfil')?.addEventListener('click', fecharPerfilAluno);

        // --- OUTROS EVENTOS ---
        document.getElementById('btn-atualizar-intervalo-individual')?.addEventListener('click', () => {
            let val = parseInt(document.getElementById('intervalo-individual').value);
            if (val >= 1) atualizarIntervaloIndividual(val);
            else window.toast("Valor inválido");
        });
        document.getElementById('btn-atualizar-intervalo-equipes')?.addEventListener('click', () => {
            let val = parseInt(document.getElementById('intervalo-equipes').value);
            if (val >= 1) atualizarIntervaloEquipes(val);
            else window.toast("Valor inválido");
        });
        document.getElementById('btn-atualizar-ranking-turmas')?.addEventListener('click', () => {
            renderRanking(null, 'ranking-turmas-container', 'turmas', false);
        });

        document.getElementById('btn-export-csv')?.addEventListener('click', exportarCSV);
        document.getElementById('btn-export-pdf')?.addEventListener('click', exportarPDF);
        document.getElementById('btn-atualizar-estatisticas')?.addEventListener('click', renderizarGraficos);
        document.getElementById('btn-dashboard-atualizar')?.addEventListener('click', renderDashboard);

        const btnIndiv = document.getElementById('btn-modo-individual');
        const btnEquipes = document.getElementById('btn-modo-equipes');
        if (btnIndiv && btnEquipes) {
            btnIndiv.onclick = () => {
                modoTorcida = 'individual';
                btnIndiv.classList.add('ativo');
                btnEquipes.classList.remove('ativo');
                atualizarTorcidaIndividual();
            };
            btnEquipes.onclick = () => {
                modoTorcida = 'equipes';
                btnEquipes.classList.add('ativo');
                btnIndiv.classList.remove('ativo');
                atualizarTorcidaEquipes();
            };
        }

        const debounceDelay = 300;
        const btnIniciarFase = document.getElementById('btn-iniciar-fase');
        const btnAvancarFase = document.getElementById('btn-avancar-fase');
        const btnResetFase = document.getElementById('btn-reset-fase');
        const btnResetTotal = document.getElementById('btn-reset-total');
        const btnAplicarModalidade = document.getElementById('btn-aplicar-modalidade');

        if (btnIniciarFase) {
            btnIniciarFase.addEventListener('click', window.debounce(() => {
                let duracao = estadoAtual.tempoFase||12;
                let fim = Date.now() + duracao*60000;
                window.firebaseService.updateCopa({ status:'em_andamento', fim, tempoRestantePausa: null });
                tempoEsgotadoProcessado = false;
            }, debounceDelay));
        }
        if (btnAvancarFase) {
            btnAvancarFase.addEventListener('click', window.debounce(async () => {
                if (confirm("Finalizar fase?")) await avancarFase();
            }, debounceDelay));
        }
        if (btnResetFase) {
            btnResetFase.addEventListener('click', window.debounce(async () => { await resetarFase(); }, debounceDelay));
        }
        if (btnResetTotal) {
            btnResetTotal.addEventListener('click', window.debounce(() => {
                if (confirm("Reset total?")) {
                    window.firebaseService.setCopa({ fase:1, status:'aguardando', tempoFase:12, fim:0, modalidade: estadoAtual?.modalidade || "2-5", resultados:{}, participantes:{}, classificados:{}, recordeFase:{}, recordeGlobal:{} });
                    window.firebaseService.getOnlineRef().remove();
                    location.reload();
                }
            }, debounceDelay));
        }
        if (btnAplicarModalidade) {
            btnAplicarModalidade.addEventListener('click', window.debounce(async () => {
                const novaModalidade = document.getElementById('select-modalidade').value;
                if (novaModalidade === estadoAtual.modalidade) { window.toast("Já está nesta modalidade."); return; }
                if (confirm(`⚠️ Mudar para ${window.MODALIDADE_CONFIG[novaModalidade].nome} irá REINICIAR toda a competição. Continuar?`)) {
                    await window.firebaseService.setCopa({ fase: 1, status: 'aguardando', tempoFase: 12, fim: 0, modalidade: novaModalidade, resultados: {}, participantes: {}, classificados: {}, recordeFase: {}, recordeGlobal: {} });
                    await window.firebaseService.getOnlineRef().remove();
                    window.toast(`Modalidade alterada. Competição reiniciada.`);
                    setTimeout(() => location.reload(), 1500);
                }
            }, debounceDelay));
        }

        document.getElementById('btn-salvar-tempo')?.addEventListener('click', () => {
            let t = parseInt(document.getElementById('input-tempo-fase').value);
            if (t > 0) window.firebaseService.getCopaRef().child('tempoFase').set(t);
        });

        // --- BOTÃO PROFESSOR ---
        document.getElementById('btn-professor')?.addEventListener('click', () => {
            if (professorAutenticado) {
                document.querySelectorAll('.card').forEach(c => c.classList.add('hidden'));
                document.getElementById('painel-professor').classList.remove('hidden');
                document.getElementById('online-stats').classList.remove('hidden');
                atualizarUI();
                iniciarAtualizacaoProfessor();
            } else {
                mostrarModalLogin();
            }
        });

        document.getElementById('btn-login')?.addEventListener('click', realizarLogin);
        document.getElementById('login-senha')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') realizarLogin();
        });
        document.getElementById('login-email')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') document.getElementById('login-senha').focus();
        });
        document.getElementById('btn-login-cancelar')?.addEventListener('click', esconderModalLogin);
        document.getElementById('btn-logout')?.addEventListener('click', realizarLogout);

        // --- ALUNO ---
        document.getElementById('btn-aluno')?.addEventListener('click', async () => {
            if (!estadoAtual || estadoAtual.status !== 'em_andamento' || Date.now() >= estadoAtual.fim) {
                window.toast("⏳ A fase não foi iniciada ou já terminou.");
                return;
            }
            const nome = prompt("Seu nome completo:"); if (!nome) return;
            alunoNome = nome.trim();
            const turmas = await carregarTurmas();
            if (turmas.length === 0) { window.toast("Nenhuma turma cadastrada. Aguarde o professor."); return; }
            const modalDiv = document.createElement('div');
            modalDiv.className = 'modal-turma';
            modalDiv.setAttribute('role', 'dialog');
            modalDiv.setAttribute('aria-modal', 'true');
            modalDiv.setAttribute('aria-labelledby', 'modal-turma-title');
            modalDiv.innerHTML = `<h3 id="modal-turma-title">Selecione sua turma</h3><label for="select-turma-aluno" class="sr-only">Turma</label><select id="select-turma-aluno">${turmas.map(t => `<option value="${window.escapeHtml(t)}">${window.escapeHtml(t)}</option>`).join('')}</select><div><button id="btn-confirmar-turma" class="btn-success">Confirmar</button><button id="btn-cancelar-turma" class="btn-danger">Cancelar</button></div>`;
            document.body.appendChild(modalDiv);
            const confirmar = () => {
                const select = document.getElementById('select-turma-aluno');
                if (select) {
                    alunoTurma = select.value;
                    modalDiv.remove();
                    finalizarLoginAluno();
                }
            };
            const cancelar = () => modalDiv.remove();
            document.getElementById('btn-confirmar-turma')?.addEventListener('click', confirmar);
            document.getElementById('btn-cancelar-turma')?.addEventListener('click', cancelar);
            setTimeout(() => document.getElementById('select-turma-aluno')?.focus(), 100);

            const finalizarLoginAluno = async () => {
                alunoId = btoa(alunoNome.toLowerCase() + "|" + alunoTurma).slice(0,16);
                if (estadoAtual && estadoAtual.fase > 1 && !isClassificado(estadoAtual.fase, alunoId)) {
                    alert("❌ Você NÃO foi classificado para esta fase.");
                    return;
                }
                const participantesAtual = estadoAtual.participantes?.[estadoAtual.fase] || {};
                if (!participantesAtual[alunoId] && estadoAtual.fase > 1 && estadoAtual.participantes?.[estadoAtual.fase-1]?.[alunoId]) {
                    await window.firebaseService.getParticipantesRef(estadoAtual.fase).child(alunoId).set(estadoAtual.participantes[estadoAtual.fase-1][alunoId]);
                }
                meuTipo = 'aluno';
                document.querySelectorAll('.card').forEach(c => c.classList.add('hidden'));
                document.getElementById('tela-aluno').classList.remove('hidden');
                document.getElementById('online-stats').classList.remove('hidden');
                await window.firebaseService.getParticipantesRef(estadoAtual.fase).child(alunoId).set({ nome: alunoNome, turma: alunoTurma });
                window.firebaseService.setPresence(alunoId, { nome: alunoNome, turma: alunoTurma });
                renderAluno();
            };
        });

        document.getElementById('btn-iniciar-partida')?.addEventListener('click', iniciarNovaPartida);

        // --- TORCIDA ---
        document.getElementById('btn-projecao')?.addEventListener('click', () => {
            torcidaId = 'torcida_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
            window.firebaseService.setPresence(torcidaId, { tipo: 'torcida', timestamp: Date.now() });
            sessionStorage.setItem('torcidaId', torcidaId);

            meuTipo = 'projecao';
            document.querySelectorAll('.card').forEach(c => c.classList.add('hidden'));
            document.getElementById('tela-torcida').classList.remove('hidden');
            popularSelectFasesTorcida();
            atualizarUI();
            iniciarAtualizacaoTorcida();
        });

        document.getElementById('btn-sair-torcida')?.addEventListener('click', () => {
            if (torcidaId) {
                window.firebaseService.removePresence(torcidaId);
                sessionStorage.removeItem('torcidaId');
            }
            pararAtualizacaoTorcida();
            location.reload();
        });

        document.getElementById('btn-sync-prof')?.addEventListener('click', () => window.updateLastSyncTime());
        document.getElementById('btn-voltar-menu-prof')?.addEventListener('click', () => location.reload());
        document.getElementById('btn-sair-aluno')?.addEventListener('click', () => location.reload());
        document.getElementById('btn-sync-torcida')?.addEventListener('click', () => {
            window.updateLastSyncTime();
            if (modoTorcida === 'individual') atualizarTorcidaIndividual();
            else atualizarTorcidaEquipes();
        });
        document.getElementById('btn-atualizar-lista-alunos')?.addEventListener('click', () => renderListaAlunosGerenciar());
        document.getElementById('btn-adicionar-turma')?.addEventListener('click', () => {
            const novaTurma = prompt("Digite o nome da nova turma:");
            if (novaTurma && novaTurma.trim()) adicionarTurma(novaTurma.trim());
        });
        document.getElementById('btn-sincronizar-global')?.addEventListener('click', () => window.updateLastSyncTime());
        document.getElementById('btn-toggle-auto-ranking')?.addEventListener('click', () => {
            atualizacaoRankingAuto = !atualizacaoRankingAuto;
            document.getElementById('btn-toggle-auto-ranking').innerText = atualizacaoRankingAuto ? "⏸️ Pausar Atualização" : "▶️ Retomar Atualização";
            window.toast(atualizacaoRankingAuto ? "Auto atualização retomada" : "Auto atualização pausada");
            if (atualizacaoRankingAuto) atualizarRankingProfessor();
        });

        window.firebaseService.listenConnected((connected) => {
            if (connected && alunoId && meuTipo === 'aluno') {
                window.firebaseService.setPresence(alunoId, { nome: alunoNome, turma: alunoTurma });
            }
        });

        window.firebaseService.listenIntervalos((config) => {
            if (config) {
                intervaloIndividualSegundos = config.individual || 4;
                intervaloEquipesSegundos = config.equipes || 60;
                if (meuTipo === 'projecao') reiniciarIntervalosTorcida();
                if (meuTipo === 'professor') {
                    const inputInd = document.getElementById('intervalo-individual');
                    const inputEq = document.getElementById('intervalo-equipes');
                    if (inputInd) inputInd.value = intervaloIndividualSegundos;
                    if (inputEq) inputEq.value = intervaloEquipesSegundos;
                }
            }
        });

        // --- BOTÃO DE TEMA ---
        const themeToggle = document.getElementById('theme-toggle');
        const temaSalvo = localStorage.getItem('tema') || 'dark';
        if (temaSalvo === 'light') {
            document.body.classList.add('light-mode');
            themeToggle.textContent = '☀️';
        } else {
            document.body.classList.remove('light-mode');
            themeToggle.textContent = '🌙';
        }
        themeToggle.addEventListener('click', () => {
            document.body.classList.toggle('light-mode');
            const isLight = document.body.classList.contains('light-mode');
            localStorage.setItem('tema', isLight ? 'light' : 'dark');
            themeToggle.textContent = isLight ? '☀️' : '🌙';
        });

        // --- ATALHOS DE TECLADO ---
        document.addEventListener('keydown', function(e) {
            if (e.altKey && e.key === '1') {
                const perfilBtn = document.getElementById('btn-meu-perfil');
                if (perfilBtn && !perfilBtn.classList.contains('hidden')) {
                    e.preventDefault();
                    perfilBtn.click();
                }
            }
            if (e.altKey && (e.key === 'j' || e.key === 'J')) {
                const jogarBtn = document.getElementById('btn-iniciar-partida');
                if (jogarBtn && !jogarBtn.classList.contains('hidden')) {
                    e.preventDefault();
                    jogarBtn.click();
                }
            }
            if (e.altKey && (e.key === 's' || e.key === 'S')) {
                const sairAluno = document.getElementById('btn-sair-aluno');
                if (sairAluno && !sairAluno.classList.contains('hidden')) {
                    e.preventDefault();
                    sairAluno.click();
                }
                const sairTorcida = document.getElementById('btn-sair-torcida');
                if (sairTorcida && !sairTorcida.classList.contains('hidden')) {
                    e.preventDefault();
                    sairTorcida.click();
                }
            }
            if (e.altKey && (e.key === 'p' || e.key === 'P')) {
                e.preventDefault();
                themeToggle.click();
            }
            if (e.key === 'Escape') {
                const modalPerfil = document.getElementById('modal-perfil-aluno');
                if (modalPerfil && !modalPerfil.classList.contains('hidden')) {
                    fecharPerfilAluno();
                }
                const modalLogin = document.getElementById('login-modal');
                if (modalLogin && !modalLogin.classList.contains('hidden')) {
                    esconderModalLogin();
                }
                const modalResultado = document.getElementById('modal-pos-jogo');
                if (modalResultado) modalResultado.remove();
                const modalFim = document.getElementById('modal-fim-tempo');
                if (modalFim) modalFim.remove();
            }
        });

        // Verificar atualizações ao iniciar (após 2 segundos)
        setTimeout(() => {
            verificarAtualizacaoAoIniciar();
        }, 2000);

        if (!listenerCopa) iniciarListeners();
    }

    document.addEventListener('DOMContentLoaded', init);

    // =============================================================
    // REGISTRO DO SERVICE WORKER (PWA)
    // =============================================================
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function() {
            navigator.serviceWorker.register('service-worker.js')
                .then(function(registration) {
                    console.log('Service Worker registrado com sucesso:', registration.scope);
                })
                .catch(function(error) {
                    console.log('Falha ao registrar Service Worker:', error);
                });
        });
    }
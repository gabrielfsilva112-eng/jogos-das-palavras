    // ─── DOM References ────────────────────────────────────────
    const setupContainer  = document.getElementById('setup-container');
    const gameContainer   = document.getElementById('game-container');
    const wordDisplay     = document.getElementById('word-display');
    const gameMessage     = document.getElementById('game-message');
    const resetBtn        = document.getElementById('reset-btn');
    const triedLetters    = document.getElementById('tried-letters');
    const resultOverlay   = document.getElementById('result-overlay');
    const inputDificuldade = document.getElementById('input-dificuldade')

    const URL_API = 'https://api-palavras-8ptt.onrender.com/';

    // Partes do boneco na ordem de aparecimento
    const hangmanParts = ['hm-head', 'hm-body', 'hm-arm-l', 'hm-arm-r', 'hm-leg-l', 'hm-leg-r'];
    let errosAtuais = 0;
    let triedSet    = {};   // { letra: 'hit' | 'miss' }
    let jogoFinalizado = false;

    // ─── Áudios MP3 ────────────────────────────────────────────
    // Coloque os arquivos MP3 na mesma pasta que este index.js
    // e renomeie-os como: acerto.mp3  e  erro.mp3
    const sfxHit  = new Audio('acerto.mp3');
    const sfxMiss = new Audio('erro.mp3');

    function playHit()  { sfxHit.currentTime  = 0; sfxHit.play();  }
    function playMiss() { sfxMiss.currentTime = 0; sfxMiss.play(); }
    function playWin()  { sfxHit.currentTime  = 0; sfxHit.play();  }
    function playLose() { sfxMiss.currentTime = 0; sfxMiss.play(); }

    // ─── Partículas de fundo ───────────────────────────────────
    (function spawnParticles() {
        const container = document.getElementById('bg-particles');
        for (let i = 0; i < 25; i++) {
            const p = document.createElement('div');
            p.className = 'particle';
            p.style.cssText = `
                left: ${Math.random() * 100}%;
                bottom: -10px;
                width: ${Math.random() * 3 + 1}px;
                height: ${Math.random() * 3 + 1}px;
                animation-duration: ${Math.random() * 15 + 10}s;
                animation-delay: ${Math.random() * 10}s;
                opacity: ${Math.random() * 0.4};
            `;
            container.appendChild(p);
        }
    })();

    // ─── Confetti ──────────────────────────────────────────────
    function launchConfetti(count = 60) {
        const colors = ['#e8c547', '#f07850', '#4ecb71', '#60b8ff', '#c47ae8'];
        for (let i = 0; i < count; i++) {
            const el = document.createElement('div');
            el.className = 'confetti-piece';
            const dur = Math.random() * 2 + 2;
            el.style.cssText = `
                left: ${Math.random() * 100}vw;
                top: -10px;
                background: ${colors[Math.floor(Math.random() * colors.length)]};
                width: ${Math.random() * 8 + 5}px;
                height: ${Math.random() * 8 + 5}px;
                border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
                animation-duration: ${dur}s;
                animation-delay: ${Math.random() * 0.8}s;
            `;
            document.body.appendChild(el);
            setTimeout(() => el.remove(), (dur + 1) * 1000);
        }
    }

    // ─── Atualiza vidas (corações) ─────────────────────────────
    function atualizarVidas(erros) {
        for (let i = 1; i <= 4; i++) {
            const el = document.getElementById(`life-${i}`);
            if (i <= erros) {
                el.classList.add('lost');
            } else {
                el.classList.remove('lost');
            }
        }
    }

    // ─── Atualiza boneco ───────────────────────────────────────
    function atualizarBoneco(erros) {
        hangmanParts.forEach((id, idx) => {
            const el = document.getElementById(id);
            if (!el) return;
            if (idx < erros) {
                el.classList.remove('hm-hidden');
                el.classList.add('hm-visible');
            } else {
                el.classList.add('hm-hidden');
                el.classList.remove('hm-visible');
            }
        });
    }

    // ─── Adiciona chip de letra tentada ───────────────────────
    function adicionarChip(letra, tipo) {
        if (triedSet[letra]) return;
        triedSet[letra] = tipo;
        const chip = document.createElement('span');
        chip.className = `tried-chip ${tipo}`;
        chip.innerText = letra.toUpperCase();
        triedLetters.appendChild(chip);
    }

    // ─── Shake no input ────────────────────────────────────────
    function shakeInput() {
        const inp = document.getElementById('letter-input');
        inp.classList.remove('shake');
        void inp.offsetWidth;
        inp.classList.add('shake');
    }

    // ─── Muda fundo ao fim ─────────────────────────────────────
    function aplicarEstadoFinal(vitoria) {
        document.body.classList.remove('win-state', 'lose-state');
        resultOverlay.classList.remove('win', 'lose');

        if (vitoria) {
            document.body.classList.add('win-state');
            resultOverlay.classList.add('win');
        } else {
            document.body.classList.add('lose-state');
            resultOverlay.classList.add('lose');
        }
    }

    // ─── Mostrar mensagem final ────────────────────────────────
    function mostrarMensagem(texto, tipo) {
        gameMessage.className = `game-message ${tipo}-msg`;
        gameMessage.innerText = texto;
        gameMessage.classList.remove('hidden');
    }

    // ─── iniciarJogo ──────────────────────────────────────────
    async function iniciarJogo(event) {
        if (event.key !== 'Enter') return;

        const nickname = document.getElementById('nickname-input').value.trim();
        if (!nickname) {
            alert('Preencha seu nickname para começar!');
            return;
        }

        try {
            const response = await fetch(`${URL_API}/iniciar`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nickname: nickname, nivel: inputDificuldade.value })

            });
            const data = await response.json();

            if (data.erro) { alert(data.erro); return; }

            setupContainer.classList.add('hidden');
            gameContainer.classList.remove('hidden');
            document.getElementById('player-display').innerText = nickname;

            buscarPalavra();
        } catch (e) {
            alert('Erro ao conectar com o servidor.');
        }
    }

    // ─── buscarPalavra ────────────────────────────────────────
    async function buscarPalavra() {
        try {
            const response = await fetch(`${URL_API}/status`, {
                credentials: 'include',
                method: 'GET'
            });
            const data = await response.json();

            wordDisplay.innerHTML = '';

            // Mostra dica
            const hintText = document.getElementById('hint-text');
            if (hintText && data.dica) {
                hintText.innerText = data.dica;
            }

            for (let i = 0; i < data.qtde_caracteres; i++) {
                const span = document.createElement('span');
                span.className = 'letter-slot';
                span.id = `slot-${i}`;
                wordDisplay.appendChild(span);
            }

            // Reset visual
            errosAtuais  = 0;
            triedSet     = {};
            jogoFinalizado = false;
            triedLetters.innerHTML = '';
            gameMessage.classList.add('hidden');
            atualizarVidas(0);
            atualizarBoneco(0);
            document.getElementById('letter-input').focus();
        } catch (e) {
            console.error('Erro ao buscar palavra', e);
        }
    }

    // ─── tentarLetra ─────────────────────────────────────────
    async function tentarLetra(event) {
        if (event.key !== 'Enter') return;
        if (jogoFinalizado) return;

        const input     = document.getElementById('letter-input');
        const caractere = input.value.trim();
        input.value = '';
        input.focus();

        if (!caractere) {
            alert('Digite um caractere para jogar!');
            return;
        }

        // Evita repetir letra
        if (triedSet[caractere.toLowerCase()]) return;

        try {
            const response = await fetch(`${URL_API}/tentativa`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ caractere })
            });
            const data = await response.json();

            const acertou = data.posicoes && data.posicoes.length > 0;

            // Atualiza slots
            if (acertou) {
                data.posicoes.forEach(pos => {
                    const slot = document.getElementById(`slot-${pos}`);
                    if (slot) {
                        slot.innerText = caractere.toUpperCase();
                        slot.classList.add('revealed');
                    }
                });
                playHit();
                adicionarChip(caractere, 'hit');
            } else {
                playMiss();
                shakeInput();
                adicionarChip(caractere, 'miss');
            }

            errosAtuais = data.erros_atuais;
            atualizarVidas(errosAtuais);
            atualizarBoneco(errosAtuais);

            // Fim de jogo
            if (data.status_jogo && data.status_jogo !== 'Jogando') {
                console.log(data);
                jogoFinalizado = true;
                const vitoria  = data.status_jogo === 'Vitória' || data.status_jogo === 'Vitoria';

                setTimeout(() => {
                    aplicarEstadoFinal(vitoria);
                    if (vitoria) {
                        mostrarMensagem(data.mensagem, 'win');
                    } else {
                        const palavraFinal = (
                        data.palavra_secreta ||
                        data.palavra ||
                        data.palavra_correta ||
                        data.resposta ||
                        ''
                        ).toUpperCase();

                        if (palavraFinal) {
                            palavraFinal.split('').forEach((letra, i) => {
                                const slot = document.getElementById(`slot-${i}`);
                                if (slot && !slot.innerText) {
                                    slot.innerText = letra;
                                    slot.style.borderBottomColor = 'var(--danger)';
                                    slot.style.color = 'var(--danger)';
                                }
                            });
                            }

mostrarMensagem(
    `${data.mensagem}\nA palavra era: ${palavraFinal || '???'}`,
    'lose'
);
                        }
                    resetBtn.classList.remove('hidden');

                    if (vitoria) {
                        playWin();
                        launchConfetti();
                    } else {
                        playLose();
                    }
                }, 300);
            }

        } catch (e) {
            console.error('Erro ao tentar letra', e);
        }
    }

    // ─── reiniciarJogo ────────────────────────────────────────
    function reiniciarJogo() {
        location.reload();
    }
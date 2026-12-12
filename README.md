# Calculadoras

> **Aposentado em 12/12/2026.** Mala, churrasco, festa e o planejador com IA passaram para o Coral (`josemardp/coral-agente`, commit `9c316d8`: `ferramentas/listas.py`, skill `planejar-lista`, memória em `memoria/listas.md`). As páginas daqui só mostram o aviso e, no aparelho que tiver, os remédios salvos no navegador. Backup do banco D1 em `D:\projetos-quarentena\2026-12-12-calculadoras-aposentada\`. O código antigo está no histórico do Git.

Quanto levar e quanto comprar, num endereço só:

**https://josemardp.github.io/calculadoras/**

| Página | O que faz |
|---|---|
| `ia/` | **Planejar com IA.** Você fala "vou pra Floreal hoje, volto domingo 18h" e recebe o checklist. Considera dias, horários, clima previsto, quem vai e compromissos. Aprende com o que você corrige. Salva na nuvem: celular e PC veem a mesma coisa |
| `historico/` | **Histórico de tudo.** Mala, churrasco, festa e as listas da IA, do mais novo para o mais antigo, com filtro por tipo. Mala, churrasco e festa abrem ali mesmo (só para ver, com as marcações); a lista da IA abre no planejador. Na nuvem: celular e PC veem o mesmo |
| `mala/` | Calculadora de mala por dias, manhãs, tardes e noites (veio do repositório `mala-de-viagem`) |
| `churrasco/` | Carne, acompanhamento, bebida, carvão e descartável por convidado |
| `festa/` | Salgado, docinho, bolo, bebida e descartável por convidado e horas |

Dividir a conta não mora aqui: é o "Rachides entre amigos" da Esdra (`esdraaline/lista-churrasco-familia`). A tela inicial só aponta para lá.

## Como está montado

```
index.html          tela inicial
comum.css           estilo de todas as páginas (claro e escuro)
comum.js            motor das calculadoras de lista (churrasco, festa)
nuvem.js            chave de acesso + envio do histórico (mala, churrasco, festa) para a API
mala/ churrasco/ festa/   calculadoras que funcionam sem internet; o cálculo também vai para o histórico
historico/          lista tudo que foi calculado (lê da API)
ia/                 planejador com IA (fala com a API abaixo)
api/                Cloudflare Worker + banco D1: a IA, o histórico e a memória
```

- **Calculadoras simples:** HTML puro, sem build. As regras de cada uma ficam no topo do script da página (objeto `R`) e são repetidas no bloco "Como a conta é feita". Mudou uma, mude a outra.
- **Mala:** as chaves do `localStorage` são as mesmas do site antigo (`mala-de-viagem-v1` e `mala-de-viagem-remedios-v1`). Como o endereço base é o mesmo (`josemardp.github.io`), os remédios cadastrados continuaram valendo depois da mudança.

## Histórico (mala, churrasco, festa)

- **Quando entra:** ao clicar em Calcular (vira entrada nova se os números mudaram) e ao marcar ou desmarcar um item (atualiza a entrada atual). Abrir a página não registra nada.
- **Como:** `nuvem.js` tira uma "foto" da tela (`.group` com `h2` e `.item`) e manda para `PUT /api/calculos/:id` (tabela `calculos`, migração `0003`). O id nasce no aparelho, então reenviar não duplica. Sem internet ou sem conexão, o registro espera numa fila no aparelho e sobe depois.
- **Chave:** a mesma do planejador (`calc-ia-chave` no `localStorage`). Conectou num lugar do site, vale em todas as páginas do mesmo navegador.
- **Remédio nunca sobe:** grupo com o atributo `data-privado` fica de fora da foto. A Mala usa isso no grupo "Remédio" (dado de saúde). Qualquer calculadora nova com dado sensível deve fazer o mesmo.
- **Apagar:** botão na página do histórico (status `apagado`; o envio atrasado do aparelho não ressuscita).
- **Calculadora nova:** informe `tipo` em `Calc.lista` e acrescente o tipo em `TIPOS_CALCULO` (`api/worker.js`) e em `TIPOS` (`historico/index.html`).

## Planejar com IA

- **Site:** `ia/index.html`, no GitHub Pages.
- **API:** `api/worker.js`, publicado em `https://calculadoras-api.josemardp.workers.dev` (conta Cloudflare josemardp). Banco D1 `calculadoras`, tabelas em `api/migrations/`.
- **Modelos:** `gemini-3.8-flash` monta a lista. Quando o Google devolve "alta demanda" ou demora, o Worker cai para `gemini-3.5-flash`, depois `3.6` e `2.5`. Para só entender o pedido, usa os modelos "lite", que são rápidos. A lista fica no topo do `worker.js` (`MODELOS`).
- **Clima:** Open-Meteo, sem chave, até 16 dias à frente.
- **Como aprende:**
  1. Toda edição na lista (acrescentar, tirar, mudar quantidade) vira um registro na tabela `eventos`.
  2. "Ensinar a IA" e "Voltei" mandam o texto e as correções da lista para a IA, que reescreve a **memória**.
  3. A memória é um texto só, visível e editável na aba "O que aprendi". Toda lista nova segue a memória e olha as correções das últimas 8 listas.
- **Voltar atrás:**
  - **Desfazer** (na lista): cada edição sua ou ajuste da IA guarda a versão anterior (tabela `versoes`). Desfazer volta uma versão e apaga as correções que aquela mudança tinha registrado, para a IA não aprender com elas.
  - **Desmarcar tudo**: zera as marcações. Não é correção, a IA não aprende nada com isso.
  - **Começar de novo**: refaz a lista do zero a partir do pedido, que pode ser corrigido antes. Esquece as correções da lista antiga, mas o Desfazer traz tudo de volta.
  - **Apagar esta lista**: some do histórico e do aprendizado (fica no banco com status `apagado`).
  - **Desfazer a última mudança da memória** (aba "O que aprendi"): cada gravação guarda o texto anterior (tabela `memoria_versoes`).
- **Acesso:** sem login. Cada aparelho guarda uma chave pessoal (`ACESSO`). O primeiro aparelho entra pelo link de acesso; os outros, pelo QR code da aba "Celular". Quem tiver o link entra, então ele não vai para grupo nem para o repositório.

### Segredos

Ficam no Cloudflare, nunca no código:

| Segredo | O que é | Como trocar |
|---|---|---|
| `GEMINI_API_KEY` | Chave do Google AI Studio | `npx wrangler secret put GEMINI_API_KEY` dentro de `api/` |
| `ACESSO` | Chave dos aparelhos | Gerar outra, `npx wrangler secret put ACESSO` e reconectar os aparelhos |

A cópia local da chave de acesso fica em `segredos/` (fora do Git). Ela não vai para outra máquina pelo `git pull`; no outro PC, conecte pelo QR code.

### Publicar mudanças

- Site: commit e push na `main`. O GitHub Pages publica sozinho.
- API: `cd api` e `npx wrangler deploy`. Tabela nova: arquivo novo em `api/migrations/` e `npx wrangler d1 migrations apply calculadoras --remote`.

### Testar local

`python -m http.server 8080` na raiz e abrir `http://127.0.0.1:8080/`. A API aceita chamadas de `localhost:8080` e `127.0.0.1:8080`.

# Status: Calculadoras

> **Aposentado em 12/12/2026.** Mala, churrasco, festa e o planejador com IA passaram para o Coral (`josemardp/coral-agente`, commit `9c316d8`: `ferramentas/listas.py`, skill `planejar-lista`, memória em `memoria/listas.md`). As páginas daqui só mostram o aviso e, no aparelho que tiver, os remédios salvos no navegador. Backup do banco D1 em `D:\projetos-quarentena\2026-12-12-calculadoras-aposentada\`. O código antigo está no histórico do Git.

Mala, churrasco, festa e o planejador com IA num endereço só: https://josemardp.github.io/calculadoras/

## Onde paramos (20/11/2026)

- Criado o repositório. A mala veio do `mala-de-viagem`, que virou redirecionamento para cá.
- Churrasco e festa novos, com as regras visíveis em cada página.
- Planejar com IA no ar: Worker `calculadoras-api` + D1 `calculadoras` na Cloudflare, Gemini 3.8 Flash com reserva automática.
- A memória da IA começou com as regras da mala antiga e o básico da família. Primeira lista real: Floreal, 20 a 22/11.
- Testado: lista gerada, marcação, edição, item novo, salvamento na nuvem, aprendizado ("nunca levo pijama" virou regra; correção de um caso só não virou). Tema claro, escuro e celular conferidos.

- 20/11, tarde: Desfazer, Desmarcar tudo, Começar de novo e Apagar na lista; Desfazer na memória (migração `0002_versoes.sql`). Testado pela API e na tela. Memória corrigida: Isaque é cunhado, não é da casa.

- 20/11, noite: **Histórico** (`historico/`). Mala, churrasco e festa agora gravam cada cálculo e as marcações na nuvem (`nuvem.js`, tabela `calculos`, migração `0003`, endpoints `/api/calculos`). A página junta isso com as listas da IA, com filtro por tipo. Remédio da Mala não sobe (`data-privado`). Testado na API e na tela (celular, claro e escuro). Cálculos feitos antes disso não existem no histórico (só ficavam no navegador).

## Pendências

- [ ] Conectar o celular para o histórico aparecer lá: o link com acesso foi mandado ao grupo Anotações do zap (20/11, 20h21). Abrir esse link no celular conecta. Se o grupo deixar de ser só do Josemar, apagar a mensagem e trocar a chave `ACESSO`

- [ ] Refazer do zero a lista "Floreal com a família, 20/11 a 21/11" (feita antes da correção, ainda traz o Isaque)
- [ ] Conectar o celular pelo QR code da aba "Celular" e usar na volta de Floreal ("Voltei": o que faltou e o que sobrou)
- [ ] Conferir na aba "O que aprendi" os dados da família que a IA recebeu de partida (cidade, nomes, culto)
- [ ] Ver se o `gemini-3.8-flash` normaliza: em 20/11 estava devolvendo "alta demanda" e a lista saiu pelo 3.5 Flash (o banco guarda o modelo de cada lista, coluna `modelo`)
- [ ] Ajustar as regras do churrasco e da festa depois do primeiro uso real

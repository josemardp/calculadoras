<!-- GESTAO-PJP:START v1 -->
## Gestão PJP

Este projeto é o `PJP-071` do portfólio e é governado pela Gestão PJP, em `C:\projetos\Gestão PJP`. O Mentor de Projetos foi aposentado em 16/11/2026: não use o comando `mentor` e não escreva em `.project-mentor/`, que ficou só como histórico.

- **Ao começar:** leia `STATUS.md` deste projeto. É ali que está onde paramos.
- **Ao terminar:** atualize `STATUS.md` com o que foi feito e com o que ficou pendente, depois commit e push.
- **Pendência:** uma linha `- [ ] texto` na seção "Pendências". Com prazo: `- [ ] texto (prazo AAAA-MM-DD)`. Feita: `- [x] texto`.
- **Bloqueio:** `- [ ] BLOQUEIO: o que trava e do que depende`.
- **Assunto de outro projeto, risco ou prioridade do portfólio:** acrescente uma linha em `C:\projetos\Gestão PJP\16-BACKLOG-MESTRE\ENTRADA.md`. Não crie controle paralelo.
<!-- GESTAO-PJP:END -->

## Este projeto

- Leia o `README.md`: ele explica as páginas, a API, os segredos e como publicar.
- Site estático no GitHub Pages (`josemardp/calculadoras`). API em `api/` (Cloudflare Worker + D1, conta josemardp).
- Segredo nunca entra no Git: a pasta `segredos/` é ignorada. Chave do Gemini e chave de acesso ficam só no Cloudflare.
- Mudou regra de calculadora? Mude o objeto `R` no script da página e o bloco "Como a conta é feita".
- Mudança visual: conferir claro, escuro e celular antes de publicar.

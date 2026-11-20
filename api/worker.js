// API do "Planejar com IA" (Cloudflare Worker + D1).
// O site fica no GitHub Pages; aqui ficam a chave do Gemini, o histórico e a memória.
// Segredos (wrangler secret put): GEMINI_API_KEY e ACESSO (a chave dos aparelhos).

// Modelos por tarefa: o primeiro é o preferido, os seguintes são reserva quando o Google
// devolve "alta demanda" (503) ou demora demais. O 2.5 é mais antigo e costuma estar livre.
const MODELOS = {
  pensar:   ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-2.5-flash'],
  entender: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'],
};
const ESPERA_MS = { 'gemini-3.8-flash': 15000, 'gemini-3.5-flash': 60000, 'gemini-3.6-flash': 45000, 'gemini-2.5-flash': 60000,
  'gemini-3.5-flash-lite': 20000, 'gemini-3.1-flash-lite': 20000, 'gemini-2.5-flash-lite': 20000 };
const ORIGENS = ['https://josemardp.github.io', 'http://localhost:8080', 'http://127.0.0.1:8080'];
const FUSO = 'America/Sao_Paulo';

// Modelo que travou fica de lado por 10 minutos, para não fazer você esperar duas vezes.
const foraAte = {};

export default {
  async fetch(req, env) {
    const origem = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ORIGENS.includes(origem) ? origem : ORIGENS[0],
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const json = (dados, status = 200) => new Response(JSON.stringify(dados), {
      status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
    });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(req.url);
    if (url.pathname === '/api/saude') return json({ ok: true });

    if (!(await autorizado(req, env))) return json({ erro: 'Aparelho não conectado. Use o link de acesso.' }, 401);

    try {
      const partes = url.pathname.replace(/^\/api\//, '').split('/').filter(Boolean);
      const corpo = ['POST', 'PUT'].includes(req.method) ? await req.json().catch(() => ({})) : {};


      if (partes[0] === 'planos' && !partes[1] && req.method === 'GET') return json(await listarPlanos(env));
      if (partes[0] === 'planejar' && req.method === 'POST') return json(await planejar(env, corpo.pedido));
      if (partes[0] === 'planos' && partes[1]) {
        const id = partes[1];
        if (!partes[2] && req.method === 'GET') return json(await lerPlano(env, id));
        if (!partes[2] && req.method === 'PUT') return json(await salvarPlano(env, id, corpo));
        if (partes[2] === 'ajustar' && req.method === 'POST') return json(await ajustar(env, id, corpo.texto));
        if (partes[2] === 'concluir' && req.method === 'POST') return json(await concluir(env, id, corpo.feedback));
        if (partes[2] === 'desfazer' && req.method === 'POST') return json(await desfazer(env, id));
        if (partes[2] === 'refazer' && req.method === 'POST') return json(await refazer(env, id, corpo.pedido));
        if (partes[2] === 'apagar' && req.method === 'POST') return json(await apagar(env, id));
      }
      if (partes[0] === 'calculos' && !partes[1] && req.method === 'GET') return json(await listarCalculos(env));
      if (partes[0] === 'calculos' && partes[1]) {
        const id = partes[1];
        if (!partes[2] && req.method === 'GET') return json(await lerCalculo(env, id));
        if (!partes[2] && req.method === 'PUT') return json(await salvarCalculo(env, id, corpo));
        if (partes[2] === 'apagar' && req.method === 'POST') return json(await apagarCalculo(env, id));
      }
      if (partes[0] === 'aprender' && req.method === 'POST') return json(await aprender(env, corpo.texto, corpo.plano_id));
      if (partes[0] === 'memoria' && req.method === 'GET') return json(await lerMemoria(env));
      if (partes[0] === 'memoria' && !partes[1] && req.method === 'PUT') return json(await gravarMemoria(env, corpo.texto));
      if (partes[0] === 'memoria' && partes[1] === 'desfazer' && req.method === 'POST') return json(await desfazerMemoria(env));
      return json({ erro: 'Caminho não existe' }, 404);
    } catch (e) {
      return json({ erro: e.message || String(e) }, e.status || 500);
    }
  },
};

/* ---------------- Acesso ---------------- */

async function autorizado(req, env) {
  const h = req.headers.get('Authorization') || '';
  const dado = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!dado || !env.ACESSO) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(dado)),
    crypto.subtle.digest('SHA-256', enc.encode(env.ACESSO)),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let dif = 0;
  for (let i = 0; i < x.length; i++) dif |= x[i] ^ y[i];
  return dif === 0;
}

function erro(msg, status = 400) { const e = new Error(msg); e.status = status; return e; }

/* ---------------- Datas ---------------- */

function agora() {
  const d = new Date();
  const data = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(d);            // 2026-11-20
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  const semana = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, weekday: 'long' }).format(d);
  return { data, hora, semana, texto: `${semana}, ${data.split('-').reverse().join('/')}, ${hora} (horário de Brasília)`, iso: d.toISOString() };
}

function somarDias(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/* ---------------- Gemini ---------------- */

function configPensar(modelo, nivel) {
  // A família 2.x usa orçamento em tokens; a 3.x usa nível.
  if (/^gemini-2\./.test(modelo)) return { thinkingBudget: nivel === 'medium' ? 2048 : 512 };
  return { thinkingLevel: nivel };
}

async function chamarModelo(env, modelo, { sistema, conteudo, schema, pensar }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ESPERA_MS[modelo] || 45000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistema }] },
        contents: [{ role: 'user', parts: [{ text: conteudo }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, thinkingConfig: configPensar(modelo, pensar) },
      }),
    });
    if (!r.ok) return { falha: r.status, detalhe: (await r.text()).slice(0, 160).replace(/\s+/g, ' ') };
    const d = await r.json();
    const texto = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought && p.text).map(p => p.text).join('');
    if (!texto) return { falha: 'vazio' };
    return { dados: JSON.parse(texto) };
  } catch (e) {
    return { falha: e.name === 'AbortError' ? 'demorou' : 'rede', detalhe: e.message };
  } finally {
    clearTimeout(timer);
  }
}

async function gemini(env, { sistema, conteudo, schema, pensar = 'low', tarefa = 'pensar' }) {
  if (!env.GEMINI_API_KEY) throw erro('Chave do Gemini não configurada no servidor', 500);
  const tentativas = [];
  const fila = MODELOS[tarefa].filter(m => !(foraAte[m] > Date.now()));
  if (!fila.length) fila.push(MODELOS[tarefa][MODELOS[tarefa].length - 1]);
  for (const modelo of fila) {
    for (let vez = 0; vez < 2; vez++) {
      const r = await chamarModelo(env, modelo, { sistema, conteudo, schema, pensar });
      if (r.dados) return { dados: r.dados, modelo };
      tentativas.push(`${modelo}: ${r.falha}`);
      if (r.falha === 503 && vez === 0) { await new Promise(ok => setTimeout(ok, 2000)); continue; }
      if (r.falha === 503 || r.falha === 429 || r.falha === 'demorou') foraAte[modelo] = Date.now() + 3 * 60000;
      if (r.falha === 400 || r.falha === 404) foraAte[modelo] = Date.now() + 60 * 60000;
      break;
    }
  }
  throw erro('Os modelos do Google estão sobrecarregados agora. Tente de novo em um minuto. (' + tentativas.join('; ') + ')', 503);
}

/* ---------------- Clima (Open-Meteo, sem chave) ---------------- */

const UFS = { AC:'Acre', AL:'Alagoas', AP:'Amapá', AM:'Amazonas', BA:'Bahia', CE:'Ceará', DF:'Distrito Federal', ES:'Espírito Santo', GO:'Goiás', MA:'Maranhão', MT:'Mato Grosso', MS:'Mato Grosso do Sul', MG:'Minas Gerais', PA:'Pará', PB:'Paraíba', PR:'Paraná', PE:'Pernambuco', PI:'Piauí', RJ:'Rio de Janeiro', RN:'Rio Grande do Norte', RS:'Rio Grande do Sul', RO:'Rondônia', RR:'Roraima', SC:'Santa Catarina', SP:'São Paulo', SE:'Sergipe', TO:'Tocantins' };

async function clima(destino, uf, inicio, fim) {
  if (!destino) return null;
  try {
    const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(destino)}&count=10&language=pt&countryCode=BR`)).json();
    const lista = g.results || [];
    if (!lista.length) return null;
    const estado = UFS[(uf || '').toUpperCase()];
    const lugar = (estado && lista.find(l => l.admin1 === estado)) || lista[0];
    const hoje = agora().data;
    const limite = somarDias(hoje, 15);
    let de = (inicio || hoje).slice(0, 10), ate = (fim || de).slice(0, 10);
    if (de < hoje) de = hoje;
    if (ate > limite) ate = limite;
    if (ate < de) ate = de;
    if (de > limite) return { lugar: `${lugar.name}/${lugar.admin1 || ''}`, aviso: 'Data além dos 16 dias de previsão' };
    const p = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lugar.latitude}&longitude=${lugar.longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=${encodeURIComponent(FUSO)}&start_date=${de}&end_date=${ate}`)).json();
    const d = p.daily || {};
    return {
      lugar: `${lugar.name}/${lugar.admin1 || ''}`,
      dias: (d.time || []).map((t, i) => ({
        data: t,
        max: Math.round(d.temperature_2m_max[i]),
        min: Math.round(d.temperature_2m_min[i]),
        chuva: d.precipitation_probability_max[i],
        mm: d.precipitation_sum[i],
      })),
    };
  } catch (e) {
    return null;
  }
}

/* ---------------- Memória ---------------- */

async function lerMemoria(env) {
  const r = await env.DB.prepare('SELECT texto, atualizado_em FROM memoria WHERE id = 1').first();
  const v = await env.DB.prepare('SELECT COUNT(*) AS n FROM memoria_versoes').first();
  return { texto: r?.texto || '', atualizado_em: r?.atualizado_em || null, versoes: v?.n || 0 };
}

// Toda gravação guarda o texto anterior, para o "Desfazer" da aba "O que aprendi".
async function gravarMemoria(env, texto, guardarAnterior = true) {
  if (typeof texto !== 'string') throw erro('Texto da memória faltando');
  const t = agora().iso;
  const antes = await env.DB.prepare('SELECT texto FROM memoria WHERE id = 1').first();
  const stmts = [];
  if (guardarAnterior && antes && antes.texto !== texto) stmts.push(env.DB.prepare('INSERT INTO memoria_versoes (criado_em, texto) VALUES (?1, ?2)').bind(t, antes.texto));
  stmts.push(env.DB.prepare('INSERT INTO memoria (id, texto, atualizado_em) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET texto = ?1, atualizado_em = ?2').bind(texto, t));
  await env.DB.batch(stmts);
  return lerMemoria(env);
}

async function desfazerMemoria(env) {
  const v = await env.DB.prepare('SELECT id, texto FROM memoria_versoes ORDER BY id DESC LIMIT 1').first();
  if (!v) throw erro('Não há mudança anterior da memória para desfazer.', 409);
  await gravarMemoria(env, v.texto, false);
  await env.DB.prepare('DELETE FROM memoria_versoes WHERE id = ?1').bind(v.id).run();
  return lerMemoria(env);
}

/* ---------------- Planos ---------------- */

function novoId() { return crypto.randomUUID().replace(/-/g, '').slice(0, 12); }

function linhaParaPlano(r) {
  if (!r) return null;
  return {
    id: r.id, criado_em: r.criado_em, atualizado_em: r.atualizado_em, pedido: r.pedido, titulo: r.titulo,
    status: r.status, feedback: r.feedback, modelo: r.modelo,
    contexto: JSON.parse(r.contexto || '{}'), lista: JSON.parse(r.lista || '{"grupos":[]}'),
  };
}

async function listarPlanos(env) {
  const { results } = await env.DB.prepare("SELECT id, criado_em, atualizado_em, titulo, status, lista FROM planos WHERE status != 'apagado' ORDER BY criado_em DESC LIMIT 100").all();
  return results.map(r => {
    const itens = (JSON.parse(r.lista || '{"grupos":[]}').grupos || []).flatMap(g => g.itens || []);
    return { id: r.id, criado_em: r.criado_em, atualizado_em: r.atualizado_em, titulo: r.titulo, status: r.status, total: itens.length, feitos: itens.filter(i => i.marcado).length };
  });
}

async function lerPlano(env, id) {
  const r = await env.DB.prepare('SELECT * FROM planos WHERE id = ?1').bind(id).first();
  if (!r) throw erro('Plano não encontrado', 404);
  const v = await env.DB.prepare('SELECT COUNT(*) AS n FROM versoes WHERE plano_id = ?1').bind(id).first();
  return { ...linhaParaPlano(r), versoes: v?.n || 0 };
}

function guardarVersao(env, plano, t, motivo) {
  return env.DB.prepare('INSERT INTO versoes (plano_id, criado_em, titulo, lista, pedido, contexto, motivo) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind(plano.id, t, plano.titulo, JSON.stringify(plano.lista), plano.pedido, JSON.stringify(plano.contexto), motivo);
}

// Volta a lista para a versão anterior e esquece as correções que a mudança tinha registrado.
async function desfazer(env, id) {
  const v = await env.DB.prepare('SELECT id, criado_em, titulo, lista, pedido, contexto FROM versoes WHERE plano_id = ?1 ORDER BY id DESC LIMIT 1').bind(id).first();
  if (!v) throw erro('Não há mudança para desfazer nesta lista.', 409);
  const t = agora().iso;
  await env.DB.batch([
    env.DB.prepare('UPDATE planos SET lista = ?1, titulo = ?2, pedido = COALESCE(?3, pedido), contexto = COALESCE(?4, contexto), atualizado_em = ?5 WHERE id = ?6')
      .bind(v.lista, v.titulo, v.pedido, v.contexto, t, id),
    env.DB.prepare('DELETE FROM eventos WHERE plano_id = ?1 AND criado_em >= ?2').bind(id, v.criado_em),
    env.DB.prepare('DELETE FROM versoes WHERE id = ?1').bind(v.id),
  ]);
  return lerPlano(env, id);
}

// Some do histórico e do aprendizado. Fica no banco com status 'apagado'.
async function apagar(env, id) {
  await lerPlano(env, id);
  await env.DB.prepare("UPDATE planos SET status = 'apagado', atualizado_em = ?1 WHERE id = ?2").bind(agora().iso, id).run();
  return { ok: true };
}

/* ---------------- Calculadoras simples (mala, churrasco, festa) ---------------- */

const TIPOS_CALCULO = ['mala', 'churrasco', 'festa'];

function contarCalculo(grupos) {
  const itens = (grupos || []).flatMap(g => g.itens || []);
  return { total: itens.length, feitos: itens.filter(i => i.marcado).length };
}

async function listarCalculos(env) {
  const { results } = await env.DB.prepare("SELECT id, tipo, criado_em, atualizado_em, titulo, grupos FROM calculos WHERE status != 'apagado' ORDER BY criado_em DESC LIMIT 200").all();
  return results.map(r => ({ id: r.id, tipo: r.tipo, criado_em: r.criado_em, atualizado_em: r.atualizado_em, titulo: r.titulo, ...contarCalculo(JSON.parse(r.grupos || '[]')) }));
}

async function lerCalculo(env, id) {
  const r = await env.DB.prepare("SELECT * FROM calculos WHERE id = ?1 AND status != 'apagado'").bind(id).first();
  if (!r) throw erro('Cálculo não encontrado', 404);
  return { id: r.id, tipo: r.tipo, criado_em: r.criado_em, atualizado_em: r.atualizado_em, titulo: r.titulo,
    entradas: JSON.parse(r.entradas || '{}'), grupos: JSON.parse(r.grupos || '[]') };
}

// Cria ou atualiza. A página manda o id (gerado no aparelho), então repetir o envio não duplica.
async function salvarCalculo(env, id, c) {
  if (!/^[A-Za-z0-9_\-]{6,40}$/.test(id)) throw erro('Identificador inválido');
  if (!TIPOS_CALCULO.includes(c.tipo)) throw erro('Tipo de cálculo desconhecido');
  const grupos = (Array.isArray(c.grupos) ? c.grupos : []).slice(0, 30).map(g => ({
    titulo: String(g.titulo || '').slice(0, 80),
    itens: (Array.isArray(g.itens) ? g.itens : []).slice(0, 120).map(i => ({
      nome: String(i.nome || '').slice(0, 160),
      qtd: i.qtd ? String(i.qtd).slice(0, 60) : '',
      marcado: !!i.marcado,
    })),
  }));
  const titulo = String(c.titulo || c.tipo).slice(0, 160);
  const entradas = JSON.stringify(c.entradas && typeof c.entradas === 'object' ? c.entradas : {}).slice(0, 2000);
  const t = agora().iso;
  const antes = await env.DB.prepare('SELECT status FROM calculos WHERE id = ?1').bind(id).first();
  if (antes?.status === 'apagado') return { ok: true, apagado: true };   // apagou no histórico: não ressuscita
  await env.DB.prepare(`INSERT INTO calculos (id, tipo, criado_em, atualizado_em, titulo, entradas, grupos) VALUES (?1, ?2, ?3, ?3, ?4, ?5, ?6)
    ON CONFLICT(id) DO UPDATE SET atualizado_em = ?3, titulo = ?4, entradas = ?5, grupos = ?6`)
    .bind(id, c.tipo, t, titulo, entradas, JSON.stringify(grupos)).run();
  return { ok: true };
}

async function apagarCalculo(env, id) {
  await lerCalculo(env, id);
  await env.DB.prepare("UPDATE calculos SET status = 'apagado', atualizado_em = ?1 WHERE id = ?2").bind(agora().iso, id).run();
  return { ok: true };
}

// Histórico recente que a IA usa para lembrar como você corrige.
async function historicoRecente(env, excetoId) {
  const { results } = await env.DB.prepare("SELECT id, criado_em, titulo, pedido, feedback FROM planos WHERE status != 'apagado' ORDER BY criado_em DESC LIMIT 8").all();
  const linhas = [];
  for (const p of results) {
    if (p.id === excetoId) continue;
    const ev = await env.DB.prepare('SELECT tipo, detalhe FROM eventos WHERE plano_id = ?1 ORDER BY id LIMIT 40').bind(p.id).all();
    const correcoes = ev.results.map(e => `${e.tipo}: ${e.detalhe}`);
    if (!correcoes.length && !p.feedback) continue;
    linhas.push(`- ${p.criado_em.slice(0, 10)} "${p.titulo}" (pedido: ${p.pedido})` +
      (correcoes.length ? `\n  correções: ${correcoes.join('; ')}` : '') +
      (p.feedback ? `\n  depois: ${p.feedback}` : ''));
  }
  return linhas.join('\n');
}

const SCHEMA_EXTRAIR = {
  type: 'object',
  properties: {
    tipo: { type: 'string', enum: ['viagem', 'festa', 'churrasco', 'evento', 'compras', 'outro'] },
    titulo: { type: 'string', description: 'Curto, ex.: "Floreal, 20 a 22/11"' },
    destino: { type: 'string', description: 'Cidade, vazio se não houver' },
    uf: { type: 'string', description: 'Sigla do estado, vazio se não souber' },
    inicio: { type: 'string', description: 'AAAA-MM-DDTHH:MM local, vazio se não houver' },
    fim: { type: 'string', description: 'AAAA-MM-DDTHH:MM local, vazio se não houver' },
    pessoas: { type: 'array', items: { type: 'string' }, description: 'Quem vai ou participa' },
    convidados: { type: 'integer', description: 'Número de convidados em festa ou churrasco, 0 se não se aplica' },
    transporte: { type: 'string' },
    compromissos: { type: 'array', items: { type: 'string' }, description: 'Culto, casamento, trabalho, praia, etc.' },
    observacoes: { type: 'string' },
  },
  required: ['tipo', 'titulo', 'destino', 'uf', 'inicio', 'fim', 'pessoas', 'convidados', 'transporte', 'compromissos', 'observacoes'],
};

const SCHEMA_LISTA = {
  type: 'object',
  properties: {
    titulo: { type: 'string' },
    resumo: { type: 'string', description: 'Uma ou duas frases' },
    fatores: { type: 'array', items: { type: 'string' }, description: 'O que pesou na conta, frases curtas' },
    grupos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          titulo: { type: 'string' },
          itens: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                nome: { type: 'string' },
                qtd: { type: 'number', description: '0 quando quantidade não faz sentido' },
                unidade: { type: 'string', description: 'vazio, "un", "pares", "kg", "L"...' },
                quem: { type: 'string', description: 'De quem é, vazio se for de todos' },
                motivo: { type: 'string', description: 'Só quando não for óbvio, até 8 palavras' },
              },
              required: ['nome', 'qtd', 'unidade', 'quem', 'motivo'],
            },
          },
        },
        required: ['titulo', 'itens'],
      },
    },
    perguntas: { type: 'array', items: { type: 'string' }, description: 'Dúvidas que mudariam a lista, no máximo 3' },
  },
  required: ['titulo', 'resumo', 'fatores', 'grupos', 'perguntas'],
};

const SISTEMA_LISTA = `Você é o planejador pessoal da família do Josemar (Brasil, interior de São Paulo).
Recebe um pedido falado ("vou pra Floreal hoje, volto domingo 18h") e devolve o checklist do que levar, comprar ou providenciar.

Como pensar:
- A MEMÓRIA é a regra mais forte: são os costumes e as correções que o Josemar já ensinou. Siga à risca, inclusive quantidades.
- O HISTÓRICO mostra o que ele acrescentou, tirou ou mudou em listas passadas e o que faltou ou sobrou. Aprenda o padrão.
- Conte de verdade: dias, noites, manhãs, horário de saída e de chegada (sair à noite não gasta roupa do dia; voltar cedo também não), dia da semana (domingo pode ter culto), clima previsto (frio, chuva, calor), quem vai (criança pede itens próprios), transporte e compromissos.
- Quantidade concreta em cada item que se conta. Item fixo (carregador, documento) vai com qtd 0.
- Agrupe por: roupa (separe por pessoa quando houver mais de uma), higiene, remédio, documento e dinheiro, eletrônicos, itens da criança, comida e compras, e um grupo final "Antes de sair" (casa, carro, gás, janelas, lixo, pets, plantas) quando for viagem.
- Remédio: só cite nome se a memória trouxer; se não, use "Remédios de uso contínuo".
- Não invente fatos. Se algo importante faltar no pedido, assuma o mais comum e escreva a dúvida em "perguntas".
- Português do Brasil, nomes curtos de itens, sem travessão.`;

async function contextoDoPedido(env, pedido) {
  const t = agora();
  const memoria = (await lerMemoria(env)).texto || '(vazia)';
  const { dados: ext, modelo } = await gemini(env, {
    sistema: 'Extraia os dados do pedido. Resolva datas relativas ("hoje", "domingo", "sexta que vem") a partir da data atual informada; "à tarde" é 15:00, "à tardinha" 17:00, "à noite" 19:00, "cedo" 07:00. Em "pessoas", ponha só quem o pedido cita (eu, a família, a Esdra...); se não citar ninguém, ponha só "Josemar" e escreva em observacoes "Confirmar se a família vai". Use a memória só para entender nomes e lugares. Responda só o JSON.',
    conteudo: `Agora: ${t.texto}\n\nMemória:\n${memoria}\n\nPedido: ${pedido}`,
    schema: SCHEMA_EXTRAIR,
    pensar: 'low',
    tarefa: 'entender',
  });
  const tempo = await clima(ext.destino, ext.uf, ext.inicio, ext.fim);
  return { agora: t.texto, extraido: ext, clima: tempo, memoria, modelo };
}

function descreverClima(c) {
  if (!c) return 'sem previsão';
  if (!c.dias) return `${c.lugar}: ${c.aviso || 'sem previsão'}`;
  return c.lugar + '\n' + c.dias.map(d => `  ${d.data}: mín ${d.min}°C, máx ${d.max}°C, chuva ${d.chuva ?? '?'}% (${d.mm ?? 0} mm)`).join('\n');
}

function normalizarLista(gerada, anterior) {
  // Mantém marcado e id dos itens que já existiam com o mesmo nome.
  const antigos = new Map();
  (anterior?.grupos || []).forEach(g => (g.itens || []).forEach(i => antigos.set(i.nome.toLowerCase().trim() + '|' + (i.quem || ''), i)));
  return {
    resumo: gerada.resumo || '',
    fatores: gerada.fatores || [],
    perguntas: gerada.perguntas || [],
    grupos: (gerada.grupos || []).map(g => ({
      titulo: g.titulo,
      itens: (g.itens || []).map(i => {
        const velho = antigos.get(i.nome.toLowerCase().trim() + '|' + (i.quem || ''));
        return {
          id: velho?.id || novoId(),
          nome: i.nome, qtd: Number(i.qtd) || 0, unidade: i.unidade || '', quem: i.quem || '', motivo: i.motivo || '',
          marcado: !!velho?.marcado, origem: velho?.origem || 'ia',
        };
      }),
    })).filter(g => g.itens.length),
  };
}

async function gerarDoPedido(env, pedido, excetoId) {
  pedido = String(pedido || '').trim();
  if (pedido.length < 3) throw erro('Fale ou escreva o que vai fazer.');
  if (pedido.length > 2000) throw erro('Pedido muito longo.');
  const ctx = await contextoDoPedido(env, pedido);
  const historico = await historicoRecente(env, excetoId);
  const { dados, modelo } = await gemini(env, {
    sistema: SISTEMA_LISTA,
    conteudo: `Agora: ${ctx.agora}\n\nPEDIDO: ${pedido}\n\nDADOS EXTRAÍDOS:\n${JSON.stringify(ctx.extraido, null, 1)}\n\nCLIMA PREVISTO:\n${descreverClima(ctx.clima)}\n\nMEMÓRIA:\n${ctx.memoria}\n\nHISTÓRICO DE CORREÇÕES:\n${historico || '(nenhum ainda)'}`,
    schema: SCHEMA_LISTA,
    pensar: 'medium',
  });
  return {
    pedido, modelo, dados,
    contexto: { extraido: ctx.extraido, clima: ctx.clima },
    titulo: dados.titulo || ctx.extraido.titulo || pedido.slice(0, 40),
  };
}

async function planejar(env, pedidoBruto) {
  const { pedido, modelo, dados, contexto, titulo } = await gerarDoPedido(env, pedidoBruto);
  const id = novoId();
  const t = agora().iso;
  const lista = normalizarLista(dados);
  await env.DB.prepare('INSERT INTO planos (id, criado_em, atualizado_em, pedido, titulo, contexto, lista, status, modelo) VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
    .bind(id, t, pedido, titulo, JSON.stringify(contexto), JSON.stringify(lista), 'ativo', modelo).run();
  return lerPlano(env, id);
}

// Começar de novo: refaz a lista do zero a partir do pedido (que pode vir corrigido).
// A versão anterior fica guardada para o Desfazer; as correções da lista antiga são esquecidas.
async function refazer(env, id, pedidoNovo) {
  const atual = await lerPlano(env, id);
  const { pedido, modelo, dados, contexto, titulo } = await gerarDoPedido(env, pedidoNovo || atual.pedido, id);
  const t = agora().iso;
  const lista = normalizarLista(dados);
  await env.DB.batch([
    guardarVersao(env, atual, t, 'começou de novo'),
    env.DB.prepare('DELETE FROM eventos WHERE plano_id = ?1').bind(id),
    env.DB.prepare("UPDATE planos SET pedido = ?1, titulo = ?2, contexto = ?3, lista = ?4, modelo = ?5, status = 'ativo', atualizado_em = ?6 WHERE id = ?7")
      .bind(pedido, titulo, JSON.stringify(contexto), JSON.stringify(lista), modelo, t, id),
  ]);
  return lerPlano(env, id);
}

// Salva marcações e edições. O que você muda vira correção para a IA aprender.
async function salvarPlano(env, id, corpo) {
  const atual = await lerPlano(env, id);
  const nova = corpo.lista;
  if (!nova || !Array.isArray(nova.grupos)) throw erro('Lista inválida');
  const antes = new Map(), depois = new Map();
  atual.lista.grupos.forEach(g => g.itens.forEach(i => antes.set(i.id, { ...i, grupo: g.titulo })));
  nova.grupos.forEach(g => (g.itens || []).forEach(i => depois.set(i.id, { ...i, grupo: g.titulo })));
  const eventos = [];
  const desc = i => `${i.nome}${i.qtd ? ' ' + i.qtd + (i.unidade ? ' ' + i.unidade : '') : ''}${i.quem ? ' (' + i.quem + ')' : ''}`;
  for (const [k, i] of depois) {
    const a = antes.get(k);
    if (!a) eventos.push(['acrescentou', `${desc(i)} em ${i.grupo}`]);
    else if (Number(a.qtd) !== Number(i.qtd)) eventos.push(['mudou quantidade', `${a.nome}${a.quem ? ' (' + a.quem + ')' : ''}: ${a.qtd} para ${i.qtd}`]);
    else if (a.nome !== i.nome) eventos.push(['renomeou', `${a.nome} para ${i.nome}`]);
  }
  for (const [k, a] of antes) if (!depois.has(k)) eventos.push(['tirou', desc(a)]);
  const t = agora().iso;
  const status = ['ativo', 'concluido', 'arquivado'].includes(corpo.status) ? corpo.status : atual.status;
  const stmts = [env.DB.prepare('UPDATE planos SET lista = ?1, status = ?2, atualizado_em = ?3 WHERE id = ?4').bind(JSON.stringify({ ...atual.lista, grupos: nova.grupos }), status, t, id)];
  if (eventos.length) stmts.unshift(guardarVersao(env, atual, t, 'edição'));
  eventos.forEach(([tipo, detalhe]) => stmts.push(env.DB.prepare('INSERT INTO eventos (plano_id, criado_em, tipo, detalhe) VALUES (?1, ?2, ?3, ?4)').bind(id, t, tipo, detalhe)));
  await env.DB.batch(stmts);
  return { ok: true, atualizado_em: t, correcoes: eventos.length };
}

async function ajustar(env, id, texto) {
  texto = String(texto || '').trim();
  if (!texto) throw erro('Diga o que mudar.');
  const atual = await lerPlano(env, id);
  const memoria = (await lerMemoria(env)).texto || '(vazia)';
  const listaAtual = atual.lista.grupos.map(g => `${g.titulo}:\n` + g.itens.map(i => `  - ${i.nome}${i.qtd ? ' ' + i.qtd + ' ' + i.unidade : ''}${i.quem ? ' (' + i.quem + ')' : ''}`).join('\n')).join('\n');
  const { dados } = await gemini(env, {
    sistema: SISTEMA_LISTA + '\n\nAgora você está AJUSTANDO uma lista que já existe. Mantenha o que não foi pedido para mudar, com os mesmos nomes.',
    conteudo: `Agora: ${agora().texto}\n\nPEDIDO ORIGINAL: ${atual.pedido}\n\nDADOS: ${JSON.stringify(atual.contexto.extraido)}\n\nCLIMA:\n${descreverClima(atual.contexto.clima)}\n\nMEMÓRIA:\n${memoria}\n\nLISTA ATUAL:\n${listaAtual}\n\nAJUSTE PEDIDO: ${texto}`,
    schema: SCHEMA_LISTA,
    pensar: 'low',
  });
  const lista = normalizarLista(dados, atual.lista);
  const t = agora().iso;
  await env.DB.batch([
    guardarVersao(env, atual, t, 'ajuste'),
    env.DB.prepare('UPDATE planos SET lista = ?1, titulo = ?2, atualizado_em = ?3 WHERE id = ?4').bind(JSON.stringify(lista), dados.titulo || atual.titulo, t, id),
    env.DB.prepare('INSERT INTO eventos (plano_id, criado_em, tipo, detalhe) VALUES (?1, ?2, ?3, ?4)').bind(id, t, 'pediu ajuste', texto),
  ]);
  return lerPlano(env, id);
}

const SCHEMA_MEMORIA = {
  type: 'object',
  properties: {
    memoria: { type: 'string', description: 'A memória inteira, revisada, em tópicos com títulos ##' },
    mudancas: { type: 'array', items: { type: 'string' }, description: 'O que mudou na memória, frases curtas' },
  },
  required: ['memoria', 'mudancas'],
};

// Transforma correções e comentários em regra permanente.
async function aprender(env, texto, planoId) {
  texto = String(texto || '').trim();
  const mem = (await lerMemoria(env)).texto || '';
  let doPlano = '';
  if (planoId) {
    const p = await lerPlano(env, planoId);
    const ev = await env.DB.prepare('SELECT tipo, detalhe FROM eventos WHERE plano_id = ?1 ORDER BY id').bind(planoId).all();
    doPlano = `PLANO "${p.titulo}" (pedido: ${p.pedido}; dados: ${JSON.stringify(p.contexto.extraido)})\nCorreções feitas na lista:\n` +
      (ev.results.map(e => `- ${e.tipo}: ${e.detalhe}`).join('\n') || '(nenhuma)');
  }
  if (!texto && !doPlano) throw erro('Nada para aprender.');
  const { dados } = await gemini(env, {
    sistema: `Você mantém a MEMÓRIA do planejador da família do Josemar: as regras e costumes que valem para as próximas listas.
Reescreva a memória incorporando o que ele ensinou agora.
- Generalize: transforme o caso em regra reutilizável ("viagem de 2 noites: 3 camisetas de sair"), mas sem perder a quantidade que ele usou.
- Correção explícita dele vence regra antiga. Remova o que ficou contraditório.
- Detalhe de uma vez só não vira regra, a não ser que ele diga "sempre" ou "nunca".
- Mantenha tópicos curtos sob títulos ## (Quem é, Mala, Festa e churrasco, Antes de sair, Outros). No máximo 80 linhas.
- Não apague nada que ele não contradisse. Português do Brasil, sem travessão.`,
    conteudo: `MEMÓRIA ATUAL:\n${mem || '(vazia)'}\n\n${doPlano}\n\nO QUE ELE DISSE AGORA: ${texto || '(nada além das correções acima)'}`,
    schema: SCHEMA_MEMORIA,
    pensar: 'medium',
  });
  const salvo = await gravarMemoria(env, dados.memoria);
  return { ...salvo, mudancas: dados.mudancas || [] };
}

async function concluir(env, id, feedback) {
  feedback = String(feedback || '').trim();
  const t = agora().iso;
  await env.DB.prepare("UPDATE planos SET status = 'concluido', feedback = ?1, atualizado_em = ?2 WHERE id = ?3").bind(feedback || null, t, id).run();
  const aprendido = await aprender(env, feedback ? `Depois da viagem/evento: ${feedback}` : '', id);
  return { ok: true, ...aprendido };
}

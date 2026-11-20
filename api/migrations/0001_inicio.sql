-- Planejar com IA: planos (cada viagem/festa), eventos (suas correções) e memória (o que a IA aprendeu).
CREATE TABLE IF NOT EXISTS planos (
  id TEXT PRIMARY KEY,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  pedido TEXT NOT NULL,
  titulo TEXT,
  contexto TEXT,
  lista TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  feedback TEXT,
  modelo TEXT
);
CREATE INDEX IF NOT EXISTS planos_criado ON planos (criado_em DESC);

CREATE TABLE IF NOT EXISTS eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plano_id TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  tipo TEXT NOT NULL,
  detalhe TEXT
);
CREATE INDEX IF NOT EXISTS eventos_plano ON eventos (plano_id);

CREATE TABLE IF NOT EXISTS memoria (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  texto TEXT NOT NULL,
  atualizado_em TEXT
);

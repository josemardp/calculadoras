-- Desfazer: cada mudança de lista (edição sua ou ajuste da IA) guarda a versão anterior,
-- e cada mudança da memória guarda o texto anterior.
CREATE TABLE IF NOT EXISTS versoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plano_id TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  titulo TEXT,
  lista TEXT NOT NULL,
  pedido TEXT,
  contexto TEXT,
  motivo TEXT
);
CREATE INDEX IF NOT EXISTS versoes_plano ON versoes (plano_id, id DESC);

CREATE TABLE IF NOT EXISTS memoria_versoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  criado_em TEXT NOT NULL,
  texto TEXT NOT NULL
);

-- Histórico das calculadoras simples (mala, churrasco, festa).
-- Cada cálculo guarda os números que você digitou e a lista com as marcações.
CREATE TABLE IF NOT EXISTS calculos (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  titulo TEXT NOT NULL,
  entradas TEXT,
  grupos TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativo'
);
CREATE INDEX IF NOT EXISTS calculos_data ON calculos (status, criado_em DESC);

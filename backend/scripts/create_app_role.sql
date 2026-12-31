-- Usuário restrito que o site usa para acessar o banco (sujeito ao RLS).
-- Rodar como o dono do banco (no Neon: SQL Editor), depois das migrações. Pode ser repetido.
--
-- Antes de rodar, troque TROQUE_ESTA_SENHA por uma senha longa. Não salve o arquivo com ela.
-- Crie o usuário por aqui, não pelo painel do Neon: o do painel pode ignorar o RLS.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexus_app') THEN
    CREATE ROLE nexus_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

ALTER ROLE nexus_app PASSWORD 'TROQUE_ESTA_SENHA';

GRANT USAGE ON SCHEMA public TO nexus_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO nexus_app;
REVOKE ALL ON alembic_version FROM nexus_app;
-- as funções que somam ou enfileiram entre contas (migração 0003)
GRANT EXECUTE ON FUNCTION
  app_total_chunks(), app_questions_today(date), app_claim_document(interval),
  app_next_lease_seconds(), app_deleting_documents()
TO nexus_app;

-- tabelas e funções criadas por migrações futuras
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nexus_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO nexus_app;

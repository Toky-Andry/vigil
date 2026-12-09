BEGIN;

-- Supabase expose le schéma public par son API REST. L'API Vigil utilise une
-- connexion PostgreSQL directe avec le rôle propriétaire, qui contourne RLS.
-- Active RLS pour bloquer les rôles anon/authenticated de Supabase si l'API
-- Data est laissée ouverte par erreur.
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users', 'servers', 'metrics', 'alert_rules', 'incidents', 'experiments',
    'user_sessions', 'workspace_members', 'workspace_invitations',
    'email_verifications', 'oauth_accounts', 'oauth_signins',
    'account_deletions', 'password_resets', 'schema_migrations'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    END IF;
  END LOOP;
END $$;

-- Ces rôles existent uniquement sur Supabase. En local, le bloc est ignoré.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA public FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated';
  END IF;
END $$;

-- Les fonctions du schéma public sont exécutables par PUBLIC par défaut.
REVOKE ALL ON FUNCTION public.seed_workspace_rules(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.initialize_workspace() FROM PUBLIC;

COMMIT;

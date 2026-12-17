-- Résoudre les objets de Vigil avant ceux du schéma temporaire de l'appelant.
ALTER FUNCTION public.seed_workspace_rules(uuid) SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.initialize_workspace() SET search_path = pg_catalog, public, pg_temp;

-- La migration 012 retire les droits de PUBLIC mais laisse les droits
-- accordés directement à chaque rôle sur les deux fonctions internes.
DO $$
DECLARE
  target_role text;
BEGIN
  FOR target_role IN
    SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION public.seed_workspace_rules(uuid), public.initialize_workspace() FROM %I',
      target_role
    );
  END LOOP;
END $$;

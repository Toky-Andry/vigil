BEGIN;

-- Each user's ID also identifies the personal workspace they own.
LOCK TABLE users, servers, alert_rules IN SHARE ROW EXCLUSIVE MODE;
CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email));
ALTER TABLE servers ADD COLUMN workspace_id uuid REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE alert_rules ADD COLUMN workspace_id uuid REFERENCES users(id) ON DELETE CASCADE;
CREATE TABLE workspace_members (
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (workspace_id, user_id),
  CHECK (workspace_id <> user_id)
);
CREATE INDEX workspace_members_user_idx ON workspace_members (user_id);
CREATE TABLE workspace_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  token_hash text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  UNIQUE (workspace_id, email)
);

CREATE FUNCTION seed_workspace_rules(owner_id uuid) RETURNS void LANGUAGE sql AS $$
  INSERT INTO alert_rules (workspace_id, name, metric, threshold, duration_s, severity)
  VALUES (owner_id, 'CPU > 85 %', 'cpu_pct', 85, 300, 'warning'),
         (owner_id, 'RAM > 90 %', 'ram_pct', 90, 300, 'warning'),
         (owner_id, 'Disque > 90 %', 'disk_pct', 90, 600, 'critical');
$$;

DO $$
DECLARE
  legacy_owner uuid := (SELECT id FROM users ORDER BY created_at, id LIMIT 1);
BEGIN
  IF legacy_owner IS NULL THEN
    IF EXISTS (SELECT FROM servers) OR EXISTS (
      SELECT name, metric, operator, threshold, duration_s, severity, enabled FROM alert_rules
      EXCEPT SELECT * FROM (VALUES
        ('CPU > 85 %','cpu_pct','>',85,300,'warning',true),
        ('RAM > 90 %','ram_pct','>',90,300,'warning',true),
        ('Disque > 90 %','disk_pct','>',90,600,'critical',true)
      ) defaults
    ) THEN
      RAISE EXCEPTION 'Create the local administrator with user:create before migrating existing data';
    END IF;
    DELETE FROM alert_rules;
  ELSE
    UPDATE servers SET workspace_id = legacy_owner;
    UPDATE alert_rules SET workspace_id = legacy_owner;
    PERFORM seed_workspace_rules(id) FROM users WHERE id <> legacy_owner;
  END IF;
END $$;

ALTER TABLE servers ALTER COLUMN workspace_id SET NOT NULL;
ALTER TABLE servers DROP CONSTRAINT servers_name_key;
ALTER TABLE servers ADD UNIQUE (workspace_id, name);
ALTER TABLE alert_rules ALTER COLUMN workspace_id SET NOT NULL;
CREATE INDEX alert_rules_workspace_idx ON alert_rules (workspace_id);

CREATE FUNCTION initialize_workspace() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM seed_workspace_rules(NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER initialize_personal_workspace AFTER INSERT ON users
FOR EACH ROW EXECUTE FUNCTION initialize_workspace();

COMMIT;

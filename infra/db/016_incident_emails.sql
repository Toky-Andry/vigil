CREATE TABLE incident_subscriptions (
  workspace_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('critical','all')),
  recovery boolean NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);

-- A row records the opening and, if requested, the subsequent recovery.
CREATE TABLE incident_emails (
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL,
  incident_id uuid NOT NULL REFERENCES incidents ON DELETE CASCADE,
  PRIMARY KEY (incident_id, user_id),
  FOREIGN KEY (workspace_id,user_id) REFERENCES incident_subscriptions ON DELETE CASCADE,
  queued_at timestamptz NOT NULL DEFAULT now(),
  next_attempt timestamptz DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  opened_sent boolean NOT NULL DEFAULT false
);
CREATE INDEX incident_emails_due ON incident_emails(next_attempt) WHERE next_attempt IS NOT NULL;
CREATE INDEX incident_emails_recent ON incident_emails(user_id,queued_at);
ALTER TABLE incident_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON incident_subscriptions, incident_emails FROM PUBLIC;

CREATE FUNCTION schedule_incident_email() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'open' THEN
    INSERT INTO incident_emails(workspace_id,user_id,incident_id)
    SELECT p.workspace_id,p.user_id,NEW.id
    FROM servers s JOIN incident_subscriptions p USING (workspace_id)
    WHERE s.id=NEW.server_id AND s.revoked_at IS NULL
      AND (p.mode='all' OR NEW.severity='critical')
      AND NOT EXISTS (
        SELECT 1 FROM incident_emails e JOIN incidents i ON i.id=e.incident_id
        WHERE e.user_id=p.user_id AND e.queued_at > now()-interval '15 minutes'
          AND i.server_id=NEW.server_id AND i.method=NEW.method
          AND i.metric IS NOT DISTINCT FROM NEW.metric AND i.severity=NEW.severity
      );
  ELSIF TG_OP = 'UPDATE' AND NEW.status='resolved' AND OLD.status <> 'resolved' THEN
    UPDATE incident_emails SET next_attempt=now(), attempts=0
    WHERE incident_id=NEW.id AND opened_sent;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER schedule_incident_email AFTER INSERT OR UPDATE OF status ON incidents
FOR EACH ROW EXECUTE FUNCTION schedule_incident_email();

CREATE FUNCTION unsubscribe_removed_member() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  DELETE FROM incident_subscriptions WHERE workspace_id=OLD.workspace_id AND user_id=OLD.user_id;
  RETURN NULL;
END $$;
CREATE TRIGGER unsubscribe_removed_member AFTER DELETE ON workspace_members
FOR EACH ROW EXECUTE FUNCTION unsubscribe_removed_member();
REVOKE EXECUTE ON FUNCTION schedule_incident_email(), unsubscribe_removed_member() FROM PUBLIC;

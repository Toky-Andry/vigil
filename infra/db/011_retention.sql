CREATE INDEX IF NOT EXISTS metrics_server_ts_idx
  ON metrics (server_id, ts DESC);

CREATE INDEX IF NOT EXISTS incidents_server_detected_idx
  ON incidents (server_id, detected_at DESC);
-- Ownership is implicit: a personal workspace has the same ID as its owner.
ALTER TABLE workspace_members
  ADD COLUMN role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer', 'admin'));
ALTER TABLE workspace_invitations
  ADD COLUMN role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer', 'admin'));

-- Audit logs and ticket histories are append-only: block UPDATE and DELETE at
-- the database level so that even a bug in the application cannot alter them.
CREATE FUNCTION prevent_modification() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();
--> statement-breakpoint
CREATE TRIGGER ticket_histories_append_only
  BEFORE UPDATE OR DELETE ON ticket_histories
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();

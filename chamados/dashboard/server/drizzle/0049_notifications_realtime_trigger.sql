-- AS NOTIFICAÇÕES EM TEMPO REAL, PELO BANCO: toda linha nova em `audit.notifications` avisa o
-- canal `notifications` com o id da pessoa, venha de onde vier — de qualquer réplica da API, do
-- worker das rotinas (a versão nova), de uma carga feita direto no banco. Cada réplica ouve o
-- canal (`NotificationStreamService`) e empurra o sinal para quem está com o sistema aberto.
-- O `pg_notify` só sai no COMMIT, e o Postgres junta os avisos iguais da mesma transação: dez
-- notificações para a mesma pessoa viram um sinal só. Escrita à mão (`generate --custom`), no
-- molde da 0043 do Paralegal.
CREATE OR REPLACE FUNCTION "audit"."notify_notification_arrival"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('notifications', NEW.recipient_id);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
COMMENT ON FUNCTION "audit"."notify_notification_arrival"() IS 'Avisa o canal notifications, com o id da pessoa, a cada notificação gravada: é o que leva o sininho a se reler na hora.';--> statement-breakpoint
CREATE TRIGGER "notifications_arrival"
AFTER INSERT ON "audit"."notifications"
FOR EACH ROW EXECUTE FUNCTION "audit"."notify_notification_arrival"();

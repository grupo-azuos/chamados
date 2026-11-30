-- A DESCRIÇÃO DAS TABELAS DAS NOTIFICAÇÕES — o que aparece ao lado do nome no DBeaver.
-- Escrita à mão (`generate --custom`): o `drizzle-kit` não gera COMMENT. Não muda dado nenhum.
-- O schema `audit` passa a guardar também as notificações: a descrição dele diz isso agora.
COMMENT ON SCHEMA "audit" IS 'Histórico do que se fez no Chamados e as notificações que o sistema mandou a cada pessoa.';--> statement-breakpoint
COMMENT ON TABLE "audit"."notifications" IS 'O que o sistema avisou a cada pessoa no sininho: uma linha por pessoa por fato. Ler carimba read_at; nada se apaga.';--> statement-breakpoint
COMMENT ON TABLE "audit"."notification_settings" IS 'O que o sistema notifica, escolhido pelo administrador no perfil: um assunto por linha, ligado ou não e com o nível. Sem linha vale o padrão do catálogo.';

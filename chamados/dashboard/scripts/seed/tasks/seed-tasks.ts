import { sql } from 'drizzle-orm';

import { type DatabaseExecutor } from '../../../server/src/lib/db/db.type';
import { taskLinks, tasks } from '../../../server/src/lib/db/schema/tasks.schema';
import { openSeedDatabase, report } from '../seed.util';
import { getSystemTasksSeed } from './tasks.data';

export async function seedTasks(db: DatabaseExecutor): Promise<number> {
  const seed = getSystemTasksSeed();
  if (seed.tasks.length > 0) {
    await db
      .insert(tasks)
      .values(seed.tasks)
      .onConflictDoNothing({ target: tasks.id });
  }
  if (seed.links.length > 0) {
    await db
      .insert(taskLinks)
      .values(seed.links)
      .onConflictDoNothing({ target: taskLinks.id });
  }

  await syncIdSequences(db);

  return seed.tasks.length;
}

async function syncIdSequences(db: DatabaseExecutor): Promise<void> {
  await db.execute(
    sql`select setval(pg_get_serial_sequence('tasks.tasks', 'id'), coalesce((select max(id) from tasks.tasks), 0) + 1, false)`,
  );
  await db.execute(
    sql`select setval(pg_get_serial_sequence('tasks.task_links', 'id'), coalesce((select max(id) from tasks.task_links), 0) + 1, false)`,
  );
}

if (require.main === module) {
  void openSeedDatabase().then(async ({ db, close }) => {
    try {
      report('tarefas de Sistema e vínculos', await seedTasks(db));
    } finally {
      await close();
    }
  });
}

import type { TextRepoFile } from './staticAnalyzer';

export const SAMPLE_REPO_META = {
  repoName: 'pulse-tasks',
  owner: 'acme-labs',
  branch: 'main',
  description: 'A compact full-stack TypeScript task board and webhook dispatcher used to demonstrate live static and architectural analysis.',
};

export const SAMPLE_REPO_FILES: TextRepoFile[] = [
  {
    path: 'package.json',
    content: JSON.stringify(
      {
        name: 'pulse-tasks',
        description: 'Team task tracking API and React web workspace with webhook notifications',
        scripts: {
          dev: 'tsx src/server.ts',
          build: 'vite build',
          test: 'node --test',
        },
        dependencies: {
          express: '^4.21.2',
          react: '^19.0.1',
          'react-dom': '^19.0.1',
          zod: '^3.24.1',
        },
        devDependencies: {
          typescript: '^5.8.0',
          vite: '^6.2.0',
        },
      },
      null,
      2
    ),
  },
  {
    path: 'README.md',
    content: `# pulse-tasks

Full-stack TypeScript task board with real-time webhook notifications.

## Architecture
- \`src/server.ts\`: Express entry point mounting REST endpoints
- \`src/routes/tasks.ts\`: CRUD route handlers validated with Zod
- \`src/services/taskService.ts\`: Core domain workflow and state transitions
- \`src/services/webhookDispatcher.ts\`: Outbound webhook delivery with retry backoff
- \`src/db/store.ts\`: In-memory normalized store with JSON snapshot persistence
- \`src/client/App.tsx\`: React workspace consuming the task API`,
  },
  {
    path: 'src/types.ts',
    content: `export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface Task {
  id: string;
  title: string;
  notes: string;
  status: TaskStatus;
  assignee?: string;
  updatedAt: string;
}

export interface CreateTaskInput {
  title: string;
  notes?: string;
  assignee?: string;
}

export interface WebhookEvent {
  type: 'task.created' | 'task.updated' | 'task.deleted';
  payload: Task | { id: string };
  occurredAt: string;
}`,
  },
  {
    path: 'src/config.ts',
    content: `export interface AppConfig {
  port: number;
  webhookUrl: string | null;
  webhookSecret: string | null;
  maxTitleLength: number;
}

export function loadConfig(): AppConfig {
  return {
    port: Number(process.env.PORT ?? 4000),
    webhookUrl: process.env.WEBHOOK_URL?.trim() || null,
    webhookSecret: process.env.WEBHOOK_SECRET?.trim() || null,
    maxTitleLength: 120,
  };
}`,
  },
  {
    path: 'src/server.ts',
    content: `import express from 'express';
import { loadConfig } from './config';
import { createTaskRouter } from './routes/tasks';
import { createHealthRouter } from './routes/health';

const config = loadConfig();
const app = express();

app.use(express.json({ limit: '1mb' }));
app.use('/api/health', createHealthRouter());
app.use('/api/tasks', createTaskRouter(config));

app.listen(config.port, () => {
  console.log(\`pulse-tasks listening on :\${config.port}\`);
});`,
  },
  {
    path: 'src/routes/health.ts',
    content: `import { Router } from 'express';
import { getStoreStats } from '../db/store';

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const stats = getStoreStats();
    res.json({ ok: true, tasks: stats.totalTasks, lastUpdated: stats.lastUpdated });
  });

  return router;
}`,
  },
  {
    path: 'src/routes/tasks.ts',
    content: `import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config';
import { createTask, listTasks, transitionTask, removeTask } from '../services/taskService';

const createSchema = z.object({
  title: z.string().min(1).max(120),
  notes: z.string().max(1000).optional(),
  assignee: z.string().max(60).optional(),
});

const statusSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'done']),
});

export function createTaskRouter(config: AppConfig): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ items: listTasks() });
  });

  router.post('/', async (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid task payload' });
    }
    const created = await createTask(parsed.data, config);
    return res.status(201).json(created);
  });

  router.patch('/:id/status', async (req, res) => {
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const updated = await transitionTask(req.params.id, parsed.data.status, config);
    if (!updated) return res.status(404).json({ error: 'Task not found' });
    return res.json(updated);
  });

  router.delete('/:id', async (req, res) => {
    const deleted = await removeTask(req.params.id, config);
    if (!deleted) return res.status(404).json({ error: 'Task not found' });
    return res.status(204).end();
  });

  return router;
}`,
  },
  {
    path: 'src/services/taskService.ts',
    content: `import type { AppConfig } from '../config';
import type { CreateTaskInput, Task, TaskStatus } from '../types';
import { deleteTaskRecord, getAllTasks, saveTaskRecord } from '../db/store';
import { dispatchWebhook } from './webhookDispatcher';
import { formatAuditLine } from '../utils/format';

export function listTasks(): Task[] {
  return getAllTasks().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createTask(input: CreateTaskInput, config: AppConfig): Promise<Task> {
  const task: Task = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    notes: input.notes?.trim() ?? '',
    status: 'todo',
    assignee: input.assignee?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };

  saveTaskRecord(task);
  await dispatchWebhook({ type: 'task.created', payload: task, occurredAt: task.updatedAt }, config);
  console.log(formatAuditLine('created', task));
  return task;
}

export async function transitionTask(
  id: string,
  nextStatus: TaskStatus,
  config: AppConfig
): Promise<Task | null> {
  const existing = getAllTasks().find((t) => t.id === id);
  if (!existing) return null;

  const updated: Task = {
    ...existing,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };

  saveTaskRecord(updated);
  await dispatchWebhook({ type: 'task.updated', payload: updated, occurredAt: updated.updatedAt }, config);
  return updated;
}

export async function removeTask(id: string, config: AppConfig): Promise<boolean> {
  const ok = deleteTaskRecord(id);
  if (ok) {
    await dispatchWebhook(
      { type: 'task.deleted', payload: { id }, occurredAt: new Date().toISOString() },
      config
    );
  }
  return ok;
}`,
  },
  {
    path: 'src/services/webhookDispatcher.ts',
    content: `import type { AppConfig } from '../config';
import type { WebhookEvent } from '../types';
import { listTasks } from './taskService';

export async function dispatchWebhook(event: WebhookEvent, config: AppConfig): Promise<void> {
  if (!config.webhookUrl) return;

  const body = JSON.stringify({
    event: event.type,
    occurredAt: event.occurredAt,
    payload: event.payload,
    activeCount: listTasks().length,
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.webhookSecret) {
    headers['X-Pulse-Signature'] = config.webhookSecret;
  }

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(config.webhookUrl, { method: 'POST', headers, body });
      if (res.ok) return;
    } catch {
      if (attempt === 2) {
        console.warn('Webhook delivery failed after retries');
      }
    }
  }
}`,
  },
  {
    path: 'src/db/store.ts',
    content: `import fs from 'fs';
import path from 'path';
import type { Task } from '../types';

const SNAPSHOT_FILE = path.resolve(process.cwd(), '.pulse-tasks.json');
const records = new Map<string, Task>();
let lastUpdated = new Date().toISOString();

function persistSnapshot() {
  const payload = JSON.stringify(Array.from(records.values()), null, 2);
  fs.writeFileSync(SNAPSHOT_FILE, payload, 'utf-8');
}

export function getAllTasks(): Task[] {
  return Array.from(records.values());
}

export function saveTaskRecord(task: Task): void {
  records.set(task.id, task);
  lastUpdated = task.updatedAt;
  persistSnapshot();
}

export function deleteTaskRecord(id: string): boolean {
  const deleted = records.delete(id);
  if (deleted) {
    lastUpdated = new Date().toISOString();
    persistSnapshot();
  }
  return deleted;
}

export function getStoreStats() {
  return { totalTasks: records.size, lastUpdated };
}`,
  },
  {
    path: 'src/utils/format.ts',
    content: `import type { Task } from '../types';

export function formatAuditLine(action: string, task: Task): string {
  return \`[\${task.updatedAt}] \${action.toUpperCase()} \${task.id}: \${task.title}\`;
}

export function escapePreviewText(raw: string): string {
  return raw.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}`,
  },
  {
    path: 'src/utils/legacyNotes.ts',
    content: `// Legacy helper retained from an earlier markdown preview prototype.
export function renderLegacyBanner(container: HTMLElement, text: string): void {
  container.innerHTML = '<div class="banner">' + text + '</div>';
}`,
  },
  {
    path: 'src/client/api.ts',
    content: `import type { CreateTaskInput, Task, TaskStatus } from '../types';

export async function fetchTasks(): Promise<Task[]> {
  const res = await fetch('/api/tasks');
  if (!res.ok) throw new Error('Failed to load tasks');
  const data = (await res.json()) as { items: Task[] };
  return data.items;
}

export async function postTask(input: CreateTaskInput): Promise<Task> {
  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error('Failed to create task');
  return res.json();
}

export async function patchTaskStatus(id: string, status: TaskStatus): Promise<Task> {
  const res = await fetch(\`/api/tasks/\${encodeURIComponent(id)}/status\`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error('Failed to update task');
  return res.json();
}`,
  },
  {
    path: 'src/client/App.tsx',
    content: `import { useEffect, useState } from 'react';
import type { Task, TaskStatus } from '../types';
import { fetchTasks, patchTaskStatus, postTask } from './api';
import { TaskRow } from './TaskRow';

export function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');

  useEffect(() => {
    fetchTasks().then(setTasks).catch(console.error);
  }, []);

  async function handleCreate() {
    if (!title.trim()) return;
    const created = await postTask({ title });
    setTasks((prev) => [created, ...prev]);
    setTitle('');
  }

  async function handleStatus(id: string, status: TaskStatus) {
    const updated = await patchTaskStatus(id, status);
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
  }

  return (
    <main>
      <h1>Pulse Tasks</h1>
      <input value={title} onChange={(e) => setTitle(e.target.value)} />
      <button onClick={handleCreate}>Add Task</button>
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} onStatus={handleStatus} />
      ))}
    </main>
  );
}`,
  },
  {
    path: 'src/client/TaskRow.tsx',
    content: `import type { Task, TaskStatus } from '../types';

export function TaskRow({
  task,
  onStatus,
}: {
  task: Task;
  onStatus: (id: string, status: TaskStatus) => void;
}) {
  return (
    <div>
      <span>{task.title}</span>
      <select
        value={task.status}
        onChange={(e) => onStatus(task.id, e.target.value as TaskStatus)}
      >
        <option value="todo">To do</option>
        <option value="in_progress">In progress</option>
        <option value="done">Done</option>
      </select>
    </div>
  );
}`,
  },
];

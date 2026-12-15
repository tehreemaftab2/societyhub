import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { initializeSchema, seedDatabase } from './server/db.ts';
import { coreRouter } from './server/routes/coreRoutes.ts';
import { operationsRouter } from './server/routes/operationsRoutes.ts';
import { financeRouter } from './server/routes/financeRoutes.ts';

async function startServer(): Promise<void> {
  initializeSchema();
  seedDatabase();

  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  app.use('/api', coreRouter);
  app.use('/api', operationsRouter);
  app.use('/api', financeRouter);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SocietyHub server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SocietyHub server:', err);
  process.exit(1);
});

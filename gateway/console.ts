import express from 'express';
import path from 'node:path';

export function serveConsole(app: express.Express) {
  app.use('/assets', express.static(path.resolve('dist/assets'), { index: false }));
  app.get(['/', '/dashboard'], (_req, res) => res.sendFile(path.resolve('dist/index.html')));
}

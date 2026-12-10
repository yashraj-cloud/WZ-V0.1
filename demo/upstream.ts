import express from 'express';
export function demoUpstream(token: string) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (req.headers.authorization !== 'Bearer ' + token) return void res.status(401).json({ error: 'Protected service' });
    next();
  });
  app.post('/tickets/read', (req, res) => res.json({ ticketId: req.body.ticketId, subject: 'Login link expired', status: 'open' }));
  app.post('/tickets/export', (_req, res) => res.json({ exported: true }));
  app.post('/reports', (_req, res) => res.json({ accepted: true }));
  return app;
}

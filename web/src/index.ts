import { clubRouter } from './routes/club';
import { guard, secret } from './access';
import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { execScript, queryOne } from './db';
import { proxyRouter } from './routes/proxy';
import { referenceItemsRouter } from './routes/referenceItems';
import { recommendRouter } from './routes/recommend';
import { eventsRouter } from './routes/events';
import { webhookRouter } from './routes/webhooks';
import { conversionsRouter } from './routes/conversions';
import { profilesRouter } from './routes/profiles';
import { authRouter } from './routes/auth';
import { passportRecsRouter } from './routes/passportRecs';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

// --- Auto-migrate on startup ---
async function runMigrations() {
  // Try multiple possible locations for migration files
  const candidates = [
    path.resolve(__dirname, '../migrations'),      // from src/ (dev)
    path.resolve(__dirname, '../../migrations'),    // from dist/src/ (compiled)
  ];
  let migrationsDir = '';
  for (const dir of candidates) {
    if (fs.existsSync(dir)) { migrationsDir = dir; break; }
  }
  if (!migrationsDir) {
    console.log('[boot] No migrations directory found, skipping');
    return;
  }
  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
  for (const file of files) {
    try {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      await execScript(sql);
      console.log(`[boot] Migration applied: ${file}`);
    } catch (err: any) {
      // "already exists" is fine — means migration already ran
      if (!err.message?.includes('already exists')) {
        console.error(`[boot] Migration error in ${file}:`, err.message);
        if (Number(file.slice(0,3)) >= 8) throw err;
      }
    }
  }
}

// --- Auto-seed if tables are empty ---
async function seedIfEmpty() {
  try {
    const row = await queryOne<any>('SELECT COUNT(*) as cnt FROM merchants');
    if (row && Number(row.cnt) > 0) {
      console.log('[boot] Data already seeded, skipping');
      return;
    }
  } catch {
    console.log('[boot] Cannot check merchants table, skipping seed');
    return;
  }

  console.log('[boot] Seeding initial data...');
  try {
    const seedPath = path.resolve(__dirname, '../scripts/seed');
    if (fs.existsSync(seedPath + '.js')) {
      const { seed } = require(seedPath);
      await seed();
    } else {
      console.log('[boot] No compiled seed script found, skipping');
    }
  } catch (err: any) {
    console.error('[boot] Seed error:', err.message);
  }
}

export function makeApp() {
  const app = express();

  // Railway routes traffic through its edge proxy.
  if (process.env.RAILWAY_ENVIRONMENT) app.set('trust proxy',1);
  app.get('/ready', async (_req,res) => {
    try {
      await queryOne('SELECT b.uid,p.wear_review FROM club_bookmarks b CROSS JOIN profile_items p CROSS JOIN passport_people LIMIT 0');
      res.sendStatus(200);
    } catch { res.sendStatus(503); }
  });
  if (process.env.ZR_STAGING === '1') {
    app.use((req,res,next)=>{
      res.set('X-Robots-Tag','noindex, nofollow');
      if(req.path==='/') return res.redirect('/club#shop');
      if(!/^\/(club|profile|wardrobe|assets|api\/(club|auth|profiles|passport))(\/|$)/.test(req.path)) return res.sendStatus(404);
      next();
    });
  }
  app.use(['/club','/profile','/wardrobe','/api/club','/api/auth','/api/profiles','/api/passport','/api/conversions','/dashboard'],(req,res,next)=>{
    res.set({'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','X-Frame-Options':'DENY'});
    if(req.get('sec-fetch-site')==='cross-site' && req.method!=='GET')return res.sendStatus(403);
    next()
  });
  app.use('/club',express.static(path.resolve(__dirname,'../club'),{redirect:false,index:false}));
  app.get(['/club','/profile'],(_req,res)=>res.sendFile(path.resolve(__dirname,'../club/index.html')));
  app.use('/api/club',express.json({limit:'200kb'}),clubRouter);

  // CORS + Chrome Private Network Access.
  app.use((req, res, next) => {
    if (/^\/api\/(auth|profiles|passport|conversions)(\/|$)/i.test(req.path)) return next();
    const origin = req.headers.origin || '*';
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Private-Network', 'true');
    res.header('Access-Control-Allow-Headers', 'content-type, accept, origin, authorization');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/', (_req, res) => {
    res.json({ service: 'zero-returns', status: 'ok' });
  });

  // Merchant dashboard
  app.get('/dashboard', (_req, res) => {
    res.sendFile(path.resolve(__dirname, 'dashboard.html'));
  });

  // Shopify app proxy entry point.
  app.use('/proxy', proxyRouter);

  // Dev-only API routes
  app.use('/api/reference-items', referenceItemsRouter);
  app.use('/api/recommend', recommendRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/conversions', guard, conversionsRouter);
  app.use('/api/profiles', guard, profilesRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/passport', guard, passportRecsRouter);

  // Serve static assets (logos, etc.)
  app.get(['/assets/logo-dark.jpg','/assets/logo-light.jpg'],(req,res)=>res.sendFile(path.resolve(__dirname,path.basename(req.path))));

  // Older bookmarks share the same Passport, session and wardrobe as the event app.
  app.get('/wardrobe', (_req, res) => res.redirect(302, '/profile'));

  // Shopify webhooks (raw body for HMAC verification)
  app.use('/webhooks', webhookRouter);

  return app;
}

if (require.main === module) (async () => {
  secret();
  await runMigrations();
  if(process.env.ZR_STAGING !== '1') await seedIfEmpty();

  const app = makeApp();
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => {
    console.log(`[zero-returns] backend listening on http://localhost:${port}`);
    console.log(`  health:       GET  /`);
    console.log(`  dashboard:    http://localhost:${port}/dashboard`);
    console.log(`  proxy:        /proxy/*`);
    console.log(`  dev-only API: /api/*`);
  });
})();

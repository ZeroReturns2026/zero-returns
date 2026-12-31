import {describe} from '../fit';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { secret } from '../access';
import { rateLimit } from 'express-rate-limit';
import { query, queryOne } from '../db';

export const authRouter = Router();

authRouter.use((_req,res,next)=>{res.set('Cache-Control','no-store');next()});
authRouter.use(['/login','/register'],rateLimit({windowMs: 15*60000, limit: 15, skipSuccessfulRequests:true, message:{error:'Too many attempts. Try again later.'}}));
const JWT_EXPIRES_IN = '30d'; // Stay logged in for 30 days

interface AuthUser {
  id: number;
  email: string;
  password_hash: string;
  profile_id: number | null;
  created_at: string;
  last_login_at: string | null;
}

/**
 * POST /auth/register
 * Body: { email, password, firstName?, lastName? }
 */
authRouter.post('/register', async (req, res) => {
  try {
    const { email, password, firstName, lastName } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const normalEmail = email.toLowerCase().trim();
    if (normalEmail.length>254 || !/^\S+@\S+\.\S+$/.test(normalEmail)) return res.status(400).json({error:'Enter a valid email.'});
    if (password.length < 12 || Buffer.byteLength(password)>72) return res.status(400).json({error:'Use at least 12 characters and at most 72 bytes.'});
    const passwordHash = await bcrypt.hash(password,12);
    const invitation=typeof req.body.invitation==='string' && /^[0-9a-f-]{36}$/i.test(req.body.invitation)?req.body.invitation:null;
    // Never attach an unverified registration to a pre-existing profile.
    const shared=typeof req.body.sharedEvent==='string' ? req.body.sharedEvent:null;
    const user=await queryOne<AuthUser & {first_name:string,last_name:string}>(`
      WITH profile AS (
        INSERT INTO shopper_profiles(email,first_name,last_name,fit_preference)
        VALUES ($1,$2,$3,'standard') ON CONFLICT DO NOTHING RETURNING id,first_name,last_name
      ), account AS (
        INSERT INTO auth_users(email,password_hash,profile_id)
        SELECT $1,$4,id FROM profile RETURNING id,email,profile_id
      ), attributed AS (
        INSERT INTO club_passports(uid,source)
        SELECT a.id,e.id FROM account a CROSS JOIN club_events e
        WHERE e.id= (SELECT event FROM club_players WHERE token::text=$5)
          OR ($5 IS NULL AND e.id::text=$6) RETURNING uid
      ) SELECT account.*,profile.first_name,profile.last_name FROM account CROSS JOIN profile`,
      [normalEmail,String(firstName||'').slice(0,90),String(lastName||'').slice(0,90),passwordHash,invitation,shared]);
    if(!user)return res.status(409).json({error:'This address already has a profile. Sign in or contact the organizer for help.'});
    const profile={id:user.profile_id,email:user.email,first_name:user.first_name,last_name:user.last_name,height:'',weight:'',build_type:'',chest_measurement:'',fit_preference:'standard',polo_preferences:{area:'',shape:''}};
    // Generate JWT
    const token = jwt.sign(
      { userId: user!.id, email: normalEmail, profileId: profile.id },
      secret(),
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Load profile items
    const items = await query<any>(
      `SELECT * FROM profile_items WHERE profile_id = $1 ORDER BY is_primary DESC, id ASC`,
      [profile.id]
    );

    res.status(201).json({
      token,
      user: {
        id: user!.id,
        email: normalEmail,
        profileId: profile.id,
      },
      profile: {
        id: profile.id,
        email: profile.email,
        firstName: profile.first_name,
        lastName: profile.last_name,
        height: profile.height,
        weight: profile.weight,
        buildType: profile.build_type,
        chestMeasurement: profile.chest_measurement,
        fitPreference: profile.fit_preference,fitArea:profile.polo_preferences?.area,
        poloFit:profile.polo_preferences?.shape ? profile.fit_preference : (profile.fit_preference==='standard'?'':profile.fit_preference),
      },
      items: items.map((it: any) => ({
        id: it.id,
        pending: !!it.pending_label,review:it.wear_review??undefined,summary:it.wear_review?describe(it.wear_review):undefined,
        brand: it.brand,
        productName: it.product_name,
        sizeLabel: it.size_label,
        fitRating: it.fit_rating,
        isPrimary: !!it.is_primary,
      })),
    });
  } catch (err: any) {
    if(err.code==='23505')return res.status(409).json({error:'Please sign in.'}); console.error('[auth/register]',err.code);
    res.status(500).json({ error: 'Registration failed' });
  }
});

/**
 * POST /auth/login
 * Body: { email, password }
 */
authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalEmail = email.toLowerCase().trim();

    const user = await queryOne<AuthUser>(
      `SELECT * FROM auth_users WHERE email = $1`,
      [normalEmail]
    );

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Update last login
    await query(
      `UPDATE auth_users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [user.id]
    );

    // Generate JWT
    const token = jwt.sign(
      { userId: user.id, email: normalEmail, profileId: user.profile_id },
      secret(),
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Load profile + items
    const profile = await queryOne<any>(
      `SELECT * FROM shopper_profiles WHERE id = $1`,
      [user.profile_id]
    );

    const items = profile ? await query<any>(
      `SELECT * FROM profile_items WHERE profile_id = $1 ORDER BY is_primary DESC, id ASC`,
      [profile.id]
    ) : [];

    res.json({
      token,
      user: {
        id: user.id,
        email: normalEmail,
        profileId: user.profile_id,
      },
      profile: profile ? {
        id: profile.id,
        email: profile.email,
        firstName: profile.first_name,
        lastName: profile.last_name,
        height: profile.height,
        weight: profile.weight,
        buildType: profile.build_type,
        chestMeasurement: profile.chest_measurement,
        fitPreference: profile.fit_preference,fitArea:profile.polo_preferences?.area,
        poloFit:profile.polo_preferences?.shape ? profile.fit_preference : (profile.fit_preference==='standard'?'':profile.fit_preference),
      } : null,
      items: items.map((it: any) => ({
        id: it.id,
        pending: !!it.pending_label,review:it.wear_review??undefined,summary:it.wear_review?describe(it.wear_review):undefined,
        brand: it.brand,
        productName: it.product_name,
        sizeLabel: it.size_label,
        fitRating: it.fit_rating,
        isPrimary: !!it.is_primary,
      })),
    });
  } catch (err: any) {
    console.error('[auth/login]', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

/**
 * GET /auth/me
 * Header: Authorization: Bearer <token>
 * Returns the current user's profile and items
 */
authRouter.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const token = authHeader.split(' ')[1];
    let decoded: any;
    try {
      decoded = jwt.verify(token, secret());
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const user = await queryOne<AuthUser>(
      `SELECT * FROM auth_users WHERE id = $1`,
      [decoded.userId]
    );
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    const profile = await queryOne<any>(
      `SELECT * FROM shopper_profiles WHERE id = $1`,
      [user.profile_id]
    );

    const items = profile ? await query<any>(
      `SELECT * FROM profile_items WHERE profile_id = $1 ORDER BY is_primary DESC, id ASC`,
      [profile.id]
    ) : [];

    res.json({
      user: {
        id: user.id,
        email: user.email,
        profileId: user.profile_id,
      },
      profile: profile ? {
        id: profile.id,
        email: profile.email,
        firstName: profile.first_name,
        lastName: profile.last_name,
        height: profile.height,
        weight: profile.weight,
        buildType: profile.build_type,
        chestMeasurement: profile.chest_measurement,
        fitPreference: profile.fit_preference,fitArea:profile.polo_preferences?.area,
        poloFit:profile.polo_preferences?.shape ? profile.fit_preference : (profile.fit_preference==='standard'?'':profile.fit_preference),
      } : null,
      items: items.map((it: any) => ({
        id: it.id,
        pending: !!it.pending_label,review:it.wear_review??undefined,summary:it.wear_review?describe(it.wear_review):undefined,
        brand: it.brand,
        productName: it.product_name,
        sizeLabel: it.size_label,
        fitRating: it.fit_rating,
        isPrimary: !!it.is_primary,
      })),
    });
  } catch (err: any) {
    console.error('[auth/me]', err);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

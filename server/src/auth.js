import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'vruksh-sankalp-vtu-dev-secret-2026';

export function signToken(org) {
  return jwt.sign(
    {
      id: org.id,
      email: org.email,
      name: org.name,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in as a registered organization.' });
  }
  const token = header.slice(7);
  try {
    req.org = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

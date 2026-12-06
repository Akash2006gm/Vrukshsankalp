import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'vruksh-sankalp-vtu-dev-secret-2026';

// Signs a JWT containing both the organization id and the user's role/id
export function signToken(org, user = null) {
  return jwt.sign(
    {
      id: org.id,
      email: user?.email || org.email,
      name: org.name,
      userId: user?.id || null,
      userName: user?.name || org.coordinator_name || org.name,
      role: user?.role || 'coordinator',
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// Verifies the Bearer token and attaches req.org (legacy) and req.user (role-aware)
export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.org = payload;
    req.user = {
      id: payload.userId,
      organization_id: payload.id,
      email: payload.email,
      name: payload.userName || payload.name,
      role: payload.role || 'coordinator',
    };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

// Restricts a route to specific roles (e.g. 'coordinator', 'admin', 'caretaker')
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}

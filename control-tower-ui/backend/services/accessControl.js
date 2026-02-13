const ACCESS_LEVELS = {
  read: 1,
  write: 2,
  control: 3,
};

function normalizeEnvValue(value) {
  if (typeof value !== 'string') return '';
  return value.trim();
}

function buildTokenMap(env = process.env) {
  const tokens = new Map();

  const readToken = normalizeEnvValue(env.CONTROL_TOWER_READ_TOKEN);
  const writeToken = normalizeEnvValue(env.CONTROL_TOWER_WRITE_TOKEN);
  const controlToken = normalizeEnvValue(env.CONTROL_TOWER_CONTROL_TOKEN);
  const legacyToken = normalizeEnvValue(env.CONTROL_TOWER_API_TOKEN);

  if (readToken) tokens.set(readToken, { level: 'read', source: 'CONTROL_TOWER_READ_TOKEN' });
  if (writeToken) tokens.set(writeToken, { level: 'write', source: 'CONTROL_TOWER_WRITE_TOKEN' });
  if (controlToken) tokens.set(controlToken, { level: 'control', source: 'CONTROL_TOWER_CONTROL_TOKEN' });

  // Backwards compatibility with older single-token setups.
  if (legacyToken && !tokens.has(legacyToken)) {
    tokens.set(legacyToken, { level: 'control', source: 'CONTROL_TOWER_API_TOKEN' });
  }

  return tokens;
}

function getBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== 'string') return '';
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function createAccessControl(env = process.env) {
  const authDisabled = normalizeEnvValue(env.CONTROL_TOWER_AUTH_DISABLED).toLowerCase() === 'true';
  const tokenMap = buildTokenMap(env);
  const hasConfiguredToken = tokenMap.size > 0;

  function authMiddleware(req, res, next) {
    if (authDisabled) {
      req.auth = { level: 'control', source: 'CONTROL_TOWER_AUTH_DISABLED' };
      return next();
    }

    if (!hasConfiguredToken) {
      return res.status(500).json({
        error: 'Access control misconfigured',
        details: 'Set CONTROL_TOWER_READ_TOKEN / CONTROL_TOWER_WRITE_TOKEN / CONTROL_TOWER_CONTROL_TOKEN',
      });
    }

    const bearerToken = getBearerToken(req.headers.authorization);
    const apiKeyToken = normalizeEnvValue(req.headers['x-api-key']);
    const token = bearerToken || apiKeyToken;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const auth = tokenMap.get(token);
    if (!auth) {
      return res.status(401).json({ error: 'Invalid API token' });
    }

    req.auth = auth;
    return next();
  }

  function requirePermission(requiredLevel) {
    return (req, res, next) => {
      const currentLevel = req.auth?.level;
      if (!currentLevel || !ACCESS_LEVELS[currentLevel]) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!ACCESS_LEVELS[requiredLevel]) {
        return res.status(500).json({ error: 'Invalid permission configuration' });
      }

      if (ACCESS_LEVELS[currentLevel] < ACCESS_LEVELS[requiredLevel]) {
        return res.status(403).json({
          error: 'Insufficient permissions',
          details: `Requires ${requiredLevel} access`,
        });
      }

      return next();
    };
  }

  return {
    authMiddleware,
    requirePermission,
    summary: {
      authDisabled,
      hasConfiguredToken,
      tokenCount: tokenMap.size,
    },
  };
}

module.exports = {
  ACCESS_LEVELS,
  buildTokenMap,
  createAccessControl,
};

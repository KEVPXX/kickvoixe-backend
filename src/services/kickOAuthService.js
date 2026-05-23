const axios = require('axios');
const { generatePKCE, randomString } = require('../utils/encryption');
const logger = require('../utils/logger');

// Cache temporal de PKCE verifiers (en producción usar Redis)
const pkceCache = new Map();
const PKCE_TTL = 10 * 60 * 1000; // 10 minutos

// Cleanup automático
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of pkceCache.entries()) {
    if (now - value.createdAt > PKCE_TTL) {
      pkceCache.delete(key);
    }
  }
}, 60 * 1000);

const KICK_OAUTH_URL = 'https://id.kick.com/oauth';
const KICK_API_URL = 'https://api.kick.com/public/v1';

/**
 * Inicia el flow de OAuth generando URL de autorización
 */
const generateAuthUrl = () => {
  const state = randomString(16);
  const { codeVerifier, codeChallenge } = generatePKCE();
  
  // Guardar verifier para cuando regrese el callback
  pkceCache.set(state, {
    codeVerifier,
    createdAt: Date.now()
  });

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.KICK_CLIENT_ID,
    redirect_uri: process.env.KICK_REDIRECT_URI,
    state,
    scope: 'user:read channel:read events:subscribe',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256'
  });

  return {
    url: `${KICK_OAUTH_URL}/authorize?${params.toString()}`,
    state
  };
};

/**
 * Intercambia el code por tokens usando PKCE
 */
const exchangeCodeForTokens = async (code, state) => {
  const cachedPKCE = pkceCache.get(state);
  if (!cachedPKCE) {
    throw new Error('Invalid or expired state');
  }
  
  pkceCache.delete(state); // Single-use

  try {
    const response = await axios.post(
      `${KICK_OAUTH_URL}/token`,
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: process.env.KICK_REDIRECT_URI,
        client_id: process.env.KICK_CLIENT_ID,
        client_secret: process.env.KICK_CLIENT_SECRET,
        code_verifier: cachedPKCE.codeVerifier
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        timeout: 10000
      }
    );

    const { access_token, refresh_token, expires_in, scope, token_type } = response.data;

    return {
      accessToken: access_token,
      refreshToken: refresh_token,
      expiresAt: new Date(Date.now() + expires_in * 1000),
      scope,
      tokenType: token_type
    };
  } catch (err) {
    logger.error('Kick token exchange failed:', err.response?.data || err.message);
    throw new Error('Failed to exchange code for tokens');
  }
};

/**
 * Obtiene información del usuario de Kick usando el access token
 */
const getUserInfo = async (accessToken) => {
  try {
    const response = await axios.get(`${KICK_API_URL}/users`, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json'
      },
      timeout: 10000
    });

    const userData = response.data.data?.[0] || response.data;

    return {
      kickId: userData.user_id?.toString() || userData.id?.toString(),
      kickUsername: userData.name || userData.username,
      email: userData.email,
      profilePicture: userData.profile_picture,
      verified: !!userData.verified_at
    };
  } catch (err) {
    logger.error('Get Kick user info failed:', err.response?.data || err.message);
    throw new Error('Failed to fetch Kick user info');
  }
};

/**
 * Refresca el access token usando el refresh token
 */
const refreshAccessToken = async (refreshToken) => {
  try {
    const response = await axios.post(
      `${KICK_OAUTH_URL}/token`,
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: process.env.KICK_CLIENT_ID,
        client_secret: process.env.KICK_CLIENT_SECRET
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        timeout: 10000
      }
    );

    return {
      accessToken: response.data.access_token,
      refreshToken: response.data.refresh_token || refreshToken,
      expiresAt: new Date(Date.now() + response.data.expires_in * 1000)
    };
  } catch (err) {
    logger.error('Kick token refresh failed:', err.response?.data || err.message);
    throw new Error('Failed to refresh Kick token');
  }
};

/**
 * Revoca el token de Kick (para logout completo)
 */
const revokeToken = async (token) => {
  try {
    await axios.post(
      `${KICK_OAUTH_URL}/revoke`,
      new URLSearchParams({
        token,
        client_id: process.env.KICK_CLIENT_ID,
        client_secret: process.env.KICK_CLIENT_SECRET
      }).toString(),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 5000
      }
    );
    return true;
  } catch (err) {
    logger.warn('Kick token revoke failed:', err.message);
    return false;
  }
};

/**
 * Suscripción a eventos del canal del usuario (para alertas TTS)
 */
const subscribeToEvents = async (accessToken, broadcasterUserId, events = ['chat.message.sent', 'channel.subscription.new']) => {
  try {
    const response = await axios.post(
      `${KICK_API_URL}/events/subscriptions`,
      {
        broadcaster_user_id: broadcasterUserId,
        events: events.map(name => ({ name, version: 1 })),
        method: 'webhook'
      },
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    return response.data;
  } catch (err) {
    logger.error('Kick events subscription failed:', err.response?.data || err.message);
    throw new Error('Failed to subscribe to Kick events');
  }
};

module.exports = {
  generateAuthUrl,
  exchangeCodeForTokens,
  getUserInfo,
  refreshAccessToken,
  revokeToken,
  subscribeToEvents
};

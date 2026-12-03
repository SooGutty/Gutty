import { createRemoteJWKSet, jwtVerify } from 'jose';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createAdminVerifier(env, keySet) {
  const { ADMIN_TENANT_ID: tenant, ADMIN_CLIENT_ID: client, ADMIN_OBJECT_ID: admin } = env;
  if (![tenant, client, admin].every((value) => uuid.test(value || ''))) {
    console.error('Admin authentication is unavailable: configure tenant, client, and administrator object IDs.');
    return async () => 'misconfigured';
  }
  const tenantId = tenant.toLowerCase();
  const keys = keySet || createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`));
  return async (token) => {
    if (!token) return 'missing-token';
    if (typeof token !== 'string' || token.length > 16384) return 'invalid-token';
    try {
      const { payload } = await jwtVerify(token, keys, {
        algorithms: ['RS256'],
        audience: client,
        issuer: [`https://login.microsoftonline.com/${tenantId}/v2.0`, `https://sts.windows.net/${tenantId}/`],
        requiredClaims: ['exp', 'iat', 'iss', 'aud', 'tid', 'oid'],
      });
      if (typeof payload.tid !== 'string' || payload.tid.toLowerCase() !== tenantId) return 'wrong-tenant';
      if (typeof payload.oid !== 'string' || payload.oid.toLowerCase() !== admin.toLowerCase()) return 'wrong-user';
      return 'authorized';
    } catch (error) {
      console.error('Admin token verification failed:', error.message);
      return 'invalid-token';
    }
  };
}

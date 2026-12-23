import { FastifyInstance, FastifyRequest } from 'fastify';

export async function verifyClientShootSession(
  fastify: FastifyInstance,
  request: FastifyRequest,
  shootId: string,
): Promise<boolean> {
  try {
    await request.jwtVerify();
    const claims = request.user as { scope?: string; shootId?: string };
    return claims.scope === 'client-gallery' && claims.shootId === shootId;
  } catch {
    return false;
  }
}
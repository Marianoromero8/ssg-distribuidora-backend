import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { Role } from '../shared/types/enums';
import { UnauthorizedError } from '../shared/errors/UnauthorizedError';
import { UserRepository } from '../repositories/user.repository';

const userRepo = new UserRepository();

interface TokenPayload {
  id: string;
  email: string;
  role: Role;
}

// El token solo prueba quién es: el rol y si sigue activo se leen de la base en
// cada request, así un cambio de rol o una baja aplican al instante (sin esperar
// a que venza el token, que dura semanas).
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError('No token provided');
  }

  const token = authHeader.split(' ')[1];

  let decoded: TokenPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
  } catch {
    throw new UnauthorizedError('Token expired or invalid');
  }

  const user = await userRepo.findAuthInfo(decoded.id);
  if (!user || !user.isActive) throw new UnauthorizedError('Usuario inexistente o desactivado');
  req.user = { id: user.id, email: user.email, role: user.role };

  next();
}

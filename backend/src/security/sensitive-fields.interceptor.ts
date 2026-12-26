import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map } from 'rxjs/operators';
export function stripSensitiveFields(value: unknown, viewerId?: string, administrative = false): unknown {
  if (value instanceof Date || Buffer.isBuffer(value)) return value;
  if (Array.isArray(value)) return value.map(item => stripSensitiveFields(item, viewerId, administrative)).filter(item => item !== null);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (!administrative && record.isActive === false) return null;
    const privateAccount = administrative || (viewerId !== undefined && record.id === viewerId && 'hashpassword' in record);
    return Object.fromEntries(Object.entries(record)
      .filter(([key]) => !['hashpassword', 'password', 'oldpassword'].includes(key) && (privateAccount || !['email', 'phone'].includes(key)))
      .map(([key, item]) => [key, stripSensitiveFields(item, viewerId, administrative)]));
  }
  return value;
}
@Injectable()
export class SensitiveFieldsInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest();
    const administrative = request.user?.role === 'admin' && /^\/admin(?:\/|$)/.test(request.path || '');
    return next.handle().pipe(map(value => stripSensitiveFields(value, request.user?.id, administrative)));
  }
}

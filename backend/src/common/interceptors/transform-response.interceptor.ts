import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
  links?: Record<string, unknown>;
}

export interface ControllerResponseEnvelope<T> {
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
  links?: Record<string, unknown>;
}

function isResponseEnvelope<T>(
  value: unknown,
): value is ControllerResponseEnvelope<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'data' in value &&
    !('success' in value)
  );
}

@Injectable()
export class TransformResponseInterceptor<T> implements NestInterceptor<
  T,
  ApiSuccessResponse<T>
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiSuccessResponse<T>> {
    return next.handle().pipe(
      map((result) => {
        // File downloads are streamed as-is, not wrapped in the JSON envelope.
        if (result instanceof StreamableFile) {
          return result as unknown as ApiSuccessResponse<T>;
        }

        if (isResponseEnvelope<T>(result)) {
          const response: ApiSuccessResponse<T> = {
            success: true,
            message: result.message ?? 'Request successful',
            data: result.data,
          };
          if (result.meta !== undefined) {
            response.meta = result.meta;
          }
          if (result.links !== undefined) {
            response.links = result.links;
          }
          return response;
        }

        return {
          success: true,
          message: 'Request successful',
          data: result,
        };
      }),
    );
  }
}

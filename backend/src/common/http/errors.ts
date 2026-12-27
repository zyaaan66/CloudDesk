import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

export const fieldError = (field: string, message: string) =>
  new UnprocessableEntityException({
    message: 'The given data was invalid.',
    errors: { [field]: [message] },
  });

export const conflict = (message: string) => new ConflictException(message);
export const notFound = (what = 'Resource') =>
  new NotFoundException(`${what} not found`);
export const forbidden = (
  message = 'You do not have permission to perform this action.',
) => new ForbiddenException(message);

export const iso = (d: Date | null | undefined): string | null =>
  d ? d.toISOString() : null;

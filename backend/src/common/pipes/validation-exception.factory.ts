import { UnprocessableEntityException, ValidationError } from '@nestjs/common';

function flattenValidationErrors(
  validationErrors: ValidationError[],
  parentPath = '',
): Record<string, string[]> {
  const result: Record<string, string[]> = {};

  for (const error of validationErrors) {
    const fieldPath = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;

    if (error.constraints) {
      result[fieldPath] = Object.values(error.constraints);
    }

    if (error.children && error.children.length > 0) {
      const childErrors = flattenValidationErrors(error.children, fieldPath);
      Object.assign(result, childErrors);
    }
  }

  return result;
}

export function validationExceptionFactory(
  validationErrors: ValidationError[],
): UnprocessableEntityException {
  const errors = flattenValidationErrors(validationErrors);
  return new UnprocessableEntityException({
    message: 'Validation failed',
    errors,
  });
}

import { Injectable, NotFoundException, PipeTransform } from '@nestjs/common';

/** Route ids must be positive safe integers; anything else is a 404. */
@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    if (!/^\d{1,15}$/.test(value)) {
      throw new NotFoundException('Resource not found');
    }
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id < 1) {
      throw new NotFoundException('Resource not found');
    }
    return id;
  }
}

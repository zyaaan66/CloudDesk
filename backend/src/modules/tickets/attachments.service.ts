import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { can } from '../../common/auth/auth.types.js';
import {
  conflict,
  fieldError,
  forbidden,
  notFound,
} from '../../common/http/errors.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import { ticketAttachments, users } from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { FINAL_STATUSES } from './ticket.constants.js';
import { TicketsService } from './tickets.service.js';

/** Allowed types: extension -> canonical MIME type. No HTML/SVG/archives. */
const ALLOWED: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  txt: 'text/plain',
  log: 'text/plain',
  csv: 'text/csv',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const startsWith = (buf: Buffer, bytes: number[]) =>
  bytes.every((b, i) => buf[i] === b);

/** The first bytes must match the claimed type (the name is not trusted). */
export function contentMatchesExtension(ext: string, buf: Buffer): boolean {
  switch (ext) {
    case 'png':
      return startsWith(buf, [0x89, 0x50, 0x4e, 0x47]);
    case 'jpg':
    case 'jpeg':
      return startsWith(buf, [0xff, 0xd8, 0xff]);
    case 'gif':
      return buf.subarray(0, 4).toString('latin1') === 'GIF8';
    case 'webp':
      return (
        buf.subarray(0, 4).toString('latin1') === 'RIFF' &&
        buf.subarray(8, 12).toString('latin1') === 'WEBP'
      );
    case 'pdf':
      return buf.subarray(0, 5).toString('latin1') === '%PDF-';
    case 'docx':
    case 'xlsx':
      return startsWith(buf, [0x50, 0x4b, 0x03, 0x04]);
    case 'doc':
    case 'xls':
      return startsWith(buf, [0xd0, 0xcf, 0x11, 0xe0]);
    default:
      // Plain text formats: reject binary content.
      return !buf.subarray(0, 8192).includes(0);
  }
}

export function sanitizeFileName(raw: string): string {
  // Multer decodes names as latin1; restore UTF-8, drop paths/control chars.
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  const base = path.basename(decoded.replace(/\\/g, '/'));
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '_').trim();
  return (clean || 'file').slice(0, 255);
}

@Injectable()
export class AttachmentsService {
  private readonly root: string;

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    config: ConfigService,
    private readonly tickets: TicketsService,
    private readonly audit: AuditService,
  ) {
    this.root = path.resolve(config.getOrThrow<string>('STORAGE_DIR'));
  }

  private present(
    a: typeof ticketAttachments.$inferSelect,
    uploaderName: string | null,
  ) {
    return {
      id: a.id,
      ticket_id: a.ticketId,
      original_name: a.originalName,
      mime_type: a.mimeType,
      file_size: a.fileSize,
      uploaded_by: { id: a.uploadedBy, name: uploaderName },
      created_at: a.createdAt.toISOString(),
    };
  }

  async list(user: AuthUser, ticketId: number) {
    await this.tickets.assertVisible(user, ticketId);
    const rows = await this.db
      .select({ a: ticketAttachments, name: users.name })
      .from(ticketAttachments)
      .innerJoin(users, eq(users.id, ticketAttachments.uploadedBy))
      .where(eq(ticketAttachments.ticketId, ticketId))
      .orderBy(asc(ticketAttachments.createdAt));
    return rows.map((r) => this.present(r.a, r.name));
  }

  async upload(
    user: AuthUser,
    ticketId: number,
    file: Express.Multer.File | undefined,
  ) {
    const ticket = await this.tickets.assertVisible(user, ticketId);
    if (!file) throw fieldError('file', 'The file field is required.');
    if (FINAL_STATUSES.includes(ticket.statusCode)) {
      throw conflict('Attachments are closed on a finished ticket.');
    }

    const originalName = sanitizeFileName(file.originalname);
    const ext = path.extname(originalName).slice(1).toLowerCase();
    const mime = ALLOWED[ext];
    if (!mime) throw fieldError('file', 'This file type is not allowed.');
    if (file.size === 0) throw fieldError('file', 'The file is empty.');
    if (!contentMatchesExtension(ext, file.buffer)) {
      throw fieldError(
        'file',
        'The file content does not match its extension.',
      );
    }

    // Random server-side name: the client-supplied name never touches the disk.
    const relative = path.posix.join(
      'tickets',
      String(ticketId),
      `${randomUUID()}.${ext}`,
    );
    const absolute = path.join(this.root, ...relative.split('/'));
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer, { flag: 'wx' });

    try {
      const row = await this.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(ticketAttachments)
          .values({
            ticketId,
            uploadedBy: user.id,
            originalName,
            storagePath: relative,
            mimeType: mime,
            fileSize: file.size,
          })
          .returning();
        await this.tickets.addHistory(
          tx,
          ticketId,
          user.id,
          'attachment_added',
          `Attachment added: ${originalName}`,
        );
        await this.audit.log(
          {
            action: 'ticket.attachment_added',
            entityType: 'ticket',
            entityId: ticketId,
            newValues: {
              attachment_id: created.id,
              name: originalName,
              size: file.size,
            },
          },
          tx,
        );
        return created;
      });
      return this.present(row, user.name);
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
  }

  /** Resolves a stored file after checking the user may see the ticket. */
  async locate(user: AuthUser, ticketId: number, attachmentId: number) {
    await this.tickets.assertVisible(user, ticketId);
    const [row] = await this.db
      .select()
      .from(ticketAttachments)
      .where(
        and(
          eq(ticketAttachments.id, attachmentId),
          eq(ticketAttachments.ticketId, ticketId),
        ),
      );
    if (!row) throw notFound('Attachment');
    const absolute = path.resolve(this.root, ...row.storagePath.split('/'));
    if (!absolute.startsWith(this.root + path.sep))
      throw notFound('Attachment');
    return { row, absolute };
  }

  async remove(user: AuthUser, ticketId: number, attachmentId: number) {
    const ticket = await this.tickets.assertVisible(user, ticketId);
    const { row, absolute } = await this.locate(user, ticketId, attachmentId);
    const staff = can(user, 'tickets.update') && can(user, 'tickets.view_all');
    const own =
      row.uploadedBy === user.id && !FINAL_STATUSES.includes(ticket.statusCode);
    if (!staff && !own) throw forbidden();

    await this.db.transaction(async (tx) => {
      await tx
        .delete(ticketAttachments)
        .where(eq(ticketAttachments.id, row.id));
      await this.tickets.addHistory(
        tx,
        ticketId,
        user.id,
        'attachment_deleted',
        `Attachment removed: ${row.originalName}`,
      );
      await this.audit.log(
        {
          action: 'ticket.attachment_deleted',
          entityType: 'ticket',
          entityId: ticketId,
          oldValues: { attachment_id: row.id, name: row.originalName },
        },
        tx,
      );
    });
    await rm(absolute, { force: true });
  }
}

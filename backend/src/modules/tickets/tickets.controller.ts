import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { createReadStream } from 'node:fs';
import type { AuthUser } from '../../common/auth/auth.types.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/auth/decorators.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { AttachmentsService } from './attachments.service.js';
import {
  AssignTicketDto,
  ChangeStatusDto,
  CloseTicketDto,
  CommentDto,
  CreateTicketDto,
  ListTicketsQuery,
  ReasonDto,
  ResolveTicketDto,
  UnassignTicketDto,
  UpdateTicketDto,
} from './tickets.dto.js';
import { TicketsService } from './tickets.service.js';

@Controller('tickets')
@RequirePermissions('tickets.view')
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly attachments: AttachmentsService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query() q: ListTicketsQuery,
    @Req() req: Request,
  ) {
    const { rows, total } = await this.tickets.list(user, q);
    return paginated(req, 'Tickets retrieved successfully.', rows, total, q);
  }

  @Post()
  @RequirePermissions('tickets.create')
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateTicketDto) {
    return {
      message: 'Ticket created successfully.',
      data: await this.tickets.create(user, dto),
    };
  }

  @Get(':id')
  async show(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'Ticket retrieved successfully.',
      data: await this.tickets.show(user, id),
    };
  }

  @Put(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateTicketDto,
  ) {
    return {
      message: 'Ticket updated successfully.',
      data: await this.tickets.update(user, id, dto),
    };
  }

  @Patch(':id/status')
  @RequirePermissions('tickets.change_status')
  async status(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ChangeStatusDto,
  ) {
    return {
      message: 'Ticket status updated successfully.',
      data: await this.tickets.changeStatus(user, id, dto),
    };
  }

  @Post(':id/assign')
  @HttpCode(200)
  @RequirePermissions('tickets.assign')
  async assign(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: AssignTicketDto,
  ) {
    return {
      message: 'Ticket assigned successfully.',
      data: await this.tickets.assign(user, id, dto),
    };
  }

  @Post(':id/unassign')
  @HttpCode(200)
  @RequirePermissions('tickets.assign')
  async unassign(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UnassignTicketDto,
  ) {
    return {
      message: 'Ticket unassigned successfully.',
      data: await this.tickets.unassign(user, id, dto.notes),
    };
  }

  @Post(':id/resolve')
  @HttpCode(200)
  @RequirePermissions('tickets.resolve')
  async resolve(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ResolveTicketDto,
  ) {
    return {
      message: 'Ticket resolved successfully.',
      data: await this.tickets.resolve(user, id, dto.resolution_summary),
    };
  }

  @Post(':id/close')
  @HttpCode(200)
  @RequirePermissions('tickets.close')
  async close(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: CloseTicketDto,
  ) {
    return {
      message: 'Ticket closed successfully.',
      data: await this.tickets.close(user, id, dto.note),
    };
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @RequirePermissions('tickets.reopen')
  async reopen(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ReasonDto,
  ) {
    return {
      message: 'Ticket reopened successfully.',
      data: await this.tickets.reopen(user, id, dto.reason),
    };
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermissions('tickets.cancel')
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ReasonDto,
  ) {
    return {
      message: 'Ticket cancelled successfully.',
      data: await this.tickets.cancel(user, id, dto.reason),
    };
  }

  // ---- SLA pause / resume
  @Post(':id/sla/pause')
  @HttpCode(200)
  @RequirePermissions('sla.pause')
  async pauseSla(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ReasonDto,
  ) {
    return {
      message: 'SLA paused successfully.',
      data: await this.tickets.pauseSla(user, id, dto.reason),
    };
  }

  @Post(':id/sla/resume')
  @HttpCode(200)
  @RequirePermissions('sla.pause')
  async resumeSla(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'SLA resumed successfully.',
      data: await this.tickets.resumeSla(user, id),
    };
  }

  @Get(':id/sla/pauses')
  @RequirePermissions('sla.view')
  async pauses(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'SLA pauses retrieved successfully.',
      data: await this.tickets.slaPauses(user, id),
    };
  }

  // ---- comments / history
  @Get(':id/comments')
  async comments(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'Comments retrieved successfully.',
      data: await this.tickets.listComments(user, id),
    };
  }

  @Post(':id/comments')
  @RequirePermissions('tickets.comment')
  async addComment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: CommentDto,
  ) {
    return {
      message: 'Comment added successfully.',
      data: await this.tickets.addComment(user, id, dto),
    };
  }

  @Get(':id/history')
  async history(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'Ticket history retrieved successfully.',
      data: await this.tickets.history(user, id),
    };
  }

  // ---- attachments
  @Get(':id/attachments')
  @RequirePermissions('tickets.attachments')
  async attachmentList(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'Attachments retrieved successfully.',
      data: await this.attachments.list(user, id),
    };
  }

  @Post(':id/attachments')
  @RequirePermissions('tickets.attachments')
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return {
      message: 'Attachment uploaded successfully.',
      data: await this.attachments.upload(user, id, file),
    };
  }

  @Get(':id/attachments/:attachmentId/download')
  @RequirePermissions('tickets.attachments')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Param('attachmentId', ParseIdPipe) attachmentId: number,
  ) {
    const { row, absolute } = await this.attachments.locate(
      user,
      id,
      attachmentId,
    );
    return new StreamableFile(createReadStream(absolute), {
      type: row.mimeType,
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(row.originalName)}`,
    });
  }

  @Delete(':id/attachments/:attachmentId')
  @HttpCode(204)
  @RequirePermissions('tickets.attachments')
  async removeAttachment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Param('attachmentId', ParseIdPipe) attachmentId: number,
  ) {
    await this.attachments.remove(user, id, attachmentId);
  }
}

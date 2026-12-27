import {
  Controller,
  Get,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Min } from 'class-validator';
import type { Request, Response } from 'express';
import { RequirePermissions } from '../../common/auth/decorators.js';
import {
  offsetOf,
  paginated,
  PaginationQueryDto,
} from '../../common/http/pagination.js';
import { AuditService } from '../audit/audit.service.js';
import { ReportsService, toCsv } from './reports.service.js';
import type { ReportType } from './reports.service.js';

class ReportQuery {
  @IsOptional() @IsDateString() date_from?: string;
  @IsOptional() @IsDateString() date_to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) department_id?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) priority_id?: number;
  @IsOptional()
  @IsIn([
    'open',
    'assigned',
    'in_progress',
    'pending',
    'resolved',
    'closed',
    'cancelled',
  ])
  status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) technician_id?: number;
}

class TicketReportQuery extends PaginationQueryDto {
  @IsOptional() @IsDateString() date_from?: string;
  @IsOptional() @IsDateString() date_to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) department_id?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) priority_id?: number;
  @IsOptional()
  @IsIn([
    'open',
    'assigned',
    'in_progress',
    'pending',
    'resolved',
    'closed',
    'cancelled',
  ])
  status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) technician_id?: number;
}

class ExportQuery extends ReportQuery {
  @IsIn(['tickets', 'sla', 'assets', 'technicians', 'departments'])
  type!: ReportType;
  @IsOptional() @IsIn(['csv']) format = 'csv' as const;
}

@Controller('reports')
@RequirePermissions('reports.view')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
  ) {}

  @Get('tickets')
  async tickets(@Query() q: TicketReportQuery, @Req() req: Request) {
    const { summary, rows, total } = await this.reports.tickets(
      q,
      q.per_page,
      offsetOf(q),
    );
    const page = paginated(
      req,
      'Ticket report retrieved successfully.',
      rows,
      total,
      q,
    );
    return { ...page, summary };
  }

  @Get('sla')
  async sla(@Query() q: ReportQuery) {
    return {
      message: 'SLA report retrieved successfully.',
      data: await this.reports.sla(q),
    };
  }

  @Get('assets')
  async assets() {
    return {
      message: 'Asset report retrieved successfully.',
      data: await this.reports.assets(),
    };
  }

  @Get('technicians')
  async technicians(@Query() q: ReportQuery) {
    return {
      message: 'Technician report retrieved successfully.',
      data: await this.reports.technicians(q),
    };
  }

  @Get('departments')
  async departments(@Query() q: ReportQuery) {
    return {
      message: 'Department report retrieved successfully.',
      data: await this.reports.departments(q),
    };
  }

  @Get('export')
  @RequirePermissions('reports.export')
  async export(
    @Query() q: ExportQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rows = await this.reports.forExport(q.type, q);
    await this.audit.log({
      action: 'report.exported',
      entityType: 'report',
      newValues: { type: q.type, rows: rows.length },
    });
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(Buffer.from(toCsv(rows), 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="clouddesk-${q.type}-${stamp}.csv"`,
    });
  }
}

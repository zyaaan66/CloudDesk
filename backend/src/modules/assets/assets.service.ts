import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { can } from '../../common/auth/auth.types.js';
import type { Executor } from '../../common/db/executor.js';
import { conflict, fieldError, notFound } from '../../common/http/errors.js';
import { likePattern, offsetOf } from '../../common/http/pagination.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  assetAssignments,
  assetCategories,
  assetMaintenance,
  assets,
  users,
} from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type {
  AssetDto,
  AssetsQueryDto,
  AssignAssetDto,
  MaintenanceDto,
  ReturnAssetDto,
} from './assets.dto.js';

type AssetRow = typeof assets.$inferSelect;
const holder = alias(users, 'holder');

@Injectable()
export class AssetsService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // -------------------------------------------------------------- scope
  /** Users without `assets.view` only see assets currently held by them. */
  private scope(user: AuthUser) {
    if (can(user, 'assets.view')) return undefined;
    return sql`exists (select 1 from asset_assignments aa where aa.asset_id = ${assets.id}
      and aa.user_id = ${user.id} and aa.returned_at is null)`;
  }

  private query() {
    return this.db
      .select({
        a: assets,
        category: assetCategories.name,
        holderId: holder.id,
        holderName: holder.name,
        assignedAt: assetAssignments.assignedAt,
      })
      .from(assets)
      .innerJoin(assetCategories, eq(assetCategories.id, assets.categoryId))
      .leftJoin(
        assetAssignments,
        and(
          eq(assetAssignments.assetId, assets.id),
          isNull(assetAssignments.returnedAt),
        ),
      )
      .leftJoin(holder, eq(holder.id, assetAssignments.userId));
  }

  private present(r: {
    a: AssetRow;
    category: string;
    holderId: number | null;
    holderName: string | null;
    assignedAt: Date | null;
  }) {
    const a = r.a;
    return {
      id: a.id,
      asset_code: a.assetCode,
      category: { id: a.categoryId, name: r.category },
      brand: a.brand,
      model: a.model,
      serial_number: a.serialNumber,
      purchase_date: a.purchaseDate,
      warranty_expiration: a.warrantyExpiration,
      condition: a.condition,
      status: a.status,
      location: a.location,
      description: a.description,
      assigned_to: r.holderId
        ? {
            id: r.holderId,
            name: r.holderName,
            assigned_at: r.assignedAt ? r.assignedAt.toISOString() : null,
          }
        : null,
      created_at: a.createdAt.toISOString(),
      updated_at: a.updatedAt.toISOString(),
    };
  }

  // ------------------------------------------------------------ reading
  async list(user: AuthUser, q: AssetsQueryDto) {
    const where = and(
      isNull(assets.deletedAt),
      this.scope(user),
      q.status ? eq(assets.status, q.status) : undefined,
      q.category_id ? eq(assets.categoryId, q.category_id) : undefined,
      q.condition ? eq(assets.condition, q.condition) : undefined,
      q.assigned_to ? eq(assetAssignments.userId, q.assigned_to) : undefined,
      q.search
        ? or(
            ilike(assets.assetCode, likePattern(q.search)),
            ilike(assets.brand, likePattern(q.search)),
            ilike(assets.model, likePattern(q.search)),
            ilike(assets.serialNumber, likePattern(q.search)),
            ilike(assets.location, likePattern(q.search)),
          )
        : undefined,
    );
    const sortable = {
      asset_code: assets.assetCode,
      status: assets.status,
      condition: assets.condition,
      purchase_date: assets.purchaseDate,
      warranty_expiration: assets.warrantyExpiration,
      created_at: assets.createdAt,
    } as const;
    const col =
      sortable[q.sort_by as keyof typeof sortable] ?? assets.createdAt;
    const [rows, [{ total }]] = await Promise.all([
      this.query()
        .where(where)
        .orderBy(
          q.sort_direction === 'asc' ? asc(col) : desc(col),
          asc(assets.id),
        )
        .limit(q.per_page)
        .offset(offsetOf(q)),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(assets)
        .leftJoin(
          assetAssignments,
          and(
            eq(assetAssignments.assetId, assets.id),
            isNull(assetAssignments.returnedAt),
          ),
        )
        .where(where),
    ]);
    return { rows: rows.map((r) => this.present(r)), total };
  }

  async get(user: AuthUser, id: number) {
    const [row] = await this.query().where(
      and(eq(assets.id, id), isNull(assets.deletedAt), this.scope(user)),
    );
    if (!row) throw notFound('Asset');
    return this.present(row);
  }

  private async lock(tx: Executor, id: number): Promise<AssetRow> {
    const [row] = await tx
      .select()
      .from(assets)
      .where(and(eq(assets.id, id), isNull(assets.deletedAt)))
      .for('update');
    if (!row) throw notFound('Asset');
    return row;
  }

  private async activeAssignment(tx: Executor, assetId: number) {
    const [row] = await tx
      .select()
      .from(assetAssignments)
      .where(
        and(
          eq(assetAssignments.assetId, assetId),
          isNull(assetAssignments.returnedAt),
        ),
      );
    return row;
  }

  // ------------------------------------------------------------ writing
  private async assertCodeAndSerialFree(dto: AssetDto, exceptId?: number) {
    const code = dto.asset_code.trim();
    const [dupCode] = await this.db
      .select({ id: assets.id })
      .from(assets)
      .where(eq(assets.assetCode, code));
    if (dupCode && dupCode.id !== exceptId) {
      throw fieldError('asset_code', 'The asset code has already been taken.');
    }
    if (dto.serial_number) {
      const [dupSerial] = await this.db
        .select({ id: assets.id })
        .from(assets)
        .where(eq(assets.serialNumber, dto.serial_number.trim()));
      if (dupSerial && dupSerial.id !== exceptId) {
        throw fieldError(
          'serial_number',
          'The serial number has already been taken.',
        );
      }
    }
    const [cat] = await this.db
      .select({ id: assetCategories.id })
      .from(assetCategories)
      .where(eq(assetCategories.id, dto.category_id));
    if (!cat)
      throw fieldError('category_id', 'The selected category is invalid.');
    if (
      dto.purchase_date &&
      dto.warranty_expiration &&
      dto.warranty_expiration < dto.purchase_date
    ) {
      throw fieldError(
        'warranty_expiration',
        'The warranty cannot expire before the purchase date.',
      );
    }
  }

  async create(user: AuthUser, dto: AssetDto) {
    await this.assertCodeAndSerialFree(dto);
    const [row] = await this.db
      .insert(assets)
      .values({
        assetCode: dto.asset_code.trim(),
        categoryId: dto.category_id,
        brand: dto.brand ?? null,
        model: dto.model ?? null,
        serialNumber: dto.serial_number?.trim() || null,
        purchaseDate: dto.purchase_date ?? null,
        warrantyExpiration: dto.warranty_expiration ?? null,
        condition: dto.condition ?? 'good',
        status: 'available',
        location: dto.location ?? null,
        description: dto.description ?? null,
      })
      .returning({ id: assets.id });
    await this.audit.log({
      action: 'asset.created',
      entityType: 'asset',
      entityId: row.id,
      newValues: dto,
    });
    return this.get(user, row.id);
  }

  async update(user: AuthUser, id: number, dto: AssetDto) {
    const before = await this.get(user, id);
    await this.assertCodeAndSerialFree(dto, id);
    await this.db
      .update(assets)
      .set({
        assetCode: dto.asset_code.trim(),
        categoryId: dto.category_id,
        brand: dto.brand ?? null,
        model: dto.model ?? null,
        serialNumber: dto.serial_number?.trim() || null,
        purchaseDate: dto.purchase_date ?? null,
        warrantyExpiration: dto.warranty_expiration ?? null,
        condition: dto.condition ?? before.condition,
        location: dto.location ?? null,
        description: dto.description ?? null,
      })
      .where(eq(assets.id, id));
    const after = await this.get(user, id);
    await this.audit.log({
      action: 'asset.updated',
      entityType: 'asset',
      entityId: id,
      oldValues: before,
      newValues: after,
    });
    return after;
  }

  async setStatus(user: AuthUser, id: number, status: string, reason?: string) {
    await this.db.transaction(async (tx) => {
      const asset = await this.lock(tx, id);
      if (asset.status === 'retired')
        throw conflict('A retired asset cannot change status.');
      if (asset.status === status)
        throw conflict(`The asset is already ${status}.`);
      if (
        (await this.activeAssignment(tx, id)) ||
        asset.status === 'assigned'
      ) {
        throw conflict('Return the asset before changing its status.');
      }
      if (asset.status === 'maintenance' && status === 'available') {
        const [open] = await tx
          .select({ id: assetMaintenance.id })
          .from(assetMaintenance)
          .where(
            and(
              eq(assetMaintenance.assetId, id),
              isNull(assetMaintenance.completedAt),
            ),
          );
        if (open) throw conflict('Complete the open maintenance record first.');
      }
      await tx.update(assets).set({ status }).where(eq(assets.id, id));
      await this.audit.log(
        {
          action: 'asset.status_changed',
          entityType: 'asset',
          entityId: id,
          oldValues: { status: asset.status },
          newValues: { status, reason: reason ?? null },
        },
        tx,
      );
    });
    return this.get(user, id);
  }

  // -------------------------------------------------- assignment / return
  async assign(user: AuthUser, id: number, dto: AssignAssetDto) {
    await this.db.transaction(async (tx) => {
      const asset = await this.lock(tx, id);
      if (await this.activeAssignment(tx, id)) {
        throw conflict('The asset is already assigned to someone.');
      }
      if (asset.status !== 'available') {
        throw conflict(`An asset that is ${asset.status} cannot be assigned.`);
      }
      const [target] = await tx
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(
          and(
            eq(users.id, dto.user_id),
            isNull(users.deletedAt),
            eq(users.isActive, true),
          ),
        );
      if (!target) throw fieldError('user_id', 'The selected user is invalid.');

      const assignedAt = dto.assigned_at
        ? new Date(dto.assigned_at)
        : new Date();
      if (assignedAt.getTime() > Date.now() + 5 * 60_000) {
        throw fieldError(
          'assigned_at',
          'The assignment date cannot be in the future.',
        );
      }
      await tx.insert(assetAssignments).values({
        assetId: id,
        userId: dto.user_id,
        assignedBy: user.id,
        assignedAt,
        notes: dto.notes ?? null,
      });
      await tx
        .update(assets)
        .set({ status: 'assigned' })
        .where(eq(assets.id, id));
      await this.audit.log(
        {
          action: 'asset.assigned',
          entityType: 'asset',
          entityId: id,
          newValues: { user_id: dto.user_id, assigned_at: assignedAt },
        },
        tx,
      );
      await this.notifications.notify(
        [dto.user_id],
        {
          type: 'asset.assigned',
          title: 'Asset assigned to you',
          message: `${asset.assetCode} has been assigned to you`,
          data: { asset_id: id },
        },
        tx,
      );
    });
    return this.get(user, id);
  }

  async returnAsset(user: AuthUser, id: number, dto: ReturnAssetDto) {
    await this.db.transaction(async (tx) => {
      const asset = await this.lock(tx, id);
      const active = await this.activeAssignment(tx, id);
      if (!active) throw conflict('The asset is not currently assigned.');

      const returnedAt = dto.returned_at
        ? new Date(dto.returned_at)
        : new Date();
      if (returnedAt < active.assignedAt) {
        throw fieldError(
          'returned_at',
          'The return date cannot be before the assignment date.',
        );
      }
      if (returnedAt.getTime() > Date.now() + 5 * 60_000) {
        throw fieldError(
          'returned_at',
          'The return date cannot be in the future.',
        );
      }
      await tx
        .update(assetAssignments)
        .set({
          returnedAt,
          notes: dto.notes
            ? `${active.notes ? active.notes + '\n' : ''}${dto.notes}`
            : active.notes,
        })
        .where(eq(assetAssignments.id, active.id));
      await tx
        .update(assets)
        .set({ status: dto.status ?? 'available', condition: dto.condition })
        .where(eq(assets.id, id));
      await this.audit.log(
        {
          action: 'asset.returned',
          entityType: 'asset',
          entityId: id,
          oldValues: { condition: asset.condition },
          newValues: {
            condition: dto.condition,
            status: dto.status ?? 'available',
            returned_at: returnedAt,
          },
        },
        tx,
      );
      await this.notifications.notify(
        [active.userId].filter((x) => x !== user.id),
        {
          type: 'asset.returned',
          title: 'Asset returned',
          message: `${asset.assetCode} was recorded as returned`,
          data: { asset_id: id },
        },
        tx,
      );
    });
    return this.get(user, id);
  }

  async assignments(user: AuthUser, id: number) {
    await this.get(user, id);
    const assigner = alias(users, 'assigner');
    const rows = await this.db
      .select({
        a: assetAssignments,
        userName: users.name,
        byName: assigner.name,
      })
      .from(assetAssignments)
      .innerJoin(users, eq(users.id, assetAssignments.userId))
      .innerJoin(assigner, eq(assigner.id, assetAssignments.assignedBy))
      .where(eq(assetAssignments.assetId, id))
      .orderBy(desc(assetAssignments.assignedAt), desc(assetAssignments.id));
    return rows.map(({ a, userName, byName }) => ({
      id: a.id,
      user: { id: a.userId, name: userName },
      assigned_by: { id: a.assignedBy, name: byName },
      assigned_at: a.assignedAt.toISOString(),
      returned_at: a.returnedAt ? a.returnedAt.toISOString() : null,
      notes: a.notes,
    }));
  }

  // --------------------------------------------------------- maintenance
  private presentMaintenance(m: typeof assetMaintenance.$inferSelect) {
    return {
      id: m.id,
      asset_id: m.assetId,
      reported_by: m.reportedBy,
      performed_by: m.performedBy,
      maintenance_type: m.maintenanceType,
      description: m.description,
      cost: m.cost,
      started_at: m.startedAt.toISOString(),
      completed_at: m.completedAt ? m.completedAt.toISOString() : null,
    };
  }

  async maintenanceList(user: AuthUser, id: number) {
    await this.get(user, id);
    const rows = await this.db
      .select()
      .from(assetMaintenance)
      .where(eq(assetMaintenance.assetId, id))
      .orderBy(desc(assetMaintenance.startedAt), desc(assetMaintenance.id));
    return rows.map((m) => this.presentMaintenance(m));
  }

  private async assertPerformer(tx: Executor, id?: number) {
    if (!id) return;
    const [u] = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.id, id),
          isNull(users.deletedAt),
          eq(users.isActive, true),
        ),
      );
    if (!u) throw fieldError('performed_by', 'The selected user is invalid.');
  }

  async maintenanceCreate(user: AuthUser, id: number, dto: MaintenanceDto) {
    const created = await this.db.transaction(async (tx) => {
      const asset = await this.lock(tx, id);
      if (asset.status === 'retired')
        throw conflict('A retired asset cannot be maintained.');
      if (await this.activeAssignment(tx, id)) {
        throw conflict('Return the asset before sending it to maintenance.');
      }
      const [open] = await tx
        .select({ id: assetMaintenance.id })
        .from(assetMaintenance)
        .where(
          and(
            eq(assetMaintenance.assetId, id),
            isNull(assetMaintenance.completedAt),
          ),
        );
      if (open)
        throw conflict('The asset already has an open maintenance record.');
      await this.assertPerformer(tx, dto.performed_by);

      const startedAt = dto.started_at ? new Date(dto.started_at) : new Date();
      const completedAt = dto.completed_at ? new Date(dto.completed_at) : null;
      if (completedAt && completedAt < startedAt) {
        throw fieldError(
          'completed_at',
          'Completion cannot be before the start.',
        );
      }
      const [row] = await tx
        .insert(assetMaintenance)
        .values({
          assetId: id,
          reportedBy: user.id,
          performedBy: dto.performed_by ?? null,
          maintenanceType: dto.maintenance_type,
          description: dto.description,
          cost: dto.cost ?? null,
          startedAt,
          completedAt,
        })
        .returning();
      if (!completedAt) {
        await tx
          .update(assets)
          .set({ status: 'maintenance' })
          .where(eq(assets.id, id));
      }
      await this.audit.log(
        {
          action: 'asset.maintenance_created',
          entityType: 'asset',
          entityId: id,
          newValues: { maintenance_id: row.id, type: dto.maintenance_type },
        },
        tx,
      );
      return row;
    });
    return this.presentMaintenance(created);
  }

  async maintenanceUpdate(
    user: AuthUser,
    id: number,
    maintenanceId: number,
    dto: MaintenanceDto,
  ) {
    const updated = await this.db.transaction(async (tx) => {
      const asset = await this.lock(tx, id);
      const [m] = await tx
        .select()
        .from(assetMaintenance)
        .where(
          and(
            eq(assetMaintenance.id, maintenanceId),
            eq(assetMaintenance.assetId, id),
          ),
        )
        .for('update');
      if (!m) throw notFound('Maintenance record');
      await this.assertPerformer(tx, dto.performed_by);

      const startedAt = dto.started_at ? new Date(dto.started_at) : m.startedAt;
      const completedAt = dto.completed_at
        ? new Date(dto.completed_at)
        : m.completedAt;
      if (completedAt && completedAt < startedAt) {
        throw fieldError(
          'completed_at',
          'Completion cannot be before the start.',
        );
      }
      const [row] = await tx
        .update(assetMaintenance)
        .set({
          performedBy: dto.performed_by ?? m.performedBy,
          maintenanceType: dto.maintenance_type,
          description: dto.description,
          cost: dto.cost ?? m.cost,
          startedAt,
          completedAt,
        })
        .where(eq(assetMaintenance.id, maintenanceId))
        .returning();

      // Completing the open record puts the asset back into service.
      if (!m.completedAt && completedAt && asset.status === 'maintenance') {
        await tx
          .update(assets)
          .set({
            status: 'available',
            condition: dto.condition_after ?? asset.condition,
          })
          .where(eq(assets.id, id));
      }
      await this.audit.log(
        {
          action: 'asset.maintenance_updated',
          entityType: 'asset',
          entityId: id,
          newValues: {
            maintenance_id: maintenanceId,
            completed: !!completedAt,
          },
        },
        tx,
      );
      return row;
    });
    return this.presentMaintenance(updated);
  }
}

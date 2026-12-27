import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { and, asc, desc, eq, ilike, like, or, sql } from 'drizzle-orm';
import type { Request } from 'express';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { can } from '../../common/auth/auth.types.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/auth/decorators.js';
import { conflict, fieldError, notFound } from '../../common/http/errors.js';
import {
  likePattern,
  offsetOf,
  paginated,
  PaginationQueryDto,
} from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  knowledgeArticles,
  knowledgeCategories,
  users,
} from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';

class ArticlesQueryDto extends PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) category_id?: number;
  @IsOptional() @IsIn(['draft', 'published', 'archived']) status?: string;
}

class ArticleDto {
  @Type(() => Number) @IsInt() @Min(1) category_id!: number;
  @IsString() @IsNotEmpty() @MaxLength(200) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(100000) content!: string;
}

class KnowledgeCategoryDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsOptional() @IsString() description?: string;
}

export function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200);
  return base || 'article';
}

type ArticleRow = typeof knowledgeArticles.$inferSelect;

@Controller('knowledge')
@RequirePermissions('knowledge.view')
export class KnowledgeController {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
  ) {}

  private present(
    a: ArticleRow,
    extra: { category: string; author: string },
    full: boolean,
  ) {
    return {
      id: a.id,
      title: a.title,
      slug: a.slug,
      status: a.status,
      category: { id: a.categoryId, name: extra.category },
      author: { id: a.authorId, name: extra.author },
      ...(full ? { content: a.content } : { excerpt: a.content.slice(0, 200) }),
      published_at: a.publishedAt ? a.publishedAt.toISOString() : null,
      created_at: a.createdAt.toISOString(),
      updated_at: a.updatedAt.toISOString(),
    };
  }

  private async uniqueSlug(title: string): Promise<string> {
    const base = slugify(title);
    const rows = await this.db
      .select({ slug: knowledgeArticles.slug })
      .from(knowledgeArticles)
      .where(like(knowledgeArticles.slug, `${base}%`));
    const taken = new Set(rows.map((r) => r.slug));
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  }

  private readQuery() {
    return this.db
      .select({
        a: knowledgeArticles,
        category: knowledgeCategories.name,
        author: users.name,
      })
      .from(knowledgeArticles)
      .innerJoin(
        knowledgeCategories,
        eq(knowledgeCategories.id, knowledgeArticles.categoryId),
      )
      .innerJoin(users, eq(users.id, knowledgeArticles.authorId));
  }

  /** Readers without `knowledge.manage` only ever see published articles. */
  private visible(user: AuthUser) {
    return can(user, 'knowledge.manage')
      ? undefined
      : eq(knowledgeArticles.status, 'published');
  }

  private async load(user: AuthUser, id: number) {
    const [row] = await this.readQuery().where(
      and(eq(knowledgeArticles.id, id), this.visible(user)),
    );
    if (!row) throw notFound('Article');
    return row;
  }

  // ---- categories
  @Get('categories')
  async categories() {
    const rows = await this.db
      .select()
      .from(knowledgeCategories)
      .orderBy(asc(knowledgeCategories.name));
    return {
      message: 'Knowledge categories retrieved successfully.',
      data: rows.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
      })),
    };
  }

  @Post('categories')
  @RequirePermissions('knowledge.manage')
  async createCategory(@Body() dto: KnowledgeCategoryDto) {
    const name = dto.name.trim();
    const [dup] = await this.db
      .select({ id: knowledgeCategories.id })
      .from(knowledgeCategories)
      .where(eq(knowledgeCategories.name, name));
    if (dup) throw fieldError('name', 'The name has already been taken.');
    const [row] = await this.db
      .insert(knowledgeCategories)
      .values({ name, description: dto.description ?? null })
      .returning();
    await this.audit.log({
      action: 'knowledge_category.created',
      entityType: 'knowledge_category',
      entityId: row.id,
      newValues: dto,
    });
    return {
      message: 'Knowledge category created successfully.',
      data: { id: row.id, name: row.name, description: row.description },
    };
  }

  // ---- articles
  @Get('articles')
  async list(
    @CurrentUser() user: AuthUser,
    @Query() q: ArticlesQueryDto,
    @Req() req: Request,
  ) {
    const where = and(
      this.visible(user),
      q.status && can(user, 'knowledge.manage')
        ? eq(knowledgeArticles.status, q.status)
        : undefined,
      q.category_id
        ? eq(knowledgeArticles.categoryId, q.category_id)
        : undefined,
      q.search
        ? or(
            ilike(knowledgeArticles.title, likePattern(q.search)),
            ilike(knowledgeArticles.content, likePattern(q.search)),
          )
        : undefined,
    );
    const sortable = {
      title: knowledgeArticles.title,
      published_at: knowledgeArticles.publishedAt,
      created_at: knowledgeArticles.createdAt,
    } as const;
    const col =
      sortable[q.sort_by as keyof typeof sortable] ??
      knowledgeArticles.createdAt;
    const [rows, [{ total }]] = await Promise.all([
      this.readQuery()
        .where(where)
        .orderBy(
          q.sort_direction === 'asc' ? asc(col) : desc(col),
          desc(knowledgeArticles.id),
        )
        .limit(q.per_page)
        .offset(offsetOf(q)),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(knowledgeArticles)
        .where(where),
    ]);
    return paginated(
      req,
      'Articles retrieved successfully.',
      rows.map((r) => this.present(r.a, r, false)),
      total,
      q,
    );
  }

  @Post('articles')
  @RequirePermissions('knowledge.manage')
  async create(@CurrentUser() user: AuthUser, @Body() dto: ArticleDto) {
    const [cat] = await this.db
      .select({ id: knowledgeCategories.id })
      .from(knowledgeCategories)
      .where(eq(knowledgeCategories.id, dto.category_id));
    if (!cat)
      throw fieldError('category_id', 'The selected category is invalid.');
    const slug = await this.uniqueSlug(dto.title);
    const [row] = await this.db
      .insert(knowledgeArticles)
      .values({
        categoryId: dto.category_id,
        authorId: user.id,
        title: dto.title.trim(),
        slug,
        content: dto.content,
      })
      .returning({ id: knowledgeArticles.id });
    await this.audit.log({
      action: 'knowledge_article.created',
      entityType: 'knowledge_article',
      entityId: row.id,
      newValues: { title: dto.title, slug },
    });
    const loaded = await this.load(user, row.id);
    return {
      message: 'Article created successfully.',
      data: this.present(loaded.a, loaded, true),
    };
  }

  @Get('articles/:id')
  async show(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    const row = await this.load(user, id);
    return {
      message: 'Article retrieved successfully.',
      data: this.present(row.a, row, true),
    };
  }

  @Put('articles/:id')
  @RequirePermissions('knowledge.manage')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ArticleDto,
  ) {
    const before = await this.load(user, id);
    const [cat] = await this.db
      .select({ id: knowledgeCategories.id })
      .from(knowledgeCategories)
      .where(eq(knowledgeCategories.id, dto.category_id));
    if (!cat)
      throw fieldError('category_id', 'The selected category is invalid.');
    await this.db
      .update(knowledgeArticles)
      .set({
        categoryId: dto.category_id,
        title: dto.title.trim(),
        content: dto.content,
      })
      .where(eq(knowledgeArticles.id, id));
    await this.audit.log({
      action: 'knowledge_article.updated',
      entityType: 'knowledge_article',
      entityId: id,
      oldValues: { title: before.a.title },
      newValues: { title: dto.title },
    });
    const after = await this.load(user, id);
    return {
      message: 'Article updated successfully.',
      data: this.present(after.a, after, true),
    };
  }

  @Delete('articles/:id')
  @HttpCode(204)
  @RequirePermissions('knowledge.manage')
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    const before = await this.load(user, id);
    await this.db.delete(knowledgeArticles).where(eq(knowledgeArticles.id, id));
    await this.audit.log({
      action: 'knowledge_article.deleted',
      entityType: 'knowledge_article',
      entityId: id,
      oldValues: { title: before.a.title, status: before.a.status },
    });
  }

  private async transition(
    user: AuthUser,
    id: number,
    to: 'published' | 'archived',
  ) {
    const row = await this.load(user, id);
    if (row.a.status === to) throw conflict(`The article is already ${to}.`);
    if (to === 'archived' && row.a.status !== 'published') {
      throw conflict('Only published articles can be archived.');
    }
    await this.db
      .update(knowledgeArticles)
      .set({
        status: to,
        publishedAt: to === 'published' ? new Date() : row.a.publishedAt,
      })
      .where(eq(knowledgeArticles.id, id));
    await this.audit.log({
      action: `knowledge_article.${to === 'published' ? 'published' : 'archived'}`,
      entityType: 'knowledge_article',
      entityId: id,
      oldValues: { status: row.a.status },
      newValues: { status: to },
    });
    const after = await this.load(user, id);
    return this.present(after.a, after, true);
  }

  @Patch('articles/:id/publish')
  @RequirePermissions('knowledge.manage')
  async publish(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'Article published successfully.',
      data: await this.transition(user, id, 'published'),
    };
  }

  @Patch('articles/:id/archive')
  @RequirePermissions('knowledge.manage')
  async archive(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'Article archived successfully.',
      data: await this.transition(user, id, 'archived'),
    };
  }
}

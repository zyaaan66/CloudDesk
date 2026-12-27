"use client";

import { BookOpen, FolderPlus, MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { CardSkeleton, EmptyState, ErrorState, FetchingBar } from "@/components/ui/feedback";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TextField } from "@/components/forms/fields";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import { cx, formatDate } from "@/lib/format";
import {
  archiveArticle,
  createKnowledgeCategory,
  deleteArticle,
  getArticle,
  listArticles,
  listKnowledgeCategories,
  publishArticle,
} from "@/services/knowledge.service";
import type { KnowledgeArticle } from "@/types/domain";
import { ArticleEditorDialog } from "./article-editor-dialog";

const TONES = ["bg-blue-50 text-blue-700", "bg-emerald-50 text-emerald-700", "bg-amber-50 text-amber-700", "bg-rose-50 text-rose-700", "bg-violet-50 text-violet-700", "bg-slate-100 text-slate-700"];
const STATUS_TONE = { draft: "bg-amber-50 text-amber-700", published: "bg-emerald-50 text-emerald-700", archived: "bg-slate-100 text-slate-600" } as const;

export function KnowledgeView() {
  const { can } = useAuth();
  const manage = can("knowledge.manage");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [status, setStatus] = useState<"" | "draft" | "published" | "archived">("");
  const [page, setPage] = useState(1);
  const [reading, setReading] = useState<number | null>(null);
  const [editing, setEditing] = useState<KnowledgeArticle | "new" | null>(null);
  const [deleting, setDeleting] = useState<{ id: number; title: string } | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);

  const categories = useApiQuery("kb-categories", (s) => listKnowledgeCategories(s));
  const query = { page, per_page: 9, search: search || undefined, category_id: categoryId || undefined, status: status || undefined };
  const list = useApiQuery(`kb:${JSON.stringify(query)}`, (s) => listArticles(query, s));
  const reset = (fn: () => void) => { fn(); setPage(1); };

  const publish = useMutation(publishArticle, { successMessage: "Article published", onSuccess: list.reload });
  const archive = useMutation(archiveArticle, { successMessage: "Article archived", onSuccess: list.reload });
  const remove = useMutation((id: number) => deleteArticle(id), { successMessage: "Article deleted", onSuccess: () => { setDeleting(null); list.reload(); } });
  const addCategory = useMutation((name: string) => createKnowledgeCategory({ name }), { successMessage: "Category created", onSuccess: () => { setNewCategory(null); categories.reload(); } });

  return (
    <PageMotion>
      <PageHeader
        eyebrow="KNOWLEDGE"
        title="Knowledge Base"
        description="Give every employee a faster path to a solution."
        action={manage ? <div className="header-actions"><Button variant="secondary" icon={<FolderPlus size={16} />} onClick={() => setNewCategory("")}>New category</Button><Button icon={<Plus size={17} />} onClick={() => setEditing("new")}>New article</Button></div> : undefined}
      />
      <SectionCard className="knowledge-search">
        <div><span className="eyebrow">SELF-SERVICE SUPPORT</span><h2>What can we help you find?</h2><p>Search guides, troubleshooting steps, and answers from your IT team.</p></div>
        <SearchInput value={search} onChange={(v) => reset(() => setSearch(v))} placeholder="Search the knowledge base..." />
      </SectionCard>
      <div className="filter-tabs" style={{ flexWrap: "wrap" }}>
        <button className={categoryId === "" ? "active" : ""} onClick={() => reset(() => setCategoryId(""))}>All articles</button>
        {(categories.data ?? []).map((c) => <button key={c.id} className={categoryId === c.id ? "active" : ""} onClick={() => reset(() => setCategoryId(c.id))}>{c.name}</button>)}
      </div>
      {manage && (
        <div className="tabs-row">
          {([["", "Any status"], ["published", "Published"], ["draft", "Drafts"], ["archived", "Archived"]] as const).map(([value, label]) => (
            <button key={value} className={status === value ? "active" : ""} onClick={() => reset(() => setStatus(value))}>{label}</button>
          ))}
        </div>
      )}
      <FetchingBar active={list.fetching && !!list.data} />
      {list.error ? <div className="card"><ErrorState error={list.error} onRetry={list.reload} /></div> : !list.data ? (
        <div className="article-grid">{[0, 1, 2].map((i) => <CardSkeleton key={i} height={120} />)}</div>
      ) : list.data.rows.length === 0 ? (
        <div className="card"><EmptyState icon={BookOpen} title="No articles found" description={manage ? "Create the first article, or try a different search or category." : "Try a different search term or category."} action={manage ? <Button icon={<Plus size={16} />} onClick={() => setEditing("new")}>New article</Button> : undefined} /></div>
      ) : (
        <>
          <div className="article-grid">
            {list.data.rows.map((a) => (
              <div className="article-card" key={a.id} role="button" tabIndex={0} onClick={() => setReading(a.id)} onKeyDown={(e) => e.key === "Enter" && setReading(a.id)}>
                <div className="article-icon-wrap">
                  <span className={cx("article-icon", TONES[a.category.id % TONES.length])}><BookOpen size={19} /></span>
                  {manage && <span className={cx("badge", STATUS_TONE[a.status])}>{a.status}</span>}
                </div>
                <span className="article-category">{a.category.name}</span>
                <h3>{a.title}</h3>
                <p>{a.excerpt}</p>
                <div className="article-footer"><span>{a.author.name}</span><span>Updated {formatDate(a.updated_at)}</span></div>
              </div>
            ))}
          </div>
          <div className="card" style={{ marginTop: 13 }}><Pagination meta={list.data.meta} noun="articles" onPage={setPage} /></div>
        </>
      )}

      {reading !== null && <ArticleReader id={reading} manage={manage} onClose={() => setReading(null)}
        onEdit={(a) => { setReading(null); setEditing(a); }}
        onPublish={(id) => void publish.run(id).then(() => setReading(null))}
        onArchive={(id) => void archive.run(id).then(() => setReading(null))}
        onDelete={(a) => { setReading(null); setDeleting(a); }} busy={publish.pending || archive.pending} />}
      {editing && <ArticleEditorDialog article={editing === "new" ? null : editing} categories={categories.data ?? []} onClose={() => setEditing(null)} onSaved={list.reload} />}
      <ConfirmDialog open={!!deleting} danger title="Delete article" description={`Delete “${deleting?.title ?? ""}” permanently?`} confirmLabel="Delete" pending={remove.pending} onClose={() => setDeleting(null)} onConfirm={() => deleting && void remove.run(deleting.id)} />
      <Modal open={newCategory !== null} title="New knowledge category" onClose={() => setNewCategory(null)}>
        <div className="modal-body"><TextField label="Name" required value={newCategory ?? ""} onChange={(e) => setNewCategory(e.target.value)} maxLength={120} /></div>
        <div className="modal-footer"><Button variant="secondary" onClick={() => setNewCategory(null)}>Cancel</Button><Button disabled={!newCategory?.trim() || addCategory.pending} onClick={() => newCategory && void addCategory.run(newCategory.trim())}>Create</Button></div>
      </Modal>
    </PageMotion>
  );
}

function ArticleReader({ id, manage, busy, onClose, onEdit, onPublish, onArchive, onDelete }: { id: number; manage: boolean; busy: boolean; onClose: () => void; onEdit: (a: KnowledgeArticle) => void; onPublish: (id: number) => void; onArchive: (id: number) => void; onDelete: (a: KnowledgeArticle) => void }) {
  const query = useApiQuery(`kb-article:${id}`, (s) => getArticle(id, s));
  const a = query.data;
  return (
    <Modal open title={a?.title ?? "Article"} onClose={onClose} wide>
      {query.error ? <ErrorState error={query.error} onRetry={query.reload} /> : !a ? <div className="modal-body"><CardSkeleton height={160} /></div> : (
        <div className="article-detail">
          <div className="article-detail-meta"><span className="article-category">{a.category.name}</span><span>By {a.author.name}</span><span>Updated {formatDate(a.updated_at)}</span>{manage && <span className={cx("badge", STATUS_TONE[a.status])}>{a.status}</span>}</div>
          <p className="pre-wrap">{a.content}</p>
          {manage && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 18 }}>
              <Button variant="secondary" className="button-sm" icon={<MoreHorizontal size={14} />} onClick={() => onEdit(a)}>Edit</Button>
              {a.status !== "published" && <Button className="button-sm" disabled={busy} onClick={() => onPublish(a.id)}>Publish</Button>}
              {a.status === "published" && <Button variant="secondary" className="button-sm" disabled={busy} onClick={() => onArchive(a.id)}>Archive</Button>}
              <Button variant="danger" className="button-sm" onClick={() => onDelete(a)}>Delete</Button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

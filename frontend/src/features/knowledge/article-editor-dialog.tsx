"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormBanner } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { SelectField, TextAreaField, TextField } from "@/components/forms/fields";
import { useSubmit } from "@/hooks/use-submit";
import { createArticle, updateArticle } from "@/services/knowledge.service";
import type { KnowledgeArticle, KnowledgeCategory } from "@/types/domain";

export function ArticleEditorDialog({ article, categories, onClose, onSaved }: { article: KnowledgeArticle | null; categories: KnowledgeCategory[]; onClose: () => void; onSaved: () => void }) {
  const { pending, fieldErrors, message, submit, setFieldErrors } = useSubmit();
  const [title, setTitle] = useState(article?.title ?? "");
  const [content, setContent] = useState(article?.content ?? "");
  const [categoryId, setCategoryId] = useState(article?.category.id ?? 0);

  const save = async () => {
    const local: Record<string, string> = {};
    if (!title.trim()) local.title = "Enter a title";
    if (!content.trim()) local.content = "Write the article content";
    if (!categoryId) local.category_id = "Choose a category";
    setFieldErrors(local);
    if (Object.keys(local).length) return;
    const input = { category_id: categoryId, title: title.trim(), content };
    const ok = await submit(() => (article ? updateArticle(article.id, input) : createArticle(input)));
    if (ok) { toast.success(article ? "Article updated" : "Draft saved. Publish it to make it visible."); onSaved(); onClose(); }
  };

  return (
    <Modal open title={article ? "Edit article" : "New article"} onClose={onClose} wide>
      <div className="modal-body">
        <FormBanner message={message} />
        <TextField label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} error={fieldErrors.title} maxLength={200} />
        <SelectField label="Category" required value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} error={fieldErrors.category_id}>
          <option value={0}>Select category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
        <TextAreaField label="Content" required rows={12} value={content} onChange={(e) => setContent(e.target.value)} error={fieldErrors.content} />
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
        <Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </div>
    </Modal>
  );
}

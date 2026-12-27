import { apiRequest } from "@/lib/api-client";
import { queryString } from "@/lib/query-string";
import type {
  KnowledgeArticle,
  KnowledgeArticleSummary,
  KnowledgeCategory,
} from "@/types/domain";
import { toPage, type Page } from "./page";

export interface ArticleListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  category_id?: number;
  status?: "draft" | "published" | "archived";
}

export async function listArticles(query: ArticleListQuery, signal?: AbortSignal): Promise<Page<KnowledgeArticleSummary>> {
  return toPage(await apiRequest<KnowledgeArticleSummary[]>(`/knowledge/articles${queryString({ ...query })}`, { signal }));
}
export async function getArticle(id: number, signal?: AbortSignal) {
  return (await apiRequest<KnowledgeArticle>(`/knowledge/articles/${id}`, { signal })).data;
}
export async function listKnowledgeCategories(signal?: AbortSignal) {
  return (await apiRequest<KnowledgeCategory[]>("/knowledge/categories", { signal })).data;
}
export async function createKnowledgeCategory(input: { name: string; description?: string }) {
  return (await apiRequest<KnowledgeCategory>("/knowledge/categories", { method: "POST", body: input })).data;
}
export async function createArticle(input: { category_id: number; title: string; content: string }) {
  return (await apiRequest<KnowledgeArticle>("/knowledge/articles", { method: "POST", body: input })).data;
}
export async function updateArticle(id: number, input: { category_id: number; title: string; content: string }) {
  return (await apiRequest<KnowledgeArticle>(`/knowledge/articles/${id}`, { method: "PUT", body: input })).data;
}
export async function publishArticle(id: number) {
  return (await apiRequest<KnowledgeArticle>(`/knowledge/articles/${id}/publish`, { method: "PATCH", body: {} })).data;
}
export async function archiveArticle(id: number) {
  return (await apiRequest<KnowledgeArticle>(`/knowledge/articles/${id}/archive`, { method: "PATCH", body: {} })).data;
}
export async function deleteArticle(id: number) {
  await apiRequest<null>(`/knowledge/articles/${id}`, { method: "DELETE" });
}

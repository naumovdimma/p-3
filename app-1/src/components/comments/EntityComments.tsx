import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { RotateCcw, Send } from 'lucide-react';
import { useRole, ROLE_LABELS } from '@/contexts/RoleContext';
import { commentsApi, type CommentEntityType } from '@/services/api-extended';
import { toast } from 'sonner';

export interface EntityCommentsHandle { scrollIntoView: () => void }
interface Props { entityType: CommentEntityType; entityId: string | number; readOnly?: boolean; label?: string }
interface CommentRow { id: string; author_name: string; text: string; created_at: string }
const normalize = (value: string) => value?.includes('T') ? value : `${value?.replace(' ', 'T')}Z`;
const relative = (value: string) => { const minutes = Math.max(0, Math.floor((Date.now() - new Date(normalize(value)).getTime()) / 60000)); return minutes < 1 ? 'только что' : minutes < 60 ? `${minutes} мин. назад` : minutes < 1440 ? `${Math.floor(minutes / 60)} ч. назад` : `${Math.floor(minutes / 1440)} дн. назад`; };

export const EntityComments = forwardRef<EntityCommentsHandle, Props>(function EntityComments({ entityType, entityId, readOnly, label = 'Комментарии' }, ref) {
  const { role } = useRole();
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({ scrollIntoView: () => containerRef.current?.scrollIntoView({ behavior: 'smooth' }) }));
  const load = async () => { try { const rows = await commentsApi.getByTarget(entityType, entityId); setComments(rows.map((row) => ({ ...row, id: String(row.id), created_at: normalize(row.created_at || '') }))); setError(null); } catch { setError('Не удалось загрузить комментарии. Повторите попытку.'); } };
  useEffect(() => { void load(); }, [entityType, entityId]);
  const submit = async () => { const value = text.trim(); if (!value || sending) return; setSending(true); setError(null); try { const saved = await commentsApi.create({ entity_type: entityType, entity_id: entityId, author_name: ROLE_LABELS[role], author_role: role, text: value }); setComments((current) => [...current, { ...saved, id: String(saved.id), created_at: normalize(saved.created_at || new Date().toISOString()) }]); setText(''); } catch { setError('Комментарий не сохранён. Проверьте доступ и повторите попытку.'); toast.error('Не удалось сохранить комментарий'); } finally { setSending(false); } };
  return <div ref={containerRef} className="flex flex-col gap-3"><p className="typo-section-label">{label} ({comments.length})</p>{error && <div className="flex items-center justify-between rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"><span>{error}</span><Button variant="ghost" size="sm" onClick={() => void load()}><RotateCcw size={14} className="mr-1" />Повторить</Button></div>}{comments.length > 0 && <div className="flex max-h-[300px] flex-col gap-2 overflow-y-auto">{comments.map((comment) => <div key={comment.id} className="rounded-lg bg-muted/50 px-3 py-2"><div className="flex justify-between gap-2"><span className="typo-descriptor font-medium">{comment.author_name}</span><span className="typo-descriptor text-muted-foreground">{relative(comment.created_at)}</span></div><p className="typo-descriptor whitespace-pre-wrap">{comment.text}</p></div>)}</div>}{!readOnly && <div className="flex gap-2"><Textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="Написать комментарий..." disabled={sending} className="min-h-[40px] resize-none" /><Button size="icon" variant="ghost" disabled={!text.trim() || sending} onClick={() => void submit()}><Send size={16} /></Button></div>}</div>;
});

import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, MessageCircle, Send } from 'lucide-react';
import { toast } from 'sonner';
import type { PolicyAskResponse, PolicyDoc, PolicySource } from '@shared/api.interface';
import { policy } from '@/api';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';

const QUICK_QUESTIONS: string[] = ['差旅住宿标准是什么？', '报销流程需要哪些步骤？', '哪些发票可以报销？', '报销单被驳回怎么办？'];
const PAGE_SIZE: number = 6;

interface AnswerPanelProps { answer: PolicyAskResponse | null; }
const AnswerPanel: React.FC<AnswerPanelProps> = ({ answer }) => {
  if (answer === null) return <Empty className="py-8"><EmptyHeader><EmptyMedia variant="icon"><MessageCircle /></EmptyMedia><EmptyTitle>开始咨询政策</EmptyTitle><EmptyDescription>选择左侧问题或输入你的问题</EmptyDescription></EmptyHeader></Empty>;
  return <div className="space-y-5"><div className="whitespace-pre-wrap text-sm leading-7">{answer.answer}</div><div><p className="mb-2 text-sm font-medium">来源文档</p>{answer.sources.length === 0 ? <p className="text-sm text-muted-foreground">暂无来源文档</p> : <div className="flex flex-wrap gap-2">{answer.sources.map((source: PolicySource) => <span key={source.id} className="rounded-md border px-3 py-1.5 text-sm text-muted-foreground">{source.title}</span>)}</div>}</div></div>;
};

interface DocsPanelProps { docs: PolicyDoc[]; loading: boolean; error: string | null; }
const DocsPanel: React.FC<DocsPanelProps> = ({ docs, loading, error }) => {
  if (loading) return <div className="flex justify-center py-10"><Spinner className="size-6 text-primary" /></div>;
  if (error !== null) return <Alert variant="destructive"><AlertTitle>政策库加载失败</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>;
  if (docs.length === 0) return <Empty className="py-8"><EmptyHeader><EmptyMedia variant="icon"><BookOpen /></EmptyMedia><EmptyTitle>暂无政策文档</EmptyTitle><EmptyDescription>管理员尚未发布可用政策</EmptyDescription></EmptyHeader></Empty>;
  return <div className="space-y-3">{docs.map((doc: PolicyDoc) => <div key={doc.id} className="rounded-lg border p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-medium">{doc.title}</h3>{doc.category !== null && <span className="text-xs text-muted-foreground">{doc.category}</span>}</div><p className="mt-2 line-clamp-2 whitespace-pre-wrap text-sm text-muted-foreground">{doc.content}</p></div>)}</div>;
};

const PolicyPage: React.FC = () => {
  const [question, setQuestion] = useState<string>('');
  const [answer, setAnswer] = useState<PolicyAskResponse | null>(null);
  const [asking, setAsking] = useState<boolean>(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [docs, setDocs] = useState<PolicyDoc[]>([]);
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [docsLoading, setDocsLoading] = useState<boolean>(true);
  const [docsError, setDocsError] = useState<string | null>(null);

  useEffect(() => {
    const loadDocs = async (): Promise<void> => {
      setDocsLoading(true); setDocsError(null);
      try { const response = await policy.listPolicyDocs(page, PAGE_SIZE); setDocs(response.items); setTotal(response.total); }
      catch (loadError: unknown) { setDocsError(loadError instanceof Error ? loadError.message : '政策库加载失败'); }
      finally { setDocsLoading(false); }
    };
    void loadDocs();
  }, [page]);

  const ask = async (value: string): Promise<void> => {
    const trimmed: string = value.trim();
    if (trimmed.length === 0) {
      const message: string = '请输入要咨询的问题';
      setAskError(message);
      toast.error(message);
      return;
    }
    setQuestion(trimmed); setAsking(true); setAskError(null);
    try { setAnswer(await policy.askPolicy({ question: trimmed })); }
    catch (askLoadError: unknown) {
      const message: string = askLoadError instanceof Error ? askLoadError.message : '政策问答失败';
      setAskError(message);
      toast.error(message);
    }
    finally { setAsking(false); }
  };
  const totalPages: number = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  return <main className="min-h-screen bg-muted/30 p-4 md:p-8"><div className="mx-auto max-w-7xl space-y-6"><div><h1 className="text-3xl font-semibold tracking-tight">政策中心</h1><p className="mt-1 text-muted-foreground">查询报销政策，快速获得合规指引</p></div><div className="grid gap-6 lg:grid-cols-[260px_1fr]">
    <Card className="h-fit"><CardHeader><CardTitle className="text-lg">常见问题</CardTitle></CardHeader><CardContent className="space-y-2">{QUICK_QUESTIONS.map((item: string) => <Button key={item} variant="outline" className="h-auto w-full justify-start whitespace-normal py-3 text-left" onClick={() => void ask(item)} disabled={asking}>{item}</Button>)}</CardContent></Card>
    <Card><CardHeader><CardTitle className="text-lg">智能问答</CardTitle></CardHeader><CardContent className="space-y-5"><div className="flex gap-2"><Input value={question} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuestion(event.target.value)} onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter') void ask(question); }} placeholder="请输入政策问题" disabled={asking} /><Button onClick={() => void ask(question)} disabled={asking} aria-label="发送问题">{asking ? <Spinner /> : <Send className="size-4" />}<span className="ml-2">发送</span></Button></div>{askError !== null && <Alert variant="destructive"><AlertTitle>问答失败</AlertTitle><AlertDescription>{askError}</AlertDescription></Alert>}<AnswerPanel answer={answer} /></CardContent></Card>
  </div><Card><CardHeader><CardTitle className="text-lg">政策库</CardTitle></CardHeader><CardContent><DocsPanel docs={docs} loading={docsLoading} error={docsError} /><div className="mt-5 flex items-center justify-between border-t pt-4"><span className="text-sm text-muted-foreground">第 {page} / {totalPages} 页</span><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage((current: number) => current - 1)} disabled={page <= 1 || docsLoading}><ChevronLeft className="size-4" />上一页</Button><Button variant="outline" size="sm" onClick={() => setPage((current: number) => current + 1)} disabled={page >= totalPages || docsLoading}>下一页<ChevronRight className="size-4" /></Button></div></div></CardContent></Card></div></main>;
};

export default PolicyPage;

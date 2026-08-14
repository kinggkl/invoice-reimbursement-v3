import React from 'react';
import { Link } from 'react-router-dom';
import { Home, ShieldX } from 'lucide-react';
import { Button } from '@/components/ui/button';

const UnauthorizedPage: React.FC = () => (
  <main className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
    <div className="flex max-w-md flex-col items-center text-center">
      <div className="rounded-full bg-destructive/10 p-5 text-destructive"><ShieldX className="size-10" /></div>
      <h1 className="mt-6 text-2xl font-semibold">暂无访问权限</h1>
      <p className="mt-2 text-muted-foreground">你暂时没有访问此页面的权限，请联系管理员分配相应角色。</p>
      <Button asChild className="mt-6"><Link to="/"><Home className="mr-2 size-4" />返回首页</Link></Button>
    </div>
  </main>
);

export default UnauthorizedPage;

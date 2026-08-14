import React, { useEffect, useState } from 'react';
import { BarChart3, BriefcaseBusiness, ChevronDown, ClipboardCheck, FileText, LayoutDashboard, MessageCircleQuestion, ReceiptText, Settings, Sparkles } from 'lucide-react';
import { CanRole, useAuth } from '@lark-apaas/client-toolkit/auth';
import { useAppInfo } from '@lark-apaas/client-toolkit/hooks/useAppInfo';
import { useCurrentUserProfile } from '@lark-apaas/client-toolkit/hooks/useCurrentUserProfile';
import { NavLink, Outlet } from 'react-router-dom';
import { APP_ROLES, type NavCountsResponse } from '@shared/api.interface';
import { dashboard } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { UserDisplay } from '@/components/business-ui/user-display';

interface MenuLinkProps {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
  count?: number;
}

const MenuLink: React.FC<MenuLinkProps> = ({ to, label, icon, end, count }) => (
  <NavLink
    to={to}
    end={end}
    className={({ isActive }: { isActive: boolean }) =>
      `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`
    }
  >
    {icon}<span className="flex-1">{label}</span>
    {count !== undefined && count > 0 && <Badge variant="secondary" className="h-5 min-w-5 justify-center px-1 text-xs">{count}</Badge>}
  </NavLink>
);

const Layout = () => {
  const appInfo = useAppInfo();
  const profile = useCurrentUserProfile();
  const { isLoading } = useAuth();
  const [counts, setCounts] = useState<NavCountsResponse>({ toApproveCount: 0, financeQueueCount: 0 });

  useEffect(() => {
    if (isLoading) return;
    void dashboard.getNavCounts().then(setCounts).catch(() => undefined);
  }, [isLoading]);

  return (
    <div className="flex min-h-screen bg-muted/30">
      <aside className="hidden w-64 shrink-0 border-r bg-card p-4 md:block">
        <div className="mb-8 flex items-center gap-3 px-2">
          {appInfo.appLogo ? <img src={appInfo.appLogo} alt={appInfo.appName} className="size-9 rounded-lg" /> : <div className="rounded-lg bg-primary p-2 text-primary-foreground"><ReceiptText className="size-5" /></div>}
          <div className="min-w-0"><p className="truncate font-semibold">{appInfo.appName || '发票报销系统'}</p><p className="text-xs text-muted-foreground">财务管理平台</p></div>
        </div>
        <nav className="space-y-1">
          <MenuLink to="/" label="仪表盘" icon={<LayoutDashboard className="size-4" />} end />
          <MenuLink to="/invoices" label="发票库" icon={<FileText className="size-4" />} />
          <MenuLink to="/smart-submit" label="智能提交" icon={<Sparkles className="size-4" />} />
          <MenuLink to="/reimbursements" label="报销单" icon={<ReceiptText className="size-4" />} />
          <CanRole roles={[APP_ROLES.approver]} fallback={null}><MenuLink to="/approval" label="审批" icon={<ClipboardCheck className="size-4" />} count={counts.toApproveCount} /></CanRole>
          <CanRole roles={[APP_ROLES.finance, APP_ROLES.admin]} fallback={null}><MenuLink to="/finance" label="财务" icon={<BriefcaseBusiness className="size-4" />} count={counts.financeQueueCount} /></CanRole>
          <MenuLink to="/policy" label="政策问答" icon={<MessageCircleQuestion className="size-4" />} />
          <CanRole roles={[APP_ROLES.admin]} fallback={null}>
            <div className="pt-3"><p className="px-3 pb-2 text-xs font-medium text-muted-foreground">管理</p><div className="space-y-1 pl-2"><MenuLink to="/admin/rules" label="审批规则" icon={<Settings className="size-4" />} /><MenuLink to="/admin/departments" label="部门配置" icon={<Settings className="size-4" />} /><MenuLink to="/admin/compliance-rules" label="合规规则" icon={<Settings className="size-4" />} /><MenuLink to="/admin/policy-docs" label="政策文档" icon={<Settings className="size-4" />} /><MenuLink to="/admin/settings" label="系统设置" icon={<Settings className="size-4" />} /></div></div>
          </CanRole>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex h-16 items-center justify-between border-b bg-card px-4 md:px-8">
          <div className="flex items-center gap-2 font-semibold md:hidden"><ReceiptText className="size-5 text-primary" />{appInfo.appName || '发票报销系统'}</div>
          <div className="ml-auto flex items-center gap-3"><UserDisplay userId={profile?.user_id} size="small" showLabel /><Button variant="ghost" size="icon" aria-label="展开用户菜单"><ChevronDown className="size-4" /></Button></div>
        </header>
        <Outlet />
      </div>
    </div>
  );
};

export default Layout;

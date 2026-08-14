import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ROLE_SUBJECT, useAuth } from '@lark-apaas/client-toolkit/auth';
import { ALL_APP_ROLES, APP_ROLES } from '@shared/api.interface';

import { Spinner } from '@/components/ui/spinner';
import Layout from './components/Layout';
import NotFound from './pages/NotFound/NotFound';
import DashboardPage from './pages/Dashboard/Dashboard';
import InvoicesPage from './pages/Invoices/Invoices';
import ReimbursementsPage from './pages/Reimbursements/Reimbursements';
import ReimbursementDetailPage from './pages/Reimbursements/ReimbursementDetail';
import SmartSubmitPage from './pages/SmartSubmit/SmartSubmit';
import ApprovalPage from './pages/Approval/Approval';
import FinancePage from './pages/Finance/Finance';
import PolicyPage from './pages/Policy/Policy';
import AdminRulesPage from './pages/Admin/Rules';
import AdminDepartmentsPage from './pages/Admin/Departments';
import AdminComplianceRulesPage from './pages/Admin/ComplianceRules';
import AdminPolicyDocsPage from './pages/Admin/PolicyDocs';
import AdminSettingsPage from './pages/Admin/Settings';
import UnauthorizedPage from './pages/Unauthorized/Unauthorized';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles: string[];
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredRoles,
}) => {
  const { ability, isLoading } = useAuth();

  // 权限加载期间 ability.can() 恒为 false，不检查会误判为无权限
  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }

  const hasPermission: boolean = requiredRoles.some((role: string) =>
    ability.can(role, ROLE_SUBJECT),
  );
  return hasPermission ? <>{children}</> : <Navigate to="/unauthorized" replace />;
};

const RoutesComponent = () => {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route
          index
          element={
            <ProtectedRoute requiredRoles={ALL_APP_ROLES}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="invoices"
          element={
            <ProtectedRoute requiredRoles={ALL_APP_ROLES}>
              <InvoicesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="smart-submit"
          element={
            <ProtectedRoute requiredRoles={ALL_APP_ROLES}>
              <SmartSubmitPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="reimbursements"
          element={
            <ProtectedRoute requiredRoles={ALL_APP_ROLES}>
              <ReimbursementsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="reimbursements/:id"
          element={
            <ProtectedRoute requiredRoles={ALL_APP_ROLES}>
              <ReimbursementDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="approval"
          element={
            <ProtectedRoute requiredRoles={[APP_ROLES.approver]}>
              <ApprovalPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="finance"
          element={
            <ProtectedRoute requiredRoles={[APP_ROLES.finance, APP_ROLES.admin]}>
              <FinancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="policy"
          element={
            <ProtectedRoute requiredRoles={ALL_APP_ROLES}>
              <PolicyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/rules"
          element={
            <ProtectedRoute requiredRoles={[APP_ROLES.admin]}>
              <AdminRulesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/departments"
          element={
            <ProtectedRoute requiredRoles={[APP_ROLES.admin]}>
              <AdminDepartmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/compliance-rules"
          element={
            <ProtectedRoute requiredRoles={[APP_ROLES.admin]}>
              <AdminComplianceRulesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/policy-docs"
          element={
            <ProtectedRoute requiredRoles={[APP_ROLES.admin]}>
              <AdminPolicyDocsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/settings"
          element={
            <ProtectedRoute requiredRoles={[APP_ROLES.admin]}>
              <AdminSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="unauthorized" element={<UnauthorizedPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default RoutesComponent;

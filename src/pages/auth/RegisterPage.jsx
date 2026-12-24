import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { AuthLayout } from './AuthLayout';

export function RegisterPage() {
  return (
    <AuthLayout
      title="Invite-Only Access"
      subtitle="Public registration is disabled for DayTrace."
    >
      <div className="space-y-5 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#F5F3FF] dark:bg-[#7C3AED]/20 text-[#7C3AED] dark:text-[#C4B5FD] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          DayTrace is a private, invite-only workspace. Only approved members with verified email
          addresses can sign in. Please contact the administrator to request access.
        </p>
        <Link to="/login" className="dt-btn-primary w-full justify-center py-2.5">
          <ArrowLeft className="w-4 h-4" />
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}

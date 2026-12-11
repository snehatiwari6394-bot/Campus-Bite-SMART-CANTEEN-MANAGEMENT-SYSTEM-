import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  ShieldCheck,
  Store,
  UserCheck,
  UserPlus,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { HERO_BANNER_IMAGE } from '../data/seedData';
import { canteenApi } from '../services/api';
import { UserRole } from '../types/canteen';

type StudentSubView = 'LOGIN' | 'REGISTER' | 'RESET';

export const LoginPortalPage: React.FC = () => {
  const { login, registerStudent, mode, switchMode, resetDemoData } = useAuth();
  const navigate = useNavigate();

  const [portalRole, setPortalRole] = useState<UserRole>('STUDENT');
  const [studentView, setStudentView] = useState<StudentSubView>('LOGIN');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Registration fields
  const [regEnroll, setRegEnroll] = useState('');
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regDept, setRegDept] = useState('B.Tech CSE (Data Science)');
  const [regSem, setRegSem] = useState('6');
  const [regPass, setRegPass] = useState('');

  // Reset password fields
  const [resetId, setResetId] = useState('');
  const [resetPass, setResetPass] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const routeByRole = (role: UserRole) => {
    if (role === 'STUDENT') navigate('/student');
    else if (role === 'STAFF') navigate('/staff');
    else navigate('/admin');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const user = await login(portalRole, identifier, password);
      routeByRole(user.role);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (role: UserRole, id: string, pass: string) => {
    setPortalRole(role);
    setStudentView('LOGIN');
    setIdentifier(id);
    setPassword(pass);
    setError(null);
    setLoading(true);
    try {
      const user = await login(role, id, pass);
      routeByRole(user.role);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await registerStudent({
        enrollmentNumber: regEnroll,
        fullName: regName,
        mobileNumber: regMobile,
        email: regEmail,
        department: regDept,
        semester: Number(regSem) || 6,
        password: regPass,
      });
      routeByRole(user.role);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await canteenApi.resetStudentPassword(resetId, resetPass);
      setSuccessMsg('Password updated successfully. You can now sign in.');
      setStudentView('LOGIN');
      setIdentifier(resetId);
      setPassword('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF5] text-[#1F2937] flex flex-col">
      {/* Top Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#portal"
            className="text-xl font-extrabold tracking-tight text-[#14532D] whitespace-nowrap shrink-0"
          >
            CampusBite
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
            <a href="#portal" className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0">
              Portals
            </a>
            <a href="#rewards" className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0">
              ₹1,000 Rewards
            </a>
            <a href="#credentials" className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0">
              Demo Accounts
            </a>
            <a href="#features" className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => handleQuickDemo('STUDENT', 'DEMO2026', 'Student@123')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#114224] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Order Now</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero & Login Portal Split */}
      <main id="portal" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Hero Showcase */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div>
              <h1
                className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#1F2937] leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Skip the lunch counter queue. Earn free meals every ₹1,000.
              </h1>
              <p className="mt-4 text-base text-stone-600 max-w-2xl leading-relaxed">
                Order fresh campus meals online, track live kitchen tokens from preparation to pickup,
                and automatically unlock free-food vouchers once your completed canteen spending hits ₹1,000.
              </p>

              {/* Mode Switcher Toolbar (Below the fold / inside workspace, never in header) */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-lg bg-white border border-stone-200 p-1">
                  <button
                    type="button"
                    onClick={() => switchMode('LIVE_API')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      mode === 'LIVE_API'
                        ? 'bg-[#14532D] text-white'
                        : 'text-stone-600 hover:text-[#1F2937]'
                    }`}
                  >
                    Live Backend Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('DEMO_MODE')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      mode === 'DEMO_MODE'
                        ? 'bg-[#F59E0B] text-white'
                        : 'text-stone-600 hover:text-[#1F2937]'
                    }`}
                  >
                    Working Demo Mode
                  </button>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    setError(null);
                    try {
                      const res = await canteenApi.addExtraDemoData();
                      setSuccessMsg(res.message);
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }}
                  className="rounded-lg border border-[#14532D]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-emerald-50 transition-colors whitespace-nowrap"
                >
                  + Add Demo Data
                </button>

                {mode === 'DEMO_MODE' && (
                  <button
                    type="button"
                    onClick={() => {
                      resetDemoData();
                      setSuccessMsg('Demo Mode sample data reset to defaults.');
                    }}
                    className="text-xs font-medium text-[#14532D] underline underline-offset-4 hover:text-[#22C55E]"
                  >
                    Reset Demo Data
                  </button>
                )}
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white aspect-[16/9]">
              <img
                src={HERO_BANNER_IMAGE}
                alt="CampusBite college canteen fresh food counter"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-6">
                <div className="text-white">
                  <div className="text-xs font-medium text-[#22C55E]">
                    Live Token Queue · Zero Paper Slips
                  </div>
                  <div className="mt-1 text-lg font-bold">
                    Real-Time Order Tracking & Automated Rewards
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="flex-1 rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-5">
                  <h2 className="text-xl font-bold text-[#1F2937]">Portal Sign In</h2>
                  <span className="text-xs font-medium text-stone-500">
                    {mode === 'DEMO_MODE' ? 'Demo Sandbox' : 'Server API'}
                  </span>
                </div>

                {/* Role Switch Tabs */}
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F8FAF5] p-1 border border-stone-200 mb-6">
                  {(
                    [
                      { id: 'STUDENT', label: 'Student', icon: <UserCheck className="h-3.5 w-3.5" /> },
                      { id: 'STAFF', label: 'Staff', icon: <Store className="h-3.5 w-3.5" /> },
                      { id: 'ADMIN', label: 'Admin', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setPortalRole(tab.id);
                        setStudentView('LOGIN');
                        setError(null);
                        setSuccessMsg(null);
                        setIdentifier('');
                        setPassword('');
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        portalRole === tab.id
                          ? 'bg-[#14532D] text-white'
                          : 'text-stone-600 hover:text-[#1F2937]'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  ))}
                </div>

                {error && (
                  <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                    {error}
                  </div>
                )}

                {successMsg && (
                  <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-[#14532D]">
                    {successMsg}
                  </div>
                )}

                {/* Student Login / Register / Reset */}
                {portalRole === 'STUDENT' && studentView === 'REGISTER' ? (
                  <form onSubmit={handleRegister} className="space-y-3.5">
                    <button
                      type="button"
                      onClick={() => {
                        setStudentView('LOGIN');
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Back to Student Login</span>
                    </button>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-stone-600 mb-1">
                          Enrollment Number
                        </label>
                        <input
                          required
                          value={regEnroll}
                          onChange={(e) => setRegEnroll(e.target.value)}
                          placeholder="e.g. CS2026099"
                          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-600 mb-1">
                          Mobile Number
                        </label>
                        <input
                          required
                          value={regMobile}
                          onChange={(e) => setRegMobile(e.target.value)}
                          placeholder="10-digit mobile"
                          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1">
                        Full Name
                      </label>
                      <input
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Student full name"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1">
                        College Email
                      </label>
                      <input
                        required
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="name@college.edu"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-stone-600 mb-1">
                          Department
                        </label>
                        <input
                          value={regDept}
                          onChange={(e) => setRegDept(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-600 mb-1">
                          Semester
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={8}
                          value={regSem}
                          onChange={(e) => setRegSem(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1">
                        Password (min 6 characters)
                      </label>
                      <input
                        required
                        type="password"
                        value={regPass}
                        onChange={(e) => setRegPass(e.target.value)}
                        placeholder="Create password"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-lg bg-[#14532D] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#114224] transition-colors disabled:opacity-60"
                    >
                      {loading ? 'Creating Account...' : 'Register & Sign In'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudentView('LOGIN')}
                      className="w-full text-center text-xs font-medium text-stone-600 hover:text-[#14532D]"
                    >
                      Back to Student Login
                    </button>
                  </form>
                ) : portalRole === 'STUDENT' && studentView === 'RESET' ? (
                  <form onSubmit={handleReset} className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setStudentView('LOGIN');
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Back to Login</span>
                    </button>
                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1">
                        Enrollment Number or Registered Mobile
                      </label>
                      <input
                        required
                        value={resetId}
                        onChange={(e) => setResetId(e.target.value)}
                        placeholder="DEMO2026 or 9999999999"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1">
                        New Password
                      </label>
                      <input
                        required
                        type="password"
                        value={resetPass}
                        onChange={(e) => setResetPass(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-lg bg-[#14532D] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#114224] transition-colors"
                    >
                      {loading ? 'Updating Password...' : 'Reset Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudentView('LOGIN')}
                      className="w-full text-center text-xs font-medium text-stone-600 hover:text-[#14532D]"
                    >
                      Back to Login
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1.5">
                        {portalRole === 'STUDENT'
                          ? 'Mobile Number OR Enrollment / Scholar Number'
                          : portalRole === 'STAFF'
                            ? 'Staff Username'
                            : 'Admin Username'}
                      </label>
                      <input
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder={
                          portalRole === 'STUDENT'
                            ? 'e.g. 9999999999 or DEMO2026'
                            : portalRole === 'STAFF'
                              ? 'staff'
                              : 'admin'
                        }
                        className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                      />
                      {portalRole === 'STUDENT' && (
                        <p className="mt-1 text-xs text-stone-500">
                          Enter either your 10-digit mobile number or enrollment number.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-600 mb-1.5">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          required
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter password"
                          className="w-full rounded-lg border border-stone-300 px-3.5 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                        />
                        <Lock className="h-4 w-4 text-stone-400 absolute right-3 top-3" />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#14532D] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#114224] transition-colors disabled:opacity-60"
                    >
                      <span>{loading ? 'Signing In...' : `Sign In as ${portalRole.charAt(0) + portalRole.slice(1).toLowerCase()}`}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    {portalRole === 'STUDENT' && (
                      <div className="flex items-center justify-between pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setStudentView('REGISTER');
                            setError(null);
                          }}
                          className="inline-flex items-center gap-1 font-medium text-[#14532D] hover:underline"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>New Student Registration</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentView('RESET');
                            setError(null);
                          }}
                          className="inline-flex items-center gap-1 font-medium text-stone-600 hover:text-[#14532D]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Forgot Password?</span>
                        </button>
                      </div>
                    )}
                  </form>
                )}
              </div>

              {/* Demo Credentials Quick Access */}
              <div id="credentials" className="mt-6 pt-5 border-t border-stone-100">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-[#14532D]">
                    Demo Credentials (1-Click Sign In)
                  </span>
                  <span className="text-xs text-stone-400">Demonstration Only</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickDemo('STUDENT', 'DEMO2026', 'Student@123')}
                    className="text-left rounded-lg border border-stone-200 bg-[#F8FAF5] px-3 py-2 hover:border-[#14532D] transition-colors"
                  >
                    <div className="text-xs font-semibold text-[#1F2937]">Student (Enrollment)</div>
                    <div className="text-xs font-mono text-stone-600 tabular-nums">DEMO2026 · Student@123</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDemo('STUDENT', '9999999999', 'Student@123')}
                    className="text-left rounded-lg border border-stone-200 bg-[#F8FAF5] px-3 py-2 hover:border-[#14532D] transition-colors"
                  >
                    <div className="text-xs font-semibold text-[#1F2937]">Student (Mobile)</div>
                    <div className="text-xs font-mono text-stone-600 tabular-nums">9999999999 · Student@123</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDemo('STAFF', 'staff', 'Staff@123')}
                    className="text-left rounded-lg border border-stone-200 bg-[#F8FAF5] px-3 py-2 hover:border-[#14532D] transition-colors"
                  >
                    <div className="text-xs font-semibold text-[#1F2937]">Canteen Staff</div>
                    <div className="text-xs font-mono text-stone-600">staff · Staff@123</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDemo('ADMIN', 'admin', 'Admin@123')}
                    className="text-left rounded-lg border border-stone-200 bg-[#F8FAF5] px-3 py-2 hover:border-[#14532D] transition-colors"
                  >
                    <div className="text-xs font-semibold text-[#1F2937]">College Admin</div>
                    <div className="text-xs font-mono text-stone-600">admin · Admin@123</div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Feature & Reward Strip */}
        <section id="rewards" className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <Award className="h-5 w-5 text-[#F59E0B] mb-3" />
            <h3 className="text-sm font-bold text-[#1F2937]">₹1,000 Free Meal Voucher</h3>
            <p className="mt-1 text-xs text-stone-600 leading-relaxed">
              Every ₹1,000 in completed canteen orders automatically unlocks a single-use free food voucher.
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <Clock className="h-5 w-5 text-[#14532D] mb-3" />
            <h3 className="text-sm font-bold text-[#1F2937]">5-Stage Token Tracking</h3>
            <p className="mt-1 text-xs text-stone-600 leading-relaxed">
              Track your order from Placed and Accepted to Preparing, Ready for Collection, and Collected.
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <CheckCircle2 className="h-5 w-5 text-[#22C55E] mb-3" />
            <h3 className="text-sm font-bold text-[#1F2937]">Uncollected Penalty Control</h3>
            <p className="mt-1 text-xs text-stone-600 leading-relaxed">
              Admin-configurable pickup windows prevent food waste and flag uncollected orders automatically.
            </p>
          </div>
          <div id="features" className="rounded-xl border border-stone-200 bg-white p-5">
            <UtensilsCrossed className="h-5 w-5 text-[#14532D] mb-3" />
            <h3 className="text-sm font-bold text-[#1F2937]">Live Menu & Inventory</h3>
            <p className="mt-1 text-xs text-stone-600 leading-relaxed">
              Browse real-time dish availability, category filters, and instant kitchen stock updates.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white py-5 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500">
          <span>CampusBite · Smart Canteen Management System</span>
          <span>Fresh Meals · Digital Tokens · Automated Rewards</span>
        </div>
      </footer>
    </div>
  );
};

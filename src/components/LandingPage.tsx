import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Building2,
  Users,
  Receipt,
  MessageSquareWarning,
  LockKeyhole,
  ArrowRight,
  Menu,
  X,
  Sun,
  Moon,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import { BrandMark, AnimatedCounter } from './ui/Primitives.tsx';
import { apiRequest } from '../lib/api.ts';

interface PublicOverview {
  live_counts: {
    societies: number;
    properties: number;
    residents: number;
    visitors_logged: number;
    database_tables: number;
  };
}

export function LandingPage({
  theme,
  onToggleTheme,
  onOpenAuth,
  onToast,
}: {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [mobileMenu, setMobileMenu] = useState(false);
  const [liveStats, setLiveStats] = useState<PublicOverview['live_counts']>({
    societies: 2,
    properties: 4,
    residents: 2,
    visitors_logged: 1,
    database_tables: 40,
  });

  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    society_name: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [contactSubmitted, setContactSubmitted] = useState(false);

  useEffect(() => {
    apiRequest<PublicOverview>('/api/public/overview')
      .then((d) => setLiveStats(d.live_counts))
      .catch(() => {});
  }, []);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim() || !contactForm.message.trim()) {
      onToast('error', 'Please fill in your name, email, and message.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: contactForm,
      });
      onToast('success', res.message);
      setContactSubmitted(true);
      setContactForm({ name: '', email: '', phone: '', society_name: '', message: '' });
    } catch (err) {
      onToast('error', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const features = [
    {
      num: '01',
      icon: ShieldCheck,
      title: 'Smart Visitor Management',
      desc: 'Resident pre-registrations, pass code verification, and gate guard check-in/exit logging with full audit timestamps.',
    },
    {
      num: '02',
      icon: Building2,
      title: 'Property Management',
      desc: 'Organize blocks, streets, apartments, villas, ownership records, and occupancy status across every society tower.',
    },
    {
      num: '03',
      icon: Users,
      title: 'Resident Management',
      desc: 'Maintain verified resident profiles, family member rosters, emergency contacts, and isolated self-service portals.',
    },
    {
      num: '04',
      icon: Receipt,
      title: 'Online Billing and Payments',
      desc: 'Generate recurring maintenance invoices, run counter POS collections, prevent duplicate payments, and issue PDF receipts.',
    },
    {
      num: '05',
      icon: MessageSquareWarning,
      title: 'Complaint Management',
      desc: 'Categorized issue tickets with priority routing, staff dispatch, admin responses, and transparent resolution tracking.',
    },
    {
      num: '06',
      icon: LockKeyhole,
      title: 'Security Management',
      desc: 'Shift scheduling for gate officers, real-time incident logging, vehicle registry, and conflict-free parking allocation.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#111111] dark:bg-[#111111] dark:text-[#F5F5F5] transition-colors duration-200">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-black/10 dark:border-white/10 bg-white/85 dark:bg-[#111111]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#home" className="shrink-0">
            <BrandMark />
          </a>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-neutral-600 dark:text-neutral-300">
            <a href="#home" className="hover:text-[#E8490F] transition-colors whitespace-nowrap shrink-0">Home</a>
            <a href="#about" className="hover:text-[#E8490F] transition-colors whitespace-nowrap shrink-0">About</a>
            <a href="#features" className="hover:text-[#E8490F] transition-colors whitespace-nowrap shrink-0">Features</a>
            <a href="#services" className="hover:text-[#E8490F] transition-colors whitespace-nowrap shrink-0">Services</a>
            <a href="#contact" className="hover:text-[#E8490F] transition-colors whitespace-nowrap shrink-0">Contact</a>
          </nav>

          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-[#E8490F] transition-colors"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-2 text-sm font-medium text-[#111111] dark:text-white hover:text-[#E8490F] transition-colors whitespace-nowrap shrink-0"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#E8490F] hover:bg-[#FF6A2B] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenu(!mobileMenu)}
            className="lg:hidden p-2 rounded-lg border border-neutral-200 dark:border-neutral-800"
            aria-label="Toggle navigation menu"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="lg:hidden border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#151515] px-6 py-4 space-y-3 animate-fade-slide">
            <div className="flex flex-col gap-3 text-sm font-medium">
              <a href="#home" onClick={() => setMobileMenu(false)} className="py-1">Home</a>
              <a href="#about" onClick={() => setMobileMenu(false)} className="py-1">About</a>
              <a href="#features" onClick={() => setMobileMenu(false)} className="py-1">Features</a>
              <a href="#services" onClick={() => setMobileMenu(false)} className="py-1">Services</a>
              <a href="#contact" onClick={() => setMobileMenu(false)} className="py-1">Contact</a>
            </div>
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center gap-3">
              <button type="button" onClick={onToggleTheme} className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700" aria-label="Switch theme">
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button type="button" onClick={() => { setMobileMenu(false); onOpenAuth('login'); }} className="flex-1 py-2.5 text-sm font-medium border border-neutral-300 dark:border-neutral-700 rounded-lg">
                Login
              </button>
              <button type="button" onClick={() => { setMobileMenu(false); onOpenAuth('register'); }} className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#E8490F] rounded-lg">
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="home" className="relative min-h-[82vh] flex items-center overflow-hidden bg-[#111111]">
        <img
          src="/src/assets/images/hero_society_skyline_1797363392259.jpg"
          alt="Modern residential apartment society courtyard at sunset"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#111111] via-[#111111]/80 to-[#111111]/30" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 py-24 w-full">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FF6A2B]">
              Smarter Society · Better Living
            </p>
            <h1 className="font-display text-white font-bold tracking-tight leading-[1.08] text-balance" style={{ fontSize: 'clamp(2.35rem, 4.6vw, 4.1rem)' }}>
              Manage Your Society <span className="text-[#E8490F]">Smarter</span>, Together.
            </h1>
            <p className="text-base sm:text-lg text-neutral-300 leading-relaxed max-w-xl">
              A modern digital platform that simplifies residential society management, improves gate security, automates billing and POS receipts, and connects residents with management.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white font-semibold text-sm transition-all active:scale-[0.99] whitespace-nowrap"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-white font-medium text-sm backdrop-blur-xs transition-colors whitespace-nowrap"
              >
                Explore Features
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* White Feature Highlights Section */}
      <section id="features" className="bg-white dark:bg-[#151515] py-20 border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-14">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E8490F]">Core Capabilities</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mt-2 text-[#111111] dark:text-white text-balance">
              Everything required to run a modern residential community
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.num}
                  className="group p-7 rounded-xl bg-[#F7F7F7] dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 hover:border-[#E8490F]/60 transition-all duration-200"
                >
                  <div className="flex items-center justify-between mb-6">
                    <span className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#E8490F]/10 text-[#E8490F]">
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="font-mono text-xs text-neutral-400">{f.num}</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#111111] dark:text-white mb-2">
                    {f.title}
                  </h3>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="bg-[#F7F7F7] dark:bg-[#111111] py-20">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#181818]">
            <img
              src="/src/assets/images/society_security_gate_1797363392988.jpg"
              alt="Residential community main security pavilion at dusk"
              referrerPolicy="no-referrer"
              className="w-full h-full min-h-[340px] object-cover"
            />
          </div>
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E8490F]">About SocietyHub</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] dark:text-white text-balance">
              Built for committees, security officers, maintenance teams, and residents
            </h2>
            <p className="text-base text-neutral-600 dark:text-neutral-300 leading-relaxed">
              Managing gated communities often fragments across spreadsheets, paper gate registers, and unverified payment chats. SocietyHub unifies every operational thread into five dedicated role portals backed by strict society-level data isolation.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {[
                'Role-isolated access across 5 distinct user portals',
                'Conflict-checked facility bookings & parking slots',
                'Database-backed POS counter & instant PDF receipts',
                'Full audit logs & multi-step SOP approval workflows',
              ].map((item) => (
                <div key={item} className="flex items-start gap-2.5 text-sm text-neutral-700 dark:text-neutral-300">
                  <CheckCircle2 className="w-4 h-4 text-[#E8490F] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Statistics Section (Clearly separating Live Operational DB Counts vs Demonstration Benchmarks) */}
      <section className="bg-white dark:bg-[#151515] py-16 border-y border-neutral-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E8490F]">Platform Telemetry & Benchmarks</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] dark:text-white mt-1">
                Live system figures alongside operational targets
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Live database counts update directly from active server records.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-6 rounded-xl bg-[#F7F7F7] dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Live · Active Societies</p>
              <p className="text-3xl font-bold text-[#111111] dark:text-white mt-2">
                <AnimatedCounter value={liveStats.societies} />
              </p>
            </div>
            <div className="p-6 rounded-xl bg-[#F7F7F7] dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Live · Managed Units</p>
              <p className="text-3xl font-bold text-[#111111] dark:text-white mt-2">
                <AnimatedCounter value={liveStats.properties} />
              </p>
            </div>
            <div className="p-6 rounded-xl bg-[#F7F7F7] dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Live · Verified Residents</p>
              <p className="text-3xl font-bold text-[#111111] dark:text-white mt-2">
                <AnimatedCounter value={liveStats.residents} />
              </p>
            </div>
            <div className="p-6 rounded-xl bg-[#F7F7F7] dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Demo Target · Gate Check-In SLA</p>
              <p className="text-3xl font-bold text-[#E8490F] mt-2 font-mono tabular-nums">
                &lt; 25s
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Feature Presentation Section */}
      <section id="services" className="bg-[#111111] text-white py-20">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6A2B]">Five Integrated Portals</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              One unified database. Tailored dashboards for every stakeholder.
            </h2>
            <p className="text-sm sm:text-base text-neutral-400 leading-relaxed">
              From Super Admin multi-society governance and Society Admin POS invoicing to Resident visitor passes, Guard gate verification, and Staff maintenance work orders—every action writes cleanly to the shared ledger.
            </p>
            <div className="space-y-3 pt-2 text-sm text-neutral-300">
              <div className="flex justify-between py-2.5 border-b border-white/10">
                <span>Super Admin Console</span>
                <span className="text-[#FF6A2B] font-mono">7 Modules</span>
              </div>
              <div className="flex justify-between py-2.5 border-b border-white/10">
                <span>Society Admin Workspace</span>
                <span className="text-[#FF6A2B] font-mono">20 Modules</span>
              </div>
              <div className="flex justify-between py-2.5 border-b border-white/10">
                <span>Resident Self-Service Portal</span>
                <span className="text-[#FF6A2B] font-mono">14 Modules</span>
              </div>
              <div className="flex justify-between py-2.5 border-b border-white/10">
                <span>Security Guard &amp; Staff Portals</span>
                <span className="text-[#FF6A2B] font-mono">9 + 7 Modules</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] text-white text-sm font-semibold transition-colors"
            >
              Launch Role Portals
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="lg:col-span-7 overflow-hidden rounded-xl border border-white/10">
            <img
              src="/src/assets/images/society_clubhouse_lounge_1797363392193.jpg"
              alt="Residential society clubhouse lounge at dusk"
              referrerPolicy="no-referrer"
              className="w-full h-full min-h-[380px] object-cover"
            />
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="bg-[#F7F7F7] dark:bg-[#151515] py-20 border-t border-neutral-200 dark:border-neutral-800">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E8490F]">Contact Us</p>
            <h2 className="font-display text-3xl font-bold text-[#111111] dark:text-white text-balance">
              Onboard your residential society
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Send an inquiry directly to the Super Admin desk. Every message is validated and stored in the database notification queue.
            </p>
            <div className="space-y-3 pt-4 text-sm text-neutral-700 dark:text-neutral-300">
              <p className="flex items-center gap-3"><MapPin className="w-4 h-4 text-[#E8490F]" /> 420 Oakridge Boulevard, Austin, TX 78704</p>
              <p className="flex items-center gap-3"><Phone className="w-4 h-4 text-[#E8490F]" /> +1 (512) 555-0148</p>
              <p className="flex items-center gap-3"><Mail className="w-4 h-4 text-[#E8490F]" /> support@societyhub.org</p>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 p-8 rounded-xl bg-white dark:bg-[#1B1B1B] border border-neutral-200 dark:border-neutral-800 space-y-4"
          >
            {contactSubmitted && (
              <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-300">
                Inquiry submitted successfully and routed to the Super Admin notification center.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  value={contactForm.name}
                  onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                  placeholder="Jordan Mercer"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">Email Address *</label>
                <input
                  type="email"
                  required
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  placeholder="jordan@community.org"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">Phone Number</label>
                <input
                  type="text"
                  value={contactForm.phone}
                  onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                  placeholder="+1 (512) 555-0199"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">Society Name</label>
                <input
                  type="text"
                  value={contactForm.society_name}
                  onChange={(e) => setContactForm({ ...contactForm, society_name: e.target.value })}
                  placeholder="Maple Crest Residency"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">Message *</label>
              <textarea
                rows={4}
                required
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                placeholder="Tell us about your residential units, security gates, and billing needs..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F7F7F7] dark:bg-[#121212] border border-neutral-300 dark:border-neutral-700 text-sm focus:outline-none focus:border-[#E8490F]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-lg bg-[#E8490F] hover:bg-[#FF6A2B] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {submitting ? 'Sending Inquiry...' : 'Send Message'}
            </button>
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#111111] text-neutral-400 py-14 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3">
            <BrandMark light />
            <p className="text-xs leading-relaxed">
              Smarter Society. Better Living. Comprehensive digital operations for modern residential communities.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white mb-3">Navigation</p>
            <ul className="space-y-2 text-xs">
              <li><a href="#home" className="hover:text-[#FF6A2B]">Home</a></li>
              <li><a href="#about" className="hover:text-[#FF6A2B]">About</a></li>
              <li><a href="#features" className="hover:text-[#FF6A2B]">Features</a></li>
              <li><a href="#contact" className="hover:text-[#FF6A2B]">Contact</a></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white mb-3">Services</p>
            <ul className="space-y-2 text-xs">
              <li>Visitor Gate Control</li>
              <li>Billing &amp; POS Collection</li>
              <li>Maintenance &amp; Complaints</li>
              <li>Facilities &amp; Parking</li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white mb-3">Support</p>
            <p className="text-xs">support@societyhub.org</p>
            <p className="text-xs mt-1">+1 (512) 555-0148</p>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-6 mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row justify-between text-xs">
          <span>&copy; {new Date().getFullYear()} SocietyHub. All rights reserved.</span>
          <span>Smart Residential Society Management System</span>
        </div>
      </footer>
    </div>
  );
}

import React from 'react';
import { Award, BookOpen, CheckCircle2, GraduationCap, MapPin, MessageCircle, Search, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AuthContext';

export function AboutPage() {
  const { navigate, user, authLoading, settings } = useApp();

  const pillars = [
    {
      icon: BookOpen,
      title: 'Academic Learning First',
      desc: 'Built for Nigerian primary school pupils, secondary school students, JAMB/WAEC/NECO/NABTEB/BECE candidates, and higher-institution learners.',
    },
    {
      icon: MapPin,
      title: 'Location-Aware Discovery',
      desc: 'Search tutors near your City, LGA, or State first, with complete freedom to explore tutors anywhere else in Nigeria or online.',
    },
    {
      icon: MessageCircle,
      title: 'Direct WhatsApp Connection',
      desc: 'Learners and tutors connect directly on WhatsApp to agree on schedules, lesson style, and fees independently.',
    },
    {
      icon: ShieldCheck,
      title: 'Reviewed & Verified Profiles',
      desc: 'Every tutor application is reviewed by our admin team before publishing. Public profiles only show City, LGA, and State—never private home addresses.',
    },
    {
      icon: Award,
      title: 'Exams & Verifiable Certificates',
      desc: 'After finishing lessons, tutors can assign short online checkpoint assessments and issue QR-verifiable PDF certificates.',
    },
    {
      icon: GraduationCap,
      title: 'Honest Academic Representation',
      desc: 'We clearly distinguish between approved professional tutors, graduate tutors, and current student tutors supporting campus peers.',
    },
  ];

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <section className="bg-white rounded-3xl border border-[#DCE6F5] p-8 sm:p-12">
        <p className="text-xs font-bold uppercase tracking-wider text-[#1769E8]">About {settings?.platformName || 'Grobaax'}</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#172B4D] tracking-tight mt-2 max-w-2xl">
          Find Your Tutor. Learn Better. Achieve More.
        </h1>
        <p className="text-base text-[#4A5A73] mt-4 max-w-2xl leading-relaxed">
          Grobaax is a simple Nigerian educational tutor-discovery platform. We make it easy for parents, primary school pupils, secondary school students, and examination candidates (JAMB, WAEC, NECO, NABTEB, Common Entrance, and BECE) to find trusted academic tutors—alongside practical skill mentors—near their location or online.
        </p>
        <p className="text-base text-[#4A5A73] mt-3 max-w-2xl leading-relaxed">
          We are not a complicated online school or learning management system. Our focus is clear connection: free browsing and searching for learners, simple location-based discovery, and direct WhatsApp communication.
        </p>
        <div className="flex flex-wrap items-center gap-3 mt-7">
          <button
            type="button"
            onClick={() => navigate('/search')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] transition-colors"
          >
            <Search className="w-4 h-4" />
            Find a Tutor
          </button>
          {user?.isApprovedTutor ? (
            <button
              type="button"
              onClick={() => navigate('/tutor')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#F5F8FF] text-[#0B47A1] border border-[#D8E6FF] text-sm font-semibold hover:bg-[#E7F0FF] transition-colors"
            >
              Tutor Dashboard
            </button>
          ) : user?.tutorStatus === 'pending' ? (
            <button
              type="button"
              onClick={() => navigate('/profile/apply')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#F5F8FF] text-[#0B47A1] border border-[#D8E6FF] text-sm font-semibold hover:bg-[#E7F0FF] transition-colors"
            >
              Tutor Status
            </button>
          ) : !authLoading || user ? (
            <button
              type="button"
              onClick={() => navigate(user ? '/profile/apply' : '/auth?mode=register&next=/profile/apply')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#F5F8FF] text-[#0B47A1] border border-[#D8E6FF] text-sm font-semibold hover:bg-[#E7F0FF] transition-colors"
            >
              Become a Tutor
            </button>
          ) : null}
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {pillars.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="bg-white rounded-2xl border border-[#DCE6F5] p-6">
              <div className="w-10 h-10 rounded-xl bg-[#F5F8FF] text-[#1769E8] flex items-center justify-center mb-4">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="text-base font-bold text-[#172B4D]">{item.title}</h2>
              <p className="text-sm text-[#5A6B85] mt-2 leading-relaxed">{item.desc}</p>
            </div>
          );
        })}
      </section>

      <section className="bg-[#0B47A1] text-white rounded-3xl p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="max-w-xl">
          <h2 className="text-2xl font-extrabold">Simple for Learners. Built for Tutors.</h2>
          <p className="text-sm text-[#DBEAFE] mt-2 leading-relaxed">
            Browsing, searching, registering, and applying as a tutor are completely free. Share your knowledge with learners in your community or nationwide.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-xs font-medium text-[#EFF6FF]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#60A5FA]" /> Free learner access
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#60A5FA]" /> Free tutor application
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#60A5FA]" /> QR-verifiable certificates
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/verify')}
          className="px-5 py-3 rounded-xl bg-white text-[#0B47A1] text-sm font-bold hover:bg-[#F5F8FF] transition-colors shrink-0 whitespace-nowrap"
        >
          Verify a Certificate
        </button>
      </section>
    </main>
  );
}

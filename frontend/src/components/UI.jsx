import React, { useEffect, useRef } from 'react';
import { ArrowLeft, Check, Compass, LoaderCircle, UserRound, X } from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';

export function Brand({ small = false }) {
  return (
    <div className={`brand ${small ? 'small' : ''}`}>
      <svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
        <path
          d="M6 33V21a16 16 0 0132 0v12M14 33V21a8 8 0 0116 0v12M3 36h38"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path d="M21.5 8v7" stroke="currentColor" strokeWidth="3" />
      </svg>
      <div>
        <b>
          جِسر<span className="brand-dot">.</span>
        </b>
        <span className="brand-latin">JISR</span>
      </div>
    </div>
  );
}

export function Avatar({ name = '', size = '', color = '' }) {
  const initials = name
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((s) => s[0])
    .slice(0, 2)
    .join('');

  return (
    <span className={`avatar ${size} ${color}`}>
      {initials || <UserRound size={19} />}
    </span>
  );
}

export function Button({ children, variant = '', className = '', loading = false, ...props }) {
  return (
    <button
      className={`btn ${variant} ${className}`.trim()}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <LoaderCircle className="spin" size={17} /> : null}
      {children}
    </button>
  );
}

export function Empty({ icon: Icon = Compass, title, description, action }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={30} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function PageHead({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionHead({ title, description, action }) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Modal({ children, title, close, wide = false, className = '', locked = false }) {
  const ref = useRef(null);
  const closeRef = useRef(close);
  const lockedRef = useRef(locked);
  closeRef.current = close;
  lockedRef.current = locked;

  useEffect(() => {
    const lastActive = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e) => {
      if (e.key === 'Escape' && !lockedRef.current && closeRef.current) closeRef.current();
      if (e.key === 'Tab') {
        const focusables = ref.current?.querySelectorAll(
          'button:not([disabled]),input,select,textarea,a[href],[tabindex="0"]'
        );
        if (!focusables?.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKey);
    ref.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKey);
      lastActive?.focus?.();
    };
  }, []);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (!locked && close && e.target === e.currentTarget) close();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`modal ${wide ? 'wide ' : ''}${className}`.trim()}
        tabIndex={-1}
        ref={ref}
      >
        {title && (
          <div className="modal-heading">
            <h2>{title}</h2>
            {!locked && close && (
              <button type="button" className="icon-button" aria-label="إغلاق" onClick={close}>
                <X size={21} />
              </button>
            )}
          </div>
        )}
        {children}
      </section>
    </div>
  );
}

export function AuthGate({ title, description, icon = UserRound }) {
  const { setAuthModal } = useApp();
  return (
    <Empty
      icon={icon}
      title={title}
      description={description}
      action={
        <Button onClick={() => setAuthModal({ mode: 'register' })}>
          ابدأ رحلتك مجاناً <ArrowLeft size={16} />
        </Button>
      }
    />
  );
}

export function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <svg viewBox="0 0 510 300">
        <defs>
          <linearGradient id="arch" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#fff9ee" />
            <stop offset="1" stopColor="#dbd9cb" />
          </linearGradient>
          <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#d6e0cc" />
            <stop offset="1" stopColor="#eff0df" />
          </linearGradient>
          <linearGradient id="steps" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#e79772" />
            <stop offset="1" stopColor="#c9704b" />
          </linearGradient>
          <filter id="shadow">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>
        <circle cx="256" cy="138" r="116" fill="#dce4d3" opacity=".5" />
        <circle cx="389" cy="48" r="18" fill="#e9b68a" />
        <circle cx="376" cy="42" r="6" fill="#f1ceab" opacity=".6" />
        <path d="M389 99l7 12 14-2-9 11 4 14-12-8-12 7 3-14-9-11 14 2z" fill="#65816c" />
        <ellipse cx="252" cy="270" rx="190" ry="15" fill="#6e7e59" opacity=".13" filter="url(#shadow)" />
        <path d="M56 252l244-74 172 49-238 70z" fill="url(#ground)" />
        <path d="M204 247V130c0-73 128-95 128-17v96l-37 12v-98c0-43-55-25-55 15v98z" fill="#b6bfaa" />
        <path d="M167 236V120c0-74 128-96 128-18v119l-36 11V112c0-43-56-25-56 15v120z" fill="url(#arch)" />
        <path d="M167 120c0-74 128-96 128-18l37 11c0-78-128-56-128 17z" fill="#fffaf0" />
        <path d="M295 221l37-12V113l-37-11z" fill="#c4c7b8" />
        <path d="M119 261v-28l35-11v-27l35-11v-27l35-11v-27l35-11 39 12v27l-35 11v27l-35 11v27l-35 11v28l-35 11z" fill="url(#steps)" />
        <path d="M119 233l35-11 39 12-35 11zm35-38l35-11 39 12-35 11zm35-38l35-11 39 12-35 11zm35-38l35-11 39 12-35 11z" fill="#efb093" />
        <path d="M158 273v-28l35-11v-27l35-11v-27l35-11v-27l35-11v27l-35 11v27l-35 11v27l-35 11v28z" fill="#b66445" />
        <path d="M345 245c-31-24-31-46-19-47 14-2 21 24 20 42-1-34 9-64 21-58 15 8-9 42-20 59 18-21 38-31 41-20 3 10-18 21-39 27z" fill="#6d8872" />
        <path d="M350 246l-2-51" stroke="#526e58" strokeWidth="2" />
        <path d="M88 244c-17-14-19-33-12-36 10-4 15 16 14 30 0-19 12-40 19-33 9 9-9 29-17 38z" fill="#8aa080" />
        <circle cx="237" cy="79" r="8" fill="#bd876c" />
        <path d="M226 95c2-10 15-11 19-2l9 22-9 4-6-14-3 21-13-1z" fill="#365b4d" />
        <path d="M226 123l-3 25m12-23l6 17" stroke="#304c40" strokeWidth="6" strokeLinecap="round" />
        <path d="M222 149h-7m27-6h7" stroke="#283b34" strokeWidth="4" strokeLinecap="round" />
        <path d="M229 97l-12 12-11-3" stroke="#bd876c" strokeWidth="4" strokeLinecap="round" />
        <path d="M206 102l7-2 1 11-7 2z" fill="#fffaf0" />
        <path d="M125 69c20-22 58-25 83-13" fill="none" stroke="#92a389" strokeWidth="1.5" strokeDasharray="4 5" />
        <path d="M196 46l14 11-16 4" fill="none" stroke="#92a389" strokeWidth="1.5" />
        <circle cx="116" cy="84" r="4" fill="#dd9470" />
      </svg>
      <div className="art-label">
        <span>
          <Check size={13} />
        </span>
        كل خطوة، فرصة جديدة
      </div>
    </div>
  );
}

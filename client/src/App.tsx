import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import DailyPyq from './pages/DailyPyq';
import DailyPyqHistory from './pages/DailyPyqHistory';
import MiniGtHistory from './pages/MiniGtHistory';
import Tests from './pages/Tests';
import TestDetail from './pages/TestDetail';
import TestAttempt from './pages/TestAttempt';
import TestResults from './pages/TestResults';
import AppLink from './pages/AppLink';
import Blogs from './pages/Blogs';
import BlogPost from './pages/BlogPost';
import Disclaimer from './pages/Disclaimer';
import PrivacyPolicy from './pages/PrivacyPolicy';
import RefundPolicy from './pages/RefundPolicy';
import TermsAndConditions from './pages/TermsAndConditions';
import NotFound from './pages/NotFound';
import RequireAuth from './components/app/RequireAuth';
import { AppAuthProvider } from './context/AppAuthContext';

// P4 route-level code splitting: the predictor surfaces are self-contained
// and heavy (table + animations + outcome capture) — they ship only when
// their routes are visited, keeping the initial bundle lean.
const Predictor = lazy(() => import('./pages/Predictor'));
const PredictorHistory = lazy(() => import('./pages/PredictorHistory'));
const SignInGate = lazy(() => import('./pages/predictor/SignInGate'));
// Platform Choice Recommender (Feature 06) — self-contained student surface.
const PlatformChoice = lazy(() => import('./pages/PlatformChoice'));
// Readiness Score (Feature 09) — self-contained student surface.
const Readiness = lazy(() => import('./pages/readiness/Readiness'));
// The admin console pulls in xlsx + a rich-text editor — visitors never need
// it on first paint, so it ships only when /admin is opened.
const Admin = lazy(() => import('./pages/Admin'));

const RouteFallback = () => (
  <div className="min-h-[60vh] flex items-center justify-center" role="status" aria-label="Loading">
    <div className="w-8 h-8 rounded-full border-2 border-[#18B6A4] border-t-transparent animate-spin" />
  </div>
);

function ScrollToHash() {
  const location = useLocation();

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const element = document.getElementById(location.hash.slice(1));
    if (!element) {
      return;
    }

    window.requestAnimationFrame(() => {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [location.hash, location.pathname]);

  return null;
}

function App() {
  return (
    <AppAuthProvider>
      <Router>
        <ScrollToHash />
        <div className="bg-[#0A0F14] min-h-screen text-[#F8FAFC] flex flex-col relative">
          <Navbar />
          {/* The navbar is a fixed overlay; this single reservation guarantees
              every route's content starts below it (--nav-h is published by the
              Navbar from its measured height — see index.css for fallbacks). */}
          <main className="flex-grow pt-[var(--nav-h)]">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/app-link" element={<AppLink />} />
              <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
              <Route
                path="/platform-choice"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <RequireAuth><PlatformChoice /></RequireAuth>
                  </Suspense>
                }
              />
              <Route
                path="/readiness"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <RequireAuth><Readiness /></RequireAuth>
                  </Suspense>
                }
              />
              <Route path="/daily-pyq" element={<RequireAuth><DailyPyq /></RequireAuth>} />
              <Route path="/daily-pyq/history" element={<RequireAuth><DailyPyqHistory /></RequireAuth>} />
              <Route path="/mini-gt/history" element={<RequireAuth><MiniGtHistory /></RequireAuth>} />
              <Route path="/mini-cct/history" element={<Navigate to="/mini-gt/history" replace />} />
              <Route path="/tests" element={<RequireAuth><Tests /></RequireAuth>} />
              <Route path="/tests/:quizId" element={<RequireAuth><TestDetail /></RequireAuth>} />
              <Route path="/tests/:quizId/attempt" element={<RequireAuth><TestAttempt /></RequireAuth>} />
              <Route path="/tests/:quizId/results/:attemptId" element={<RequireAuth><TestResults /></RequireAuth>} />
              <Route
                path="/predictor"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <RequireAuth intercept={<SignInGate />}>
                      <Predictor />
                    </RequireAuth>
                  </Suspense>
                }
              />
              <Route
                path="/predictor/history"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <RequireAuth intercept={<SignInGate />}>
                      <PredictorHistory />
                    </RequireAuth>
                  </Suspense>
                }
              />
              <Route
                path="/predictor/history/:id"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <RequireAuth intercept={<SignInGate />}>
                      <PredictorHistory />
                    </RequireAuth>
                  </Suspense>
                }
              />
              {/* Legacy GT predictor retired at Phase 8 (spec §1/§18): exactly
                  one predictor is ever live — old links land on the new one. */}
              <Route path="/gt-predictor" element={<Navigate to="/predictor" replace />} />
              <Route
                path="/admin"
                element={
                  <Suspense fallback={<RouteFallback />}>
                    <Admin />
                  </Suspense>
                }
              />
              {/* Free Login User Dashboard (Feature 08) moved into the Admin
                  Portal as its "Free Users" tab — old links land there. */}
              <Route path="/mentor-dashboard" element={<Navigate to="/admin?tab=free-users" replace />} />
              <Route path="/blogs" element={<Blogs />} />
              <Route path="/blogs/search" element={<Blogs />} />
              <Route path="/blogs/category/:categorySlug" element={<Blogs />} />
              <Route path="/blogs/tag/:tagSlug" element={<Blogs />} />
              <Route path="/blogs/author/:authorId" element={<Blogs />} />
              <Route path="/blog/:slug" element={<BlogPost />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
              <Route path="/refund-policy" element={<RefundPolicy />} />
              <Route path="/disclaimer" element={<Disclaimer />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </main>
          <Footer />
          {/* z-40 (below the navbar's mobile-menu scrim and modal backdrops)
              keeps the floating button from painting over an open menu.
              Calm pill (replaces the old 56px green circle, 2026-12-01): site
              card surface + tiny WhatsApp glyph, still opens the same chat.
              min-h-[44px] keeps the mobile tap target; motion-reduce kills
              the hover lift/arrow nudge for reduced-motion visitors. */}
          <a
            href="https://wa.me/919116303037?text=Hey!%20I%20would%20like%20to%20know%20more%20about%20the%20mentorship%20program!"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Connect one-on-one with a mentor on WhatsApp"
            className="group fixed bottom-6 right-6 z-40 inline-flex min-h-[44px] items-center gap-2.5 rounded-full border border-white/10 bg-eyeconic-card/90 pl-3.5 pr-4 shadow-card-dark backdrop-blur-sm transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-eyeconic-accent/40 hover:bg-eyeconic-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-eyeconic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-eyeconic-bg-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0">
              <path
                fill="#25D366"
                d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
              />
            </svg>
            <span className="whitespace-nowrap text-sm font-medium text-eyeconic-text-primary">
              Connect one-on-one
            </span>
            <span
              aria-hidden="true"
              className="text-eyeconic-accent transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            >
              →
            </span>
          </a>
        </div>
      </Router>
    </AppAuthProvider>
  );
}

export default App;

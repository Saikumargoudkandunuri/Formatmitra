import { useEffect } from 'react';
import { BrowserRouter, Navigate, Routes, Route, useLocation, useParams } from 'react-router-dom';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ToolPage } from './pages/ToolPage';
import { GuidesIndexPage, GuideDetailPage } from './pages/GuidesPage';
import {
  AboutPage,
  ContactPage,
  PrivacyPolicyPage,
  TermsPage,
  NotFoundPage,
} from './pages/TrustPages';
import { AppStateProvider } from './context/AppStateContext';
import { TOOL_BY_SLUG } from './data/tools';
import { resolveSmartRedirect } from './utils/redirects';

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);
  return null;
}

function ToolRouteResolver() {
  const { slug } = useParams();
  if (slug) {
    const tool = TOOL_BY_SLUG[slug];
    if (tool) return <ToolPage tool={tool} />;
    const redirectTarget = resolveSmartRedirect(slug);
    if (redirectTarget) {
      return <Navigate to={redirectTarget} replace />;
    }
  }
  return <NotFoundPage />;
}

export default function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <ScrollManager />
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/guides" element={<GuidesIndexPage />} />
            <Route path="/guides/:slug" element={<GuideDetailPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/:slug" element={<ToolRouteResolver />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AppStateProvider>
  );
}

import AuthGate from "./AuthGate.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertCircle, ArrowLeft, ArrowUpRight, Bell, CalendarDays, Check,
  CheckCircle2, ChevronDown, ChevronRight, Clock3, Copy, FileText, Gauge,
  Globe, Hash, Home, Inbox, Layers3, LoaderCircle, Lock, LogOut, Menu,
  MessageSquare, Palette, Plus, Radio, RefreshCw, Search, Send, Settings,
  ShieldCheck, Sparkles, Target, Users, WandSparkles, X, Bot, ScanSearch,
  Zap, BarChart3, ExternalLink
} from "lucide-react";

const ENV = import.meta.env || {};
const API_BASE = String(
  ENV.VITE_API_URL || (ENV.DEV ? "http://localhost:4000/api/v1" : "/api/v1")
).replace(/\/$/, "");

const PLATFORMS = ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "TIKTOK", "YOUTUBE", "X", "PINTEREST", "THREADS"];
const EMPTY_DATA = {
  summary: {}, content: [], accounts: [], calendar: [], approvals: [], runs: [],
  inbox: [], analytics: [], competitors: [], automations: []
};

const NAVIGATION = [
  { group: "WORKSPACE", items: [["Overview", Home], ["Content Studio", FileText], ["Publishing Calendar", CalendarDays], ["Social Accounts", Radio], ["Unified Inbox", Inbox]] },
  { group: "INTELLIGENCE", items: [["AI Agents", Sparkles], ["Analytics", Activity], ["Competitor Research", Target], ["Social Listening", Search]] },
  { group: "OPERATIONS", items: [["Campaigns", Layers3], ["Automations", WandSparkles], ["Approvals", CheckCircle2], ["Team", Users]] },
  { group: "PREFERENCES", items: [["Brand Profile", Hash], ["Settings", Settings]] }
];

const PUBLIC_ROUTES = {
  "/": {
    key: "home",
    title: "SocialOps AI — Autonomous Social Media Operations",
    description: "Plan, create, govern, publish and measure social campaigns with coordinated AI agents."
  },
  "/features": {
    key: "features",
    title: "SocialOps AI Features — Autonomous Marketing Agents",
    description: "Explore content repurposing, brand governance, inbox triage, approvals and social operations automation."
  },
  "/pricing": {
    key: "pricing",
    title: "SocialOps AI Pricing — Plans for Teams and Agencies",
    description: "Compare SocialOps AI plans for creators, marketing teams and agencies."
  },
  "/guides": {
    key: "guides",
    title: "SocialOps AI Guides — Social Media Operations Playbooks",
    description: "Practical guides for brand voice, content approvals and social media operations."
  },
  "/contact": {
    key: "contact",
    title: "Contact SocialOps AI",
    description: "Talk to SocialOps AI about agency workspaces, integrations and onboarding."
  }
};

const MODULES = [
  { icon: Bot, title: "Autonomous Content Repurposing", text: "Turn one source asset into platform-aware drafts for each selected channel." },
  { icon: ScanSearch, title: "Revenue-aware Inbox", text: "Identify buyer-intent conversations and prepare on-brand replies for review." },
  { icon: ShieldCheck, title: "Brand Brain & Governance", text: "Keep voice, audience, style rules and review checks together in one workspace." },
  { icon: CalendarDays, title: "Publishing Operations", text: "Coordinate approvals, connected accounts and scheduled publishing." },
  { icon: WandSparkles, title: "Workflow Automation", text: "Connect repeatable operational steps to content and engagement events." },
  { icon: Target, title: "Trend & Competitor Intelligence", text: "Organize market signals and turn observations into actionable recommendations." }
];

const PLANS = [
  { id: "starter", name: "Starter", price: "$0", cadence: "forever", description: "For creators exploring a more organized social workflow.", actions: "10 Agent Actions / month", features: ["1 workspace", "Brand profile", "Content Studio", "Human review workflow"], selfServe: false },
  { id: "growth", name: "Growth", price: "$49", cadence: "/month", description: "For founders and lean teams publishing across multiple channels.", actions: "500 Agent Actions / month", features: ["Cross-platform repurposing", "Brand governance checks", "Inbox triage tools", "Multi-provider agent support"], selfServe: true, featured: true },
  { id: "agency", name: "Agency", price: "$149", cadence: "/month", description: "For freelancers and agencies coordinating multiple client brands.", actions: "2,500 pooled Agent Actions / month", features: ["Multi-client workflows", "External approval workflow", "Shared agent usage", "Trend and calendar tools"], selfServe: true },
  { id: "scale", name: "Scale", price: "$299", cadence: "/month", description: "For larger teams with higher-volume social operations.", actions: "10,000 pooled Agent Actions / month", features: ["Advanced governance rules", "High-volume usage", "Priority onboarding", "Usage add-ons"], selfServe: true }
];

const GUIDES = [
  { slug: "approval-workflows", category: "Operations", title: "How to set up content approvals without bottlenecking publishing", time: "4 min read", body: "Define a clear draft-to-review process, set an accountable approver, and keep feedback attached to the content item. Use automated checks to catch avoidable issues before a human review." },
  { slug: "brand-voice", category: "AI Agents", title: "Keeping brand voice consistent across AI providers", time: "5 min read", body: "Centralize your audience, tone, product positioning and do-not-use rules in a Brand Brain. Reuse the same context whenever an agent creates or reviews content." },
  { slug: "competitor-research", category: "Intelligence", title: "A practical framework for competitor tracking", time: "4 min read", body: "Track positioning, content themes, publishing cadence and audience response. Focus on useful patterns and opportunities rather than copying competitors or chasing vanity metrics." }
];

function prettyPlatform(value = "") {
  const key = String(value).toUpperCase();
  return key === "X" ? "X" : key.charAt(0) + key.slice(1).toLowerCase();
}

function getArray(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.results)) return value.results;
  return [];
}

function safeText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string" || typeof value === "number") return String(value);
  return fallback;
}

function formatDate(value) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return safeText(value);
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const token = localStorage.getItem("socialops.token");
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: "include"
    });
  } catch {
    throw new Error("Could not connect to SocialOps. Check the API URL and try again.");
  }
  const contentType = response.headers.get("content-type") || "";
  let payload;
  try {
    payload = contentType.includes("application/json") ? await response.json() : await response.text();
  } catch {
    payload = null;
  }
  if (response.status === 401 && token) {
    localStorage.removeItem("socialops.token");
    window.location.reload();
  }
  if (!response.ok) {
    const message = payload && typeof payload === "object"
      ? payload.error || payload.message
      : payload;
    throw new Error(message || `Request failed with status ${response.status}.`);
  }
  return payload;
}

function usePathname() {
  const [pathname, setPathname] = useState(() => window.location.pathname || "/");
  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || "/");
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const navigate = useCallback((to) => {
    if (!to || to === window.location.pathname) return;
    window.history.pushState({}, "", to);
    setPathname(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  return [pathname, navigate];
}

function AppErrorBoundary({ children }) {
  const [error, setError] = useState(null);
  if (error) {
    return (
      <div className="so-fatal">
        <AlertCircle size={34} />
        <h1>SocialOps could not render this screen</h1>
        <p>{error.message || "An unexpected application error occurred."}</p>
        <button className="so-button so-primary" onClick={() => window.location.reload()}>Reload application</button>
      </div>
    );
  }
  return (
    <ReactErrorBoundary onError={setError}>{children}</ReactErrorBoundary>
  );
}

class ReactErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { this.props.onError?.(error); }
  render() {
    if (this.state.error) return null;
    return this.props.children;
  }
}

function usePageMeta(title, description) {
  useEffect(() => {
    document.title = title;
    let tag = document.querySelector('meta[name="description"]');
    if (!tag) {
      tag = document.createElement("meta");
      tag.setAttribute("name", "description");
      document.head.appendChild(tag);
    }
    tag.setAttribute("content", description || "SocialOps AI autonomous social media operations.");
  }, [title, description]);
}

function PublicSite({ pathname, navigate, hasWorkspace }) {
  const route = PUBLIC_ROUTES[pathname] || PUBLIC_ROUTES["/"];
  const [demoInput, setDemoInput] = useState("We launched a new service that helps growing businesses turn customer insights into better marketing decisions.");
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoPlatform, setDemoPlatform] = useState("LINKEDIN");
  const [demoPosts, setDemoPosts] = useState(() => makeDemoPosts("We launched a new service that helps growing businesses turn customer insights into better marketing decisions."));
  const [selectedGuide, setSelectedGuide] = useState(null);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [billingEmail, setBillingEmail] = useState("");
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState("");

  usePageMeta(route.title, route.description);

  function generateDemo(event) {
    event.preventDefault();
    if (!demoInput.trim()) return;
    setDemoLoading(true);
    window.setTimeout(() => {
      setDemoPosts(makeDemoPosts(demoInput.trim()));
      setDemoPlatform("LINKEDIN");
      setDemoLoading(false);
    }, 350);
  }

  function openDraft(post) {
    try { localStorage.setItem("socialops.seed_draft", JSON.stringify(post)); } catch { /* storage may be disabled */ }
    navigate("/app");
  }

  async function beginCheckout(event) {
    event.preventDefault();
    setBillingError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail.trim())) {
      setBillingError("Enter a valid billing email address.");
      return;
    }
    setBillingBusy(true);
    try {
      const result = await apiRequest("/billing/checkout", {
        method: "POST",
        body: JSON.stringify({
          plan: checkoutPlan.id,
          email: billingEmail.trim(),
          organizationId: localStorage.getItem("socialops.organization") || undefined
        })
      });
      if (!result?.url) throw new Error("The billing service did not return a checkout URL.");
      window.location.assign(result.url);
    } catch (error) {
      setBillingError(error.message);
      setBillingBusy(false);
    }
  }

  const navItems = [["Overview", "/"], ["Features", "/features"], ["Pricing", "/pricing"], ["Guides", "/guides"], ["Contact", "/contact"]];
  const activePost = demoPosts.find((post) => post.platform === demoPlatform) || demoPosts[0];

  return (
    <div className="so-public">
      <header className="so-public-header">
        <button className="so-brand" onClick={() => navigate("/")} aria-label="SocialOps home">
          <span className="so-brand-mark">S</span><span>socialops<span className="so-brand-dot">.ai</span></span>
        </button>
        <nav className="so-public-nav" aria-label="Main navigation">
          {navItems.map(([label, path]) => (
            <button key={path} className={pathname === path ? "active" : ""} onClick={() => { setSelectedGuide(null); navigate(path); }}>{label}</button>
          ))}
        </nav>
        <div className="so-header-actions">
          <button className="so-button so-quiet" onClick={() => navigate("/pricing")}>View plans</button>
          <button className="so-button so-primary" onClick={() => navigate("/app")}>{hasWorkspace ? "Open workspace" : "Start free"}<ArrowUpRight size={16} /></button>
        </div>
      </header>

      <main className="so-public-main">
        {route.key === "home" && (
          <>
            <section className="so-hero so-container">
              <div className="so-hero-copy">
                <div className="so-eyebrow"><span className="so-live-dot" /> AUTONOMOUS SOCIAL MEDIA OPERATIONS</div>
                <h1>Stop managing social manually. <span>Deploy agents that execute.</span></h1>
                <p className="so-lead">SocialOps coordinates the work behind consistent social growth: repurpose source material, protect brand voice, organize approvals, triage conversations and connect publishing activity to business outcomes.</p>
                <div className="so-row so-wrap">
                  <button className="so-button so-primary so-large" onClick={() => navigate("/app")}>{hasWorkspace ? "Go to your workspace" : "Create free workspace"}<ArrowUpRight size={17} /></button>
                  <button className="so-button so-secondary so-large" onClick={() => navigate("/pricing")}>Explore plans</button>
                </div>
                <div className="so-proof"><span><Check size={15} /> One source, multiple channels</span><span><Check size={15} /> Human approval controls</span><span><Check size={15} /> Shared brand context</span></div>
              </div>
              <div className="so-hero-visual" aria-label="SocialOps agent workflow preview">
                <div className="so-orbit so-orbit-one" /><div className="so-orbit so-orbit-two" />
                <div className="so-visual-core"><Sparkles size={36} /><strong>SocialOps</strong><small>Agent orchestration</small></div>
                <div className="so-float-card so-card-top"><Bot size={17} /><span><b>Repurpose Agent</b><small>3 channel drafts ready</small></span><CheckCircle2 size={17} /></div>
                <div className="so-float-card so-card-bottom"><ShieldCheck size={17} /><span><b>Governance Agent</b><small>Brand checks completed</small></span><CheckCircle2 size={17} /></div>
              </div>
            </section>
            <section className="so-container so-demo-section">
              <div className="so-section-heading"><div className="so-eyebrow">TRY THE WORKFLOW</div><h2>One idea. Different posts for every channel.</h2><p>Try the local demo to see how one source message can be reshaped for different platform conventions.</p></div>
              <div className="so-demo-grid so-panel">
                <form onSubmit={generateDemo} className="so-demo-form">
                  <label htmlFor="demo-source">Your source idea</label>
                  <textarea id="demo-source" value={demoInput} onChange={(e) => setDemoInput(e.target.value)} rows={7} maxLength={3000} />
                  <button className="so-button so-primary" type="submit" disabled={demoLoading || !demoInput.trim()}>{demoLoading ? <LoaderCircle className="so-spin" size={17} /> : <WandSparkles size={17} />}{demoLoading ? "Adapting content…" : "Generate sample posts"}</button>
                  <p className="so-muted so-small">This public preview is illustrative. It does not publish content or call a connected social account.</p>
                </form>
                <div className="so-demo-result">
                  <div className="so-tabs">{demoPosts.map((post) => <button key={post.platform} className={demoPlatform === post.platform ? "active" : ""} onClick={() => setDemoPlatform(post.platform)}>{prettyPlatform(post.platform)}</button>)}</div>
                  {activePost && <article className="so-output-card"><div className="so-output-heading"><span className="so-pill">{prettyPlatform(activePost.platform)}</span><button className="so-icon-button" aria-label="Copy sample post" onClick={() => navigator.clipboard?.writeText(activePost.body)}><Copy size={15} /></button></div><h3>{activePost.title}</h3><p className="so-preline">{activePost.body}</p><button className="so-button so-secondary" onClick={() => openDraft(activePost)}>Open as workspace draft<ArrowUpRight size={15} /></button></article>}
                </div>
              </div>
            </section>
            <section className="so-container so-section">
              <div className="so-section-heading"><div className="so-eyebrow">THE AGENT ECOSYSTEM</div><h2>From content request to coordinated execution.</h2><p>Specialized agents work from the same workspace context, with approval controls for sensitive actions.</p></div>
              <div className="so-module-grid">{MODULES.map(({ icon: Icon, title, text }) => <article className="so-panel so-module-card" key={title}><span className="so-module-icon"><Icon size={21} /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
            </section>
            <section className="so-container so-bottom-cta so-panel"><div><div className="so-eyebrow">READY TO REDUCE OPERATIONAL CHURN?</div><h2>Put your social workflow in motion.</h2><p>Start with a workspace and connect the channels and workflows your team actually uses.</p></div><button className="so-button so-primary so-large" onClick={() => navigate("/app")}>Create your workspace<ArrowUpRight size={17} /></button></section>
          </>
        )}

        {route.key === "features" && <section className="so-container so-section so-inner-page"><div className="so-eyebrow">PLATFORM CAPABILITIES</div><h1>One operations layer for your social channels.</h1><p className="so-lead">Coordinate content, brand quality, engagement and publishing rather than moving between disconnected tools.</p><div className="so-module-grid">{MODULES.map(({ icon: Icon, title, text }) => <article className="so-panel so-module-card" key={title}><span className="so-module-icon"><Icon size={21} /></span><h3>{title}</h3><p>{text}</p></article>)}</div><button className="so-button so-primary" onClick={() => navigate("/app")}>Launch workspace<ArrowUpRight size={16} /></button></section>}

        {route.key === "pricing" && <section className="so-container so-section so-inner-page"><div className="so-eyebrow">SIMPLE, TRANSPARENT PLANS</div><h1>Choose the capacity your operation needs.</h1><p className="so-lead">Agent actions and provider usage can vary by workflow. Review included limits and expand capacity as your team grows.</p><div className="so-pricing-grid">{PLANS.map((plan) => <article className={`so-panel so-plan ${plan.featured ? "featured" : ""}`} key={plan.id}><div className="so-plan-badge">{plan.featured ? "MOST POPULAR" : plan.name.toUpperCase()}</div><h2>{plan.name}</h2><div className="so-price">{plan.price}<small>{plan.cadence}</small></div><p>{plan.description}</p><strong className="so-plan-actions">{plan.actions}</strong><ul>{plan.features.map((feature) => <li key={feature}><Check size={15} />{feature}</li>)}</ul><button className={`so-button ${plan.featured ? "so-primary" : "so-secondary"} so-full`} onClick={() => plan.selfServe ? (setCheckoutPlan(plan), setBillingError("")) : navigate("/app")}>{plan.selfServe ? `Choose ${plan.name}` : "Start free"}</button></article>)}</div>
          {checkoutPlan && <div className="so-panel so-checkout"><button className="so-icon-button so-close" aria-label="Close checkout" onClick={() => setCheckoutPlan(null)}><X size={18} /></button><div className="so-eyebrow">SECURE CHECKOUT</div><h2>Subscribe to {checkoutPlan.name}</h2><p>{checkoutPlan.price} per month. You will continue to the payment provider to complete checkout.</p><form onSubmit={beginCheckout}><label htmlFor="billing-email">Billing email</label><input id="billing-email" type="email" required value={billingEmail} onChange={(e) => setBillingEmail(e.target.value)} placeholder="you@company.com" />{billingError && <p className="so-error-text">{billingError}</p>}<button className="so-button so-primary" disabled={billingBusy}>{billingBusy ? <LoaderCircle className="so-spin" size={16} /> : <Lock size={16} />}{billingBusy ? "Creating checkout…" : "Continue to payment"}</button></form></div>}
        </section>}

        {route.key === "guides" && <section className="so-container so-section so-inner-page"><div className="so-eyebrow">GUIDES & PLAYBOOKS</div><h1>Practical social operations knowledge.</h1><p className="so-lead">Ideas for building repeatable workflows across content, approvals, AI agents and market intelligence.</p>{selectedGuide ? <article className="so-panel so-guide-detail"><button className="so-text-button" onClick={() => setSelectedGuide(null)}><ArrowLeft size={15} /> All guides</button><div className="so-eyebrow">{selectedGuide.category} · {selectedGuide.time}</div><h2>{selectedGuide.title}</h2><p>{selectedGuide.body}</p><button className="so-button so-primary" onClick={() => navigate("/app")}>Apply this in your workspace</button></article> : <div className="so-module-grid">{GUIDES.map((guide) => <article className="so-panel so-module-card" key={guide.slug}><div className="so-eyebrow">{guide.category} · {guide.time}</div><h3>{guide.title}</h3><p>{guide.body}</p><button className="so-text-button" onClick={() => setSelectedGuide(guide)}>Read guide<ChevronRight size={15} /></button></article>)}</div>}</section>}

        {route.key === "contact" && <section className="so-container so-section so-inner-page"><div className="so-eyebrow">CONTACT & SALES</div><h1>Let's improve your social operation.</h1><p className="so-lead">For agency workflows, team rollouts or integration questions, start a workspace and use its connected channels and operational context to scope the right setup.</p><div className="so-panel so-contact-card"><h2>Start with a workspace</h2><p>Explore the product, set up your Brand Brain and connect the channels your team is authorized to manage.</p><button className="so-button so-primary" onClick={() => navigate("/app")}>Open SocialOps<ArrowUpRight size={16} /></button></div></section>}
      </main>
      <footer className="so-public-footer"><button className="so-brand" onClick={() => navigate("/")}><span className="so-brand-mark">S</span><span>socialops<span className="so-brand-dot">.ai</span></span></button><span>Autonomous social media operations with human oversight.</span><div>{navItems.slice(1).map(([label, path]) => <button key={path} onClick={() => navigate(path)}>{label}</button>)}</div></footer>
    </div>
  );
}

function makeDemoPosts(source) {
  const compact = String(source || "").replace(/\s+/g, " ").trim();
  const hook = compact.length > 170 ? `${compact.slice(0, 167)}…` : compact;
  return [
    { platform: "LINKEDIN", title: "A practical insight for your professional audience", body: `A useful lesson for teams building what comes next:\n\n${hook}\n\nThe opportunity is not simply to do more. It is to create a repeatable process that helps your team make better decisions, deliver consistently and learn from every interaction.\n\nWhat would this change in your workflow?` },
    { platform: "X", title: "A concise conversation starter", body: `${hook}\n\nThe takeaway: make the process repeatable, keep the message clear and learn from the response.\n\nWhat would you add?` },
    { platform: "INSTAGRAM", title: "An audience-first caption", body: `A small shift can make a real difference. ✨\n\n${hook}\n\nSave this idea, share it with your team and tell us what you would try first.\n\n#SocialStrategy #MarketingOperations #BusinessGrowth` }
  ];
}

const PUBLIC_STYLES = `
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#080d19;color:#e8edf7;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}button,input,textarea,select{font:inherit}.so-public{min-height:100vh;background:radial-gradient(circle at 82% 4%,rgba(74,91,174,.16),transparent 27%),#080d19;color:#e8edf7}.so-public-header{height:76px;padding:0 clamp(18px,5vw,76px);display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #1d2a40;background:rgba(8,13,25,.84);backdrop-filter:blur(14px);position:sticky;top:0;z-index:20}.so-brand{display:flex;align-items:center;gap:9px;background:none;border:0;color:#eff3ff;font-size:17px;font-weight:800;cursor:pointer}.so-brand-mark{width:30px;height:30px;display:grid;place-items:center;border-radius:9px;background:linear-gradient(135deg,#8c7bff,#3ca9c9);color:white;font-weight:900}.so-brand-dot{color:#8d83ff}.so-public-nav{display:flex;gap:5px}.so-public-nav button,.so-public-footer button{border:0;background:none;color:#aebbd0;padding:10px 12px;font-size:12px;cursor:pointer;border-radius:8px}.so-public-nav button:hover,.so-public-nav button.active,.so-public-footer button:hover{color:white;background:#17243a}.so-header-actions{display:flex;align-items:center;gap:8px}.so-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid #344968;border-radius:10px;padding:10px 13px;background:#15243b;color:#eaf0fc;font-size:12px;font-weight:700;cursor:pointer;text-decoration:none;transition:transform .15s,border-color .15s,background .15s}.so-button:hover{border-color:#8d82ff;transform:translateY(-1px)}.so-button:disabled{opacity:.55;cursor:not-allowed;transform:none}.so-primary{background:linear-gradient(120deg,#7064e8,#4e80e9);border-color:transparent;color:white}.so-secondary{background:#14233a}.so-quiet{background:transparent;border-color:transparent;color:#b6c3d8}.so-large{padding:13px 17px;font-size:13px}.so-full{width:100%}.so-public-main{overflow:hidden}.so-container{width:min(1160px,calc(100% - 40px));margin:0 auto}.so-hero{min-height:570px;padding:78px 0 64px;display:grid;grid-template-columns:1.05fr .95fr;align-items:center;gap:35px}.so-eyebrow{font-size:10px;letter-spacing:.17em;color:#a79eff;font-weight:850;margin-bottom:15px}.so-live-dot{width:7px;height:7px;border-radius:50%;background:#49d7a0;display:inline-block;box-shadow:0 0 12px #49d7a0;margin-right:6px}.so-hero h1,.so-inner-page h1{font-size:clamp(38px,5vw,62px);line-height:1.04;letter-spacing:-.055em;margin:0 0 22px;max-width:720px}.so-hero h1 span{background:linear-gradient(90deg,#a99bff,#6fd7e1);-webkit-background-clip:text;background-clip:text;color:transparent}.so-lead{font-size:16px;line-height:1.75;color:#9eafc7;max-width:680px;margin:0 0 26px}.so-row{display:flex;align-items:center;gap:10px}.so-wrap{flex-wrap:wrap}.so-proof{display:flex;flex-wrap:wrap;gap:15px;margin-top:25px;color:#9babc3;font-size:11px}.so-proof span{display:flex;align-items:center;gap:5px}.so-proof svg{color:#5bd8aa}.so-hero-visual{height:420px;position:relative;display:grid;place-items:center}.so-visual-core{z-index:2;width:174px;height:174px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:white;background:radial-gradient(circle at 35% 25%,#8a7cf9,#292e68 65%,#14213c);box-shadow:0 0 70px #7666e955,0 0 0 18px #7666e912}.so-visual-core strong{font-size:16px}.so-visual-core small{color:#c0c5eb;font-size:10px}.so-orbit{position:absolute;border:1px solid #6976bd55;border-radius:50%;animation:so-orbit 32s linear infinite}.so-orbit-one{width:340px;height:340px}.so-orbit-two{width:410px;height:410px;border-style:dashed;animation-direction:reverse}.so-float-card{position:absolute;z-index:3;display:flex;align-items:center;gap:10px;background:#14233a;border:1px solid #46527a;border-radius:12px;padding:13px 15px;box-shadow:0 18px 44px #0008}.so-float-card svg:first-child{color:#a99eff}.so-float-card svg:last-child{color:#5bd8aa}.so-float-card span{display:grid;gap:3px}.so-float-card b{font-size:11px}.so-float-card small{font-size:10px;color:#97a8c1}.so-card-top{top:60px;right:0}.so-card-bottom{bottom:55px;left:0}@keyframes so-orbit{to{transform:rotate(360deg)}}.so-section{padding:68px 0}.so-demo-section{padding-top:22px}.so-section-heading{text-align:center;margin:0 auto 30px;max-width:720px}.so-section-heading h2,.so-bottom-cta h2{font-size:clamp(27px,3vw,40px);letter-spacing:-.04em;margin:0 0 12px}.so-section-heading p,.so-bottom-cta p{color:#93a4be;line-height:1.7;font-size:13px}.so-panel{border:1px solid #23334d;background:linear-gradient(145deg,rgba(19,31,52,.92),rgba(12,21,37,.96));border-radius:16px;padding:20px;box-shadow:0 12px 40px #0002}.so-demo-grid{display:grid;grid-template-columns:.9fr 1.1fr;gap:22px}.so-demo-form label,.so-checkout label{font-size:12px;color:#afbdd2;font-weight:650;display:block;margin-bottom:8px}.so-demo-form textarea,.so-checkout input{width:100%;box-sizing:border-box;background:#0b1526;border:1px solid #2b3e5c;border-radius:9px;color:#edf3ff;padding:12px;font-size:13px;line-height:1.6;margin-bottom:12px;outline:none}.so-demo-form textarea:focus,.so-checkout input:focus{border-color:#8b80ff;box-shadow:0 0 0 3px #8b80ff20}.so-muted{color:#8fa0ba}.so-small{font-size:11px;line-height:1.5}.so-tabs{display:flex;gap:6px;flex-wrap:wrap}.so-tabs button{border:1px solid #2c3f5a;border-radius:8px;padding:7px 10px;background:transparent;color:#9eafc8;font-size:11px;cursor:pointer}.so-tabs button.active{background:#26365a;color:#fff;border-color:#796fed}.so-output-card{margin-top:14px;background:#0b1526;border:1px solid #263954;border-radius:12px;padding:17px}.so-output-heading{display:flex;align-items:center;justify-content:space-between}.so-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:30px;background:#1c3150;color:#b9c9e5;font-size:10px;font-weight:800;letter-spacing:.04em}.so-output-card h3{font-size:15px;margin:15px 0 9px}.so-preline{white-space:pre-wrap;line-height:1.7;font-size:12px;color:#c8d4e7;margin:0 0 18px}.so-icon-button{width:34px;height:34px;display:inline-grid;place-items:center;background:#14233a;color:#c6d2e5;border:1px solid #30435e;border-radius:9px;cursor:pointer}.so-module-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.so-module-card{padding:22px}.so-module-icon{width:36px;height:36px;border-radius:10px;background:#28274f;color:#aaa0ff;display:grid;place-items:center}.so-module-card h3{font-size:15px;margin:17px 0 8px}.so-module-card p{font-size:12px;color:#96a7c0;line-height:1.65;margin:0}.so-bottom-cta{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-top:34px;margin-bottom:65px}.so-bottom-cta p{margin-bottom:0}.so-inner-page{padding-top:75px;padding-bottom:90px;min-height:65vh}.so-inner-page>.so-lead{margin-bottom:32px}.so-pricing-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-top:35px;align-items:stretch}.so-plan{padding:22px 18px;display:flex;flex-direction:column}.so-plan.featured{border-color:#8073f2;box-shadow:0 0 0 1px #8073f255,0 20px 50px #0003}.so-plan-badge{font-size:9px;letter-spacing:.14em;color:#a99eff;font-weight:900}.so-plan h2{font-size:20px;margin:14px 0 5px}.so-price{font-size:34px;font-weight:850;letter-spacing:-.05em;margin:8px 0}.so-price small{font-size:11px;color:#9aabc3;font-weight:500;letter-spacing:0}.so-plan p{font-size:11px;color:#9aabc3;line-height:1.55;min-height:50px}.so-plan-actions{font-size:11px;color:#d5dfff;margin:7px 0}.so-plan ul{padding:0;list-style:none;display:grid;gap:11px;margin:16px 0 22px;flex:1}.so-plan li{display:flex;gap:7px;align-items:flex-start;color:#aab9ce;font-size:11px;line-height:1.4}.so-plan li svg{color:#62d8a7;flex:0 0 auto}.so-checkout{max-width:520px;margin:26px auto 0;position:relative}.so-checkout h2{margin:6px 0}.so-checkout p{color:#9aabc3;font-size:12px}.so-checkout form{display:grid;gap:9px}.so-close{position:absolute;right:14px;top:14px}.so-error-text{color:#ffb8c5!important}.so-guide-detail{max-width:760px;margin-top:25px}.so-guide-detail h2{font-size:27px}.so-guide-detail p,.so-contact-card p{font-size:14px;color:#a2b1c7;line-height:1.8}.so-text-button{display:inline-flex;align-items:center;gap:5px;background:none;border:0;color:#a9a0ff;font-size:12px;font-weight:700;cursor:pointer}.so-contact-card{max-width:620px}.so-public-footer{min-height:90px;border-top:1px solid #1d2a40;padding:24px max(20px,calc((100% - 1160px)/2));display:flex;align-items:center;justify-content:space-between;gap:20px;color:#8192ac;font-size:11px}.so-public-footer>div{display:flex;gap:4px}.so-spin{animation:so-spin 1s linear infinite}@keyframes so-spin{to{transform:rotate(360deg)}}.so-fatal{min-height:100vh;background:#080d19;color:#e8edf7;display:grid;place-content:center;justify-items:center;padding:25px;text-align:center}.so-fatal p{color:#9aabc3;max-width:520px}.so-fatal button{margin-top:14px}
@media(max-width:900px){.so-public-nav{display:none}.so-hero{grid-template-columns:1fr;padding-top:55px}.so-hero-visual{min-height:340px}.so-pricing-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.so-module-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.so-public-header{height:66px;padding:0 14px}.so-container{width:calc(100% - 28px)}.so-header-actions .so-quiet{display:none}.so-hero h1,.so-inner-page h1{font-size:38px}.so-hero{padding:48px 0 24px}.so-hero-visual{height:310px;min-height:310px;transform:scale(.85)}.so-card-top{right:-12px}.so-card-bottom{left:-12px}.so-demo-grid,.so-module-grid,.so-pricing-grid{grid-template-columns:1fr}.so-section{padding:45px 0}.so-bottom-cta{display:block}.so-bottom-cta button{margin-top:16px}.so-public-footer{display:grid;padding:22px 16px}.so-public-footer>div{flex-wrap:wrap}.so-inner-page{padding-top:48px}}
`;

const WORKSPACE_STYLES = `
.so-app{min-height:100vh;background:#080d19;color:#e8edf7;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:flex}
.so-sidebar{width:250px;flex:0 0 250px;background:#0c1424;border-right:1px solid #1d2a40;padding:22px 14px;display:flex;flex-direction:column;gap:22px;min-height:100vh}
.so-sidebar-top{display:flex;align-items:center;justify-content:space-between;padding:0 8px}.so-workspace-name{color:#9aabc4;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:4px 8px 0}
.so-nav-group{margin-top:8px}.so-nav-label{font-size:10px;letter-spacing:.16em;color:#6f819d;font-weight:800;padding:10px 12px}.so-nav-item{width:100%;display:flex;align-items:center;gap:11px;border:0;background:transparent;color:#aebbd0;padding:10px 12px;border-radius:10px;text-align:left;cursor:pointer;font:inherit;font-size:13px;margin:2px 0}.so-nav-item:hover,.so-nav-item.active{background:#182741;color:#fff}.so-nav-item.active{box-shadow:inset 3px 0 #8b7cff}.so-sidebar-bottom{margin-top:auto;border-top:1px solid #1d2a40;padding-top:15px}.so-app-main{min-width:0;flex:1}.so-app-topbar{height:72px;border-bottom:1px solid #1d2a40;display:flex;align-items:center;justify-content:space-between;padding:0 30px;background:rgba(10,16,30,.86);position:sticky;top:0;z-index:10;backdrop-filter:blur(12px)}
.so-top-title{font-weight:750;font-size:17px}.so-top-meta{color:#92a2bb;font-size:12px;margin-top:3px}.so-app-content{max-width:1400px;padding:28px 30px 60px;margin:0 auto}.so-app-header{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:22px}.so-app-header h1{font-size:26px;letter-spacing:-.035em;margin:0 0 7px}.so-app-header p{color:#93a4be;margin:0;max-width:720px;line-height:1.6;font-size:13px}
.so-panel{border:1px solid #23334d;background:linear-gradient(145deg,rgba(19,31,52,.92),rgba(12,21,37,.96));border-radius:16px;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.12)}.so-grid{display:grid;gap:16px}.so-grid-2{grid-template-columns:repeat(2,minmax(0,1fr))}.so-grid-3{grid-template-columns:repeat(3,minmax(0,1fr))}.so-grid-4{grid-template-columns:repeat(4,minmax(0,1fr))}.so-stat-label{color:#90a1bc;font-size:12px}.so-stat-value{font-size:27px;font-weight:800;margin-top:8px;letter-spacing:-.04em}.so-stat-foot{color:#8293ad;font-size:11px;margin-top:5px}.so-section-title{font-weight:750;margin:0 0 14px;font-size:15px}.so-row{display:flex;align-items:center;gap:10px}.so-wrap{flex-wrap:wrap}.so-between{justify-content:space-between}.so-muted{color:#8fa0ba}.so-small{font-size:11px;line-height:1.5}.so-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid #344968;border-radius:10px;padding:10px 13px;background:#15243b;color:#eaf0fc;font:inherit;font-size:12px;font-weight:700;cursor:pointer;text-decoration:none;transition:transform .15s,border-color .15s,background .15s}.so-button:hover{border-color:#8d82ff;transform:translateY(-1px)}.so-button:disabled{opacity:.55;cursor:not-allowed;transform:none}.so-primary{background:linear-gradient(120deg,#7064e8,#4e80e9);border-color:transparent;color:white}.so-secondary{background:#14233a}.so-quiet{background:transparent;border-color:transparent;color:#b6c3d8}.so-danger{border-color:#633847;background:#311b29;color:#ffb9c7}.so-full{width:100%}.so-large{padding:13px 17px;font-size:13px}.so-icon-button{width:34px;height:34px;display:inline-grid;place-items:center;background:#14233a;color:#c6d2e5;border:1px solid #30435e;border-radius:9px;cursor:pointer}.so-field{display:grid;gap:7px;margin:12px 0}.so-field label,.so-label{font-size:12px;color:#afbdd2;font-weight:650}.so-field input,.so-field textarea,.so-field select,.so-input{width:100%;box-sizing:border-box;background:#0b1526;border:1px solid #2b3e5c;border-radius:9px;color:#edf3ff;padding:11px 12px;font:inherit;font-size:13px;outline:none}.so-field input:focus,.so-field textarea:focus,.so-field select:focus,.so-input:focus{border-color:#8b80ff;box-shadow:0 0 0 3px rgba(139,128,255,.12)}.so-field textarea{resize:vertical;min-height:100px;line-height:1.55}.so-field select option{background:#0b1526}.so-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:30px;background:#1c3150;color:#b9c9e5;font-size:10px;font-weight:800;letter-spacing:.04em}.so-pill.good{background:#15392f;color:#8ce1bf}.so-pill.warn{background:#3d3020;color:#ffd18a}.so-pill.bad{background:#43232c;color:#ffadbb}.so-list{display:grid;gap:10px}.so-list-item{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;border:1px solid #243650;background:rgba(10,20,36,.55);padding:14px;border-radius:12px}.so-list-item h3{font-size:13px;margin:0 0 6px}.so-list-item p{font-size:12px;color:#9aabc2;line-height:1.55;margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.so-empty{padding:28px;text-align:center;color:#8fa0ba;border:1px dashed #30435e;border-radius:12px;font-size:13px}.so-alert{padding:12px 14px;border-radius:10px;margin-bottom:16px;font-size:12px;line-height:1.55}.so-alert.error{background:#3a1f2a;border:1px solid #683448;color:#ffc0cd}.so-alert.success{background:#16362f;border:1px solid #24624c;color:#a4f0cf}.so-progress{height:7px;background:#1b2a41;border-radius:20px;overflow:hidden}.so-progress span{height:100%;display:block;background:linear-gradient(90deg,#8b7cff,#46c7c4);border-radius:20px}.so-tabs{display:flex;gap:6px;flex-wrap:wrap}.so-tabs button{border:1px solid #2c3f5a;border-radius:8px;padding:7px 10px;background:transparent;color:#9eafc8;font-size:11px;cursor:pointer}.so-tabs button.active{background:#26365a;color:#fff;border-color:#796fed}.so-output-text{white-space:pre-wrap;line-height:1.65;font-size:12px;color:#c8d4e7}.so-chart-bars{height:140px;display:flex;align-items:flex-end;gap:10px;padding:12px 4px 2px}.so-chart-bar{flex:1;min-width:8px;background:linear-gradient(180deg,#8b80ff,#3e8bd8);border-radius:7px 7px 2px 2px;position:relative}.so-chart-labels{display:flex;justify-content:space-around;color:#7f91ad;font-size:10px}.so-form-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:14px}.so-divider{height:1px;background:#23334d;margin:18px 0}.so-mobile-menu{display:none}.so-brand{display:flex;align-items:center;gap:9px;background:none;border:0;color:#eff3ff;font-size:17px;font-weight:800;cursor:pointer}.so-brand-mark{width:30px;height:30px;display:grid;place-items:center;border-radius:9px;background:linear-gradient(135deg,#8c7bff,#3ca9c9);color:white;font-weight:900}.so-spin{animation:so-spin 1s linear infinite}@keyframes so-spin{to{transform:rotate(360deg)}}
.so-bootstrap{min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 15% 10%,#172348,transparent 36%),#080d19;color:#edf2fb}.so-bootstrap-card{width:min(560px,100%)}.so-bootstrap-card h1{font-size:28px;margin:18px 0 8px}.so-bootstrap-card>p{color:#94a6c0;font-size:13px;line-height:1.6}
@media(max-width:1100px){.so-grid-4{grid-template-columns:repeat(2,minmax(0,1fr))}.so-sidebar{width:220px;flex-basis:220px}.so-app-content{padding:22px}}
@media(max-width:760px){.so-app{display:block}.so-sidebar{display:none;position:fixed;z-index:30;inset:0 auto 0 0;width:270px;box-shadow:20px 0 50px #0009}.so-sidebar.open{display:flex}.so-mobile-menu{display:inline-grid}.so-app-topbar{padding:0 16px;height:64px}.so-app-content{padding:18px 14px 44px}.so-app-header{display:block}.so-app-header>.so-row{margin-top:14px}.so-grid-2,.so-grid-3,.so-grid-4{grid-template-columns:1fr}.so-list-item{display:block}.so-list-item>.so-row{margin-top:12px}.so-public-header{padding:12px 16px}.so-public-nav{display:none}.so-header-actions .so-quiet{display:none}.so-hero,.so-demo-grid,.so-bottom-cta{grid-template-columns:1fr!important}.so-hero{padding-top:42px!important}.so-hero-visual{min-height:300px}.so-module-grid,.so-pricing-grid{grid-template-columns:1fr!important}.so-public-footer{display:grid;gap:14px}.so-public-footer>div{flex-wrap:wrap}.so-inner-page h1,.so-hero h1{font-size:36px!important}}
`;

function useWorkspaceData(workspaceId) {
  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!workspaceId) { setData(EMPTY_DATA); return; }
    setLoading(true);
    setError("");
    const sources = [
      ["summary", "summary", {}], ["content", "content", []], ["accounts", "accounts", []],
      ["calendar", "calendar", []], ["approvals", "approvals", []], ["runs", "agents/runs", []],
      ["inbox", "inbox", []], ["analytics", "analytics", []], ["competitors", "competitors", []],
      ["automations", "automations", []]
    ];
    const results = await Promise.allSettled(sources.map(([, endpoint]) => apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/${endpoint}`)));
    const next = { ...EMPTY_DATA };
    const failures = [];
    results.forEach((result, index) => {
      const [key, , fallback] = sources[index];
      if (result.status === "fulfilled") {
        next[key] = Array.isArray(fallback) ? getArray(result.value) : (result.value && typeof result.value === "object" ? result.value : fallback);
      } else {
        next[key] = fallback;
        failures.push(`${key}: ${result.reason?.message || "failed to load"}`);
      }
    });
    setData(next);
    if (failures.length) setError(`Some workspace data could not be loaded. ${failures.join(" · ")}`);
    setLoading(false);
  }, [workspaceId]);
  useEffect(() => { load(); }, [load]);
  return { data, setData, loading, error, setError, load };
}

function WorkspaceApp({ navigate, onBackToSite, onOpenPricing }) {
  const [workspaceId, setWorkspaceId] = useState(() => localStorage.getItem("socialops.workspace") || "");
  const [organizationName, setOrganizationName] = useState(localStorage.getItem("socialops.organization_name") || "My Organization");
  const [workspaceName, setWorkspaceName] = useState(localStorage.getItem("socialops.workspace_name") || "My Workspace");
  const [websiteSeed, setWebsiteSeed] = useState("");
  const [bootstrapping, setBootstrapping] = useState(false);
  const [page, setPage] = useState("Overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef(null);
  const { data, setData, loading, error, setError, load } = useWorkspaceData(workspaceId);

  const [brand, setBrand] = useState({ voice: "", audience: "", guidelines: "", primaryColor: "#7568ed", secondaryColor: "#35b8c8" });
  const [brandBusy, setBrandBusy] = useState(false);
  const [agentUsage, setAgentUsage] = useState({ totalUnits: 0, limitUnits: 10, byAction: [] });
  const [showComposer, setShowComposer] = useState(false);
  const [editingContentId, setEditingContentId] = useState("");
  const [draft, setDraft] = useState({ title: "", body: "", platform: "LINKEDIN" });
  const [composerBusy, setComposerBusy] = useState(false);
  const [composerAiBusy, setComposerAiBusy] = useState(false);
  const [repurposeForm, setRepurposeForm] = useState({ source: "", sourceType: "brief", platforms: ["LINKEDIN", "INSTAGRAM", "X"], objective: "Build awareness and qualified engagement" });
  const [repurposeBusy, setRepurposeBusy] = useState(false);
  const [agentRole, setAgentRole] = useState("Content Strategist");
  const [agentProvider, setAgentProvider] = useState("gemini");
  const [agentTask, setAgentTask] = useState("");
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentResult, setAgentResult] = useState("");
  const [governanceResult, setGovernanceResult] = useState(null);
  const [triageResults, setTriageResults] = useState({});
  const [triageBusyId, setTriageBusyId] = useState("");
  const [inboxFilter, setInboxFilter] = useState("ALL");
  const [scheduleForm, setScheduleForm] = useState({ contentItemId: "", socialAccountId: "", scheduledAt: "" });
  const [strategicResult, setStrategicResult] = useState("");
  const [strategicBusy, setStrategicBusy] = useState(false);
  const [trendSignals, setTrendSignals] = useState("");
  const [search, setSearch] = useState("");
  const [campaigns, setCampaigns] = useState(() => readLocalArray("socialops.campaigns"));
  const [campaignForm, setCampaignForm] = useState({ name: "", objective: "", channel: "LINKEDIN" });
  const [team, setTeam] = useState(() => readLocalArray("socialops.team"));
  const [teamForm, setTeamForm] = useState({ name: "", email: "", role: "Editor" });
  const [selectedContent, setSelectedContent] = useState(null);

  const activeAccounts = useMemo(() => data.accounts.filter((account) => account && account.isActive !== false && account.isDevelopment !== true), [data.accounts]);
  const pendingApprovals = useMemo(() => data.approvals.filter((item) => !["APPROVED", "REJECTED", "PUBLISHED"].includes(String(item.status || "").toUpperCase())), [data.approvals]);
  const filteredInbox = useMemo(() => data.inbox.filter((item) => inboxFilter === "ALL" || String(item.status || item.intent || "").toUpperCase().includes(inboxFilter)), [data.inbox, inboxFilter]);
  const filteredContent = useMemo(() => data.content.filter((item) => `${item.title || ""} ${item.body || ""} ${item.platform || ""}`.toLowerCase().includes(search.toLowerCase())), [data.content, search]);

  useEffect(() => {
    document.title = `${page} — SocialOps AI Workspace`;
  }, [page]);
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);
  useEffect(() => { try { localStorage.setItem("socialops.campaigns", JSON.stringify(campaigns)); } catch { /* ignore */ } }, [campaigns]);
  useEffect(() => { try { localStorage.setItem("socialops.team", JSON.stringify(team)); } catch { /* ignore */ } }, [team]);

  useEffect(() => {
    if (!workspaceId) return;
    apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/brand`).then((value) => setBrand((old) => ({ ...old, ...(value || {}) }))).catch(() => {});
    apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/agent-usage`).then((value) => setAgentUsage((old) => ({ ...old, ...(value || {}) }))).catch(() => {});
  }, [workspaceId, data.runs.length]);

  useEffect(() => {
    if (!workspaceId) return;
    try {
      const raw = localStorage.getItem("socialops.seed_draft");
      if (!raw) return;
      const seeded = JSON.parse(raw);
      localStorage.removeItem("socialops.seed_draft");
      setDraft({ title: seeded.title || "Draft from SocialOps demo", body: seeded.body || "", platform: seeded.platform || "LINKEDIN" });
      setShowComposer(true);
      setPage("Content Studio");
    } catch { /* ignore malformed seed */ }
  }, [workspaceId]);

  const flash = useCallback((message) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 4000);
  }, []);

  async function createWorkspace(event) {
    event.preventDefault();
    setBootstrapping(true);
    setError("");
    try {
      const result = await apiRequest("/bootstrap", {
        method: "POST",
        body: JSON.stringify({ organizationName: organizationName.trim(), workspaceName: workspaceName.trim(), websiteUrl: websiteSeed.trim() || undefined })
      });
      const newWorkspaceId = result?.workspace?.id || result?.workspaceId || result?.id;
      if (!newWorkspaceId) throw new Error("Workspace creation succeeded but the API response did not include a workspace ID.");
      const orgId = result?.organizationId || result?.organization?.id || "";
      localStorage.setItem("socialops.workspace", String(newWorkspaceId));
      if (orgId) localStorage.setItem("socialops.organization", String(orgId));
      localStorage.setItem("socialops.organization_name", organizationName.trim());
      localStorage.setItem("socialops.workspace_name", workspaceName.trim());
      setWorkspaceId(String(newWorkspaceId));
      if (websiteSeed.trim()) {
        const starterBrand = {
          voice: `Clear, helpful and customer-focused. Reflect the positioning of ${workspaceName}.`,
          audience: `Customers and decision-makers relevant to ${workspaceName}.`,
          guidelines: `Use ${websiteSeed.trim()} as a source for brand facts. Avoid unsupported claims and generic filler.`,
          primaryColor: "#7568ed", secondaryColor: "#35b8c8"
        };
        apiRequest(`/workspaces/${encodeURIComponent(newWorkspaceId)}/brand`, { method: "PUT", body: JSON.stringify(starterBrand) }).then(() => setBrand(starterBrand)).catch(() => {});
      }
      flash("Your workspace is ready. Add your brand context and connect your social accounts.");
    } catch (err) {
      setError(err.message || "Could not create your workspace.");
    } finally {
      setBootstrapping(false);
    }
  }

  async function saveDraft(event) {
    event.preventDefault();
    if (!draft.title.trim() && !draft.body.trim()) { setError("Add a title or body before saving."); return; }
    setComposerBusy(true);
    setError("");
    const payload = { title: draft.title.trim() || "Untitled post", body: draft.body.trim(), platform: draft.platform || null };
    try {
      if (editingContentId) {
        await apiRequest(`/content/${encodeURIComponent(editingContentId)}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/content`, { method: "POST", body: JSON.stringify(payload) });
      }
      setDraft({ title: "", body: "", platform: "LINKEDIN" });
      setEditingContentId("");
      setShowComposer(false);
      await load();
      flash(editingContentId ? "Content updated." : "Draft saved to your content library.");
    } catch (err) {
      setError(err.message);
    } finally {
      setComposerBusy(false);
    }
  }

  async function enhanceDraft(mode) {
    if (!draft.body.trim() && !draft.title.trim()) { setError("Write a rough title or note first."); return; }
    setComposerAiBusy(true);
    setError("");
    const prompts = {
      hook: `Rewrite this ${draft.platform || "social media"} post with three strong opening hook options, then provide one polished version. Preserve facts.\nTitle: ${draft.title}\nDraft: ${draft.body}`,
      polish: `Improve this post for ${draft.platform || "social media"} using the saved brand voice, audience and guidelines. Make it clear, useful and natural. Preserve facts.\nTitle: ${draft.title}\nDraft: ${draft.body}`,
      shorten: `Shorten this post for ${draft.platform || "social media"}. Keep the central message and make the wording concise.\n${draft.body || draft.title}`
    };
    try {
      const result = await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/agents/run`, { method: "POST", body: JSON.stringify({ agent: "Copywriter", task: prompts[mode], provider: agentProvider }) });
      const text = typeof result?.result === "string" ? result.result : (result?.result?.text || result?.text || result?.output || "");
      if (!text) throw new Error("The agent returned no content.");
      setDraft((old) => ({ ...old, body: text }));
      flash("Draft updated with the AI result. Review before saving or publishing.");
    } catch (err) {
      setError(err.message);
    } finally {
      setComposerAiBusy(false);
    }
  }

  async function runRepurpose(event) {
    event.preventDefault();
    if (!repurposeForm.source.trim()) { setError("Add a source asset or brief to repurpose."); return; }
    if (!repurposeForm.platforms.length) { setError("Select at least one destination platform."); return; }
    setRepurposeBusy(true);
    setError("");
    try {
      const result = await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/agents/repurpose`, { method: "POST", body: JSON.stringify(repurposeForm) });
      const created = getArray(result?.drafts).length || Number(result?.created || 0);
      await load();
      setRepurposeForm((old) => ({ ...old, source: "" }));
      flash(created ? `${created} platform-specific draft(s) created.` : "Repurposing completed. Check your content library.");
    } catch (err) {
      setError(err.message);
    } finally {
      setRepurposeBusy(false);
    }
  }

  async function runGovernance(item) {
    setGovernanceResult({ id: item.id, loading: true, text: "" });
    try {
      const result = await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/agents/governance`, { method: "POST", body: JSON.stringify({ contentId: item.id }) });
      const output = typeof result?.result === "string" ? result.result : JSON.stringify(result?.result || result, null, 2);
      setGovernanceResult({ id: item.id, loading: false, text: output || "Governance check completed." });
      await load();
    } catch (err) {
      setGovernanceResult(null);
      setError(err.message);
    }
  }

  async function requestApproval(contentId) {
    try {
      await apiRequest(`/content/${encodeURIComponent(contentId)}/request-approval`, { method: "POST", body: JSON.stringify({}) });
      await load();
      flash("Content submitted for approval.");
    } catch (err) { setError(err.message); }
  }

  async function schedulePost(event) {
    event.preventDefault();
    if (!scheduleForm.contentItemId || !scheduleForm.socialAccountId || !scheduleForm.scheduledAt) { setError("Choose a post, an authorized account and a publish date."); return; }
    const scheduledAt = new Date(scheduleForm.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) { setError("Choose a future publish date and time."); return; }
    try {
      await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/schedule`, { method: "POST", body: JSON.stringify({ contentItemId: scheduleForm.contentItemId, socialAccountId: scheduleForm.socialAccountId, scheduledAt: scheduledAt.toISOString() }) });
      setScheduleForm({ contentItemId: "", socialAccountId: "", scheduledAt: "" });
      await load();
      flash("Post added to the publishing calendar.");
    } catch (err) { setError(err.message); }
  }

  async function triageInboxItem(item) {
    setTriageBusyId(String(item.id));
    try {
      const result = await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/agents/triage-inbox`, { method: "POST", body: JSON.stringify({ interactionId: item.id }) });
      setTriageResults((old) => ({ ...old, [item.id]: result?.result || result?.summary || "Triage completed." }));
      await load();
    } catch (err) { setError(err.message); }
    finally { setTriageBusyId(""); }
  }

  async function runAgent(event) {
    event.preventDefault();
    if (!agentTask.trim()) { setError("Describe the task for your agent."); return; }
    setAgentBusy(true);
    setAgentResult("");
    try {
      const result = await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/agents/run`, { method: "POST", body: JSON.stringify({ agent: agentRole, task: agentTask.trim(), provider: agentProvider }) });
      const output = typeof result?.result === "string" ? result.result : (result?.result?.text || result?.text || JSON.stringify(result?.result || result, null, 2));
      setAgentResult(output || "Agent task completed.");
      await load();
      apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/agent-usage`).then(setAgentUsage).catch(() => {});
    } catch (err) { setError(err.message); }
    finally { setAgentBusy(false); }
  }

  async function runStrategicAgent(kind) {
    setStrategicBusy(true);
    setStrategicResult("");
    const endpoint = kind === "calendar" ? "optimize-calendar" : "trend-crisis";
    const body = kind === "calendar" ? { lookbackDays: 30 } : { signals: trendSignals, mode: "BOTH" };
    try {
      const result = await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/agents/${endpoint}`, { method: "POST", body: JSON.stringify(body) });
      setStrategicResult(typeof result?.result === "string" ? result.result : JSON.stringify(result?.result || result, null, 2));
      await load();
    } catch (err) { setError(err.message); }
    finally { setStrategicBusy(false); }
  }

  async function saveBrand(event) {
    event.preventDefault();
    setBrandBusy(true);
    try {
      await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/brand`, { method: "PUT", body: JSON.stringify(brand) });
      flash("Brand Brain saved.");
    } catch (err) { setError(err.message); }
    finally { setBrandBusy(false); }
  }

  function editContent(item) {
    setDraft({ title: item.title || "", body: item.body || "", platform: item.platform || "LINKEDIN" });
    setEditingContentId(String(item.id));
    setSelectedContent(null);
    setShowComposer(true);
    setPage("Content Studio");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function createContentVisual(item) {
    try {
      const visualSvg = createPosterSvg(item, { ...brand, name: workspaceName });
      const updated = await apiRequest(`/content/${encodeURIComponent(item.id)}/visual`, { method: "PUT", body: JSON.stringify({ visualSvg }) });
      const normalized = updated?.id ? updated : { ...item, visualSvg };
      setData((old) => ({ ...old, content: old.content.map((entry) => String(entry.id) === String(item.id) ? { ...entry, ...normalized, visualSvg } : entry) }));
      setSelectedContent({ ...item, ...normalized, visualSvg });
      flash("Branded visual generated and saved.");
    } catch (err) { setError(err.message); }
  }

  async function publishNow(item) {
    const account = activeAccounts.find((entry) => String(entry.platform).toUpperCase() === String(item.platform).toUpperCase()) || activeAccounts[0];
    if (!account) { setError("No authorized publishing account is connected. Open Social Accounts and complete platform authorization first."); return; }
    try {
      await apiRequest(`/workspaces/${encodeURIComponent(workspaceId)}/schedule`, { method: "POST", body: JSON.stringify({ contentItemId: item.id, socialAccountId: account.id, scheduledAt: new Date(Date.now() + 2 * 60 * 1000).toISOString() }) });
      await load();
      setSelectedContent(null);
      setPage("Publishing Calendar");
      flash("Post added to the publishing queue. Check account and platform requirements before it goes live.");
    } catch (err) { setError(err.message); }
  }

  function logoutLocal() {
    if (localStorage.getItem("socialops.token")) {
      localStorage.removeItem("socialops.token");
      localStorage.removeItem("socialops.workspace");
      window.location.assign("/");
      return;
    }
    localStorage.removeItem("socialops.workspace");
    localStorage.removeItem("socialops.organization");
    setWorkspaceId("");
    setData(EMPTY_DATA);
    setPage("Overview");
    flash("Workspace disconnected from this browser.");
  }

  if (!workspaceId) {
    return (
      <div className="so-bootstrap"><style>{WORKSPACE_STYLES}</style><div className="so-bootstrap-card so-panel"><div className="so-brand"><span className="so-brand-mark">S</span><span>socialops<span style={{ color: "#8d83ff" }}>.ai</span></span></div><div className="so-eyebrow" style={{ marginTop: 28 }}>YOUR SOCIAL OPERATIONS WORKSPACE</div><h1>Set up your workspace.</h1><p>Create a workspace to organize your brand context, content drafts, connected social accounts and agent activity. You can add more settings after setup.</p>{error && <div className="so-alert error">{error}</div>}<form onSubmit={createWorkspace}><div className="so-field"><label htmlFor="org-name">Organization name</label><input id="org-name" value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} required maxLength={100} /></div><div className="so-field"><label htmlFor="workspace-name">Workspace name</label><input id="workspace-name" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} required maxLength={100} /></div><div className="so-field"><label htmlFor="website-seed">Website (optional)</label><input id="website-seed" type="url" placeholder="https://example.com" value={websiteSeed} onChange={(e) => setWebsiteSeed(e.target.value)} /></div><button className="so-button so-primary so-full" disabled={bootstrapping}>{bootstrapping ? <LoaderCircle className="so-spin" size={17} /> : <Plus size={17} />}{bootstrapping ? "Creating workspace…" : "Create workspace"}</button></form><div className="so-form-actions"><button className="so-button so-quiet" onClick={onBackToSite}><ArrowLeft size={15} /> Back to website</button></div><p className="so-muted so-small">API: {API_BASE}</p></div></div>
    );
  }

  return (
    <div className="so-app"><style>{WORKSPACE_STYLES}</style>
      <aside className={`so-sidebar ${mobileNavOpen ? "open" : ""}`}>
        <div className="so-sidebar-top"><button className="so-brand" onClick={onBackToSite}><span className="so-brand-mark">S</span><span>socialops<span style={{ color: "#8d83ff" }}>.ai</span></span></button><button className="so-icon-button" onClick={() => setMobileNavOpen(false)} aria-label="Close menu"><X size={16} /></button></div>
        <div className="so-workspace-name">{workspaceName} · {organizationName}</div>
        <div>{NAVIGATION.map((group) => <div className="so-nav-group" key={group.group}><div className="so-nav-label">{group.group}</div>{group.items.map(([label, Icon]) => <button key={label} className={`so-nav-item ${page === label ? "active" : ""}`} onClick={() => { setPage(label); setMobileNavOpen(false); setSelectedContent(null); }}><Icon size={16} />{label}{label === "Approvals" && pendingApprovals.length > 0 && <span className="so-pill warn" style={{ marginLeft: "auto" }}>{pendingApprovals.length}</span>}</button>)}</div>)}</div>
        <div className="so-sidebar-bottom"><button className="so-nav-item" onClick={onBackToSite}><Globe size={16} /> Public website</button><button className="so-nav-item" onClick={onOpenPricing}><Zap size={16} /> Plans & billing</button><button className="so-nav-item" onClick={logoutLocal}><LogOut size={16} /> Disconnect workspace</button></div>
      </aside>
      <section className="so-app-main">
        <header className="so-app-topbar"><div className="so-row"><button className="so-icon-button so-mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open menu"><Menu size={18} /></button><div><div className="so-top-title">{page}</div><div className="so-top-meta">{workspaceName} · Autonomous social operations</div></div></div><div className="so-row"><span className="so-pill good"><span className="so-live-dot" /> Workspace active</span><button className="so-icon-button" aria-label="Refresh workspace" onClick={load}><RefreshCw size={16} /></button></div></header>
        <main className="so-app-content">
          {error && <div className="so-alert error"><div className="so-row"><AlertCircle size={16} /> <span style={{ flex: 1 }}>{error}</span><button className="so-icon-button" onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button></div></div>}
          {notice && <div className="so-alert success"><div className="so-row"><CheckCircle2 size={16} />{notice}</div></div>}
          {loading && <div className="so-muted so-small" style={{ marginBottom: 12 }}><LoaderCircle className="so-spin" size={14} style={{ verticalAlign: "middle" }} /> Refreshing workspace data…</div>}

          {page === "Overview" && <OverviewPage data={data} agentUsage={agentUsage} setPage={setPage} onRefresh={load} />}

          {page === "Content Studio" && <section><PageHeader title="Content Studio" description="Repurpose source material, refine drafts, run governance checks and prepare content for review." actions={<button className="so-button so-primary" onClick={() => { setEditingContentId(""); setDraft({ title: "", body: "", platform: "LINKEDIN" }); setShowComposer((open) => !open); }}><Plus size={16} /> New draft</button>} />
            <div className="so-grid so-grid-2" style={{ marginBottom: 18 }}><div className="so-panel"><h2 className="so-section-title">Autonomous repurposing</h2><p className="so-muted so-small">Provide one source asset and select the channels that need native adaptations.</p><form onSubmit={runRepurpose}><div className="so-field"><label>Source material</label><textarea rows={5} value={repurposeForm.source} onChange={(e) => setRepurposeForm((old) => ({ ...old, source: e.target.value }))} placeholder="Paste a blog excerpt, podcast transcript, product update or brief…" /></div><div className="so-grid so-grid-2"><div className="so-field"><label>Source type</label><select value={repurposeForm.sourceType} onChange={(e) => setRepurposeForm((old) => ({ ...old, sourceType: e.target.value }))}><option value="brief">Brief / rough idea</option><option value="blog">Blog article</option><option value="transcript">Podcast / video transcript</option><option value="url">URL</option><option value="voice_note">Voice note transcript</option></select></div><div className="so-field"><label>Campaign objective</label><input value={repurposeForm.objective} onChange={(e) => setRepurposeForm((old) => ({ ...old, objective: e.target.value }))} /></div></div><div className="so-label">Destination channels</div><div className="so-row so-wrap" style={{ margin: "9px 0 14px" }}>{PLATFORMS.map((platform) => <label key={platform} className="so-pill" style={{ cursor: "pointer" }}><input type="checkbox" checked={repurposeForm.platforms.includes(platform)} onChange={(e) => setRepurposeForm((old) => ({ ...old, platforms: e.target.checked ? [...old.platforms, platform] : old.platforms.filter((value) => value !== platform) }))} />{prettyPlatform(platform)}</label>)}</div><button className="so-button so-primary" disabled={repurposeBusy}>{repurposeBusy ? <LoaderCircle className="so-spin" size={16} /> : <WandSparkles size={16} />}{repurposeBusy ? "Creating channel drafts…" : "Repurpose source"}</button></form></div>
              <div className="so-panel"><div className="so-row so-between"><h2 className="so-section-title">Brand context</h2><button className="so-text-button" onClick={() => setPage("Brand Profile")}>Edit Brand Brain<ChevronRight size={14} /></button></div><div className="so-brand-context"><div><span className="so-stat-label">Brand voice</span><p className="so-output-text">{brand.voice || "Add your voice guidelines to improve generated drafts."}</p></div><div className="so-divider" /><div><span className="so-stat-label">Audience</span><p className="so-output-text">{brand.audience || "Describe the people your brand serves."}</p></div></div></div></div>
            {showComposer && <div className="so-panel" style={{ marginBottom: 18 }}><div className="so-row so-between"><h2 className="so-section-title">{editingContentId ? "Edit draft" : "Create a draft"}</h2><button className="so-icon-button" onClick={() => setShowComposer(false)} aria-label="Close composer"><X size={16} /></button></div><form onSubmit={saveDraft}><div className="so-grid so-grid-2"><div className="so-field"><label>Post title</label><input value={draft.title} onChange={(e) => setDraft((old) => ({ ...old, title: e.target.value }))} placeholder="Campaign message or post headline" /></div><div className="so-field"><label>Platform</label><select value={draft.platform} onChange={(e) => setDraft((old) => ({ ...old, platform: e.target.value }))}>{PLATFORMS.map((platform) => <option key={platform} value={platform}>{prettyPlatform(platform)}</option>)}</select></div></div><div className="so-field"><label>Post content</label><textarea rows={7} value={draft.body} onChange={(e) => setDraft((old) => ({ ...old, body: e.target.value }))} placeholder="Write the content you want to publish…" /></div><div className="so-form-actions"><button type="button" className="so-button so-secondary" disabled={composerAiBusy} onClick={() => enhanceDraft("hook")}>{composerAiBusy ? "Working…" : "Generate hooks"}</button><button type="button" className="so-button so-secondary" disabled={composerAiBusy} onClick={() => enhanceDraft("polish")}>Polish with Brand Brain</button><button type="button" className="so-button so-secondary" disabled={composerAiBusy} onClick={() => enhanceDraft("shorten")}>Shorten</button><span style={{ flex: 1 }} /><button className="so-button so-primary" disabled={composerBusy}>{composerBusy ? "Saving…" : "Save draft"}</button></div></form></div>}
            <div className="so-row so-between" style={{ marginBottom: 12 }}><h2 className="so-section-title" style={{ margin: 0 }}>Content library <span className="so-pill">{data.content.length}</span></h2><input className="so-input" style={{ maxWidth: 260 }} placeholder="Search content…" value={search} onChange={(e) => setSearch(e.target.value)} /></div><ContentList items={filteredContent} onEdit={editContent} onGovernance={runGovernance} onApproval={requestApproval} onOpen={setSelectedContent} onVisual={createContentVisual} onSchedule={publishNow} />
            {governanceResult && <div className="so-panel" style={{ marginTop: 16 }}><div className="so-row so-between"><h3 className="so-section-title">Governance report</h3><button className="so-icon-button" onClick={() => setGovernanceResult(null)}><X size={14} /></button></div>{governanceResult.loading ? <p className="so-muted">Running brand and content checks…</p> : <pre className="so-output-text">{governanceResult.text}</pre>}</div>}
          </section>}

          {page === "Publishing Calendar" && <section><PageHeader title="Publishing Calendar" description="Schedule approved content to an authorized social account." /><div className="so-panel" style={{ marginBottom: 18 }}><h2 className="so-section-title">Schedule a post</h2>{activeAccounts.length === 0 && <div className="so-alert error">No active authorized publishing accounts were found. Connect and authorize an account before scheduling.</div>}<form onSubmit={schedulePost}><div className="so-grid so-grid-3"><div className="so-field"><label>Content draft</label><select value={scheduleForm.contentItemId} onChange={(e) => setScheduleForm((old) => ({ ...old, contentItemId: e.target.value }))}><option value="">Choose a draft</option>{data.content.map((item) => <option key={item.id} value={item.id}>{item.title || item.body?.slice(0, 50) || item.id}</option>)}</select></div><div className="so-field"><label>Authorized account</label><select value={scheduleForm.socialAccountId} onChange={(e) => setScheduleForm((old) => ({ ...old, socialAccountId: e.target.value }))}><option value="">Choose an account</option>{activeAccounts.map((account) => <option key={account.id} value={account.id}>{prettyPlatform(account.platform)} · {account.username || account.handle || account.name || account.id}</option>)}</select></div><div className="so-field"><label>Publish date & time</label><input type="datetime-local" value={scheduleForm.scheduledAt} onChange={(e) => setScheduleForm((old) => ({ ...old, scheduledAt: e.target.value }))} /></div></div><button className="so-button so-primary" disabled={!activeAccounts.length}><CalendarDays size={16} /> Schedule post</button></form></div><h2 className="so-section-title">Scheduled items</h2><ScheduleList items={data.calendar} /></section>}

          {page === "Social Accounts" && <section><PageHeader title="Social Accounts" description="Review the social profiles available to this workspace. An entered handle alone does not grant publishing access." /><div className="so-panel"><div className="so-row so-between"><h2 className="so-section-title">Connected accounts</h2><span className="so-pill">{activeAccounts.length} authorized / active</span></div>{data.accounts.length ? <div className="so-list">{data.accounts.map((account) => <div className="so-list-item" key={account.id}><div><h3>{prettyPlatform(account.platform)} · {account.username || account.handle || account.name || "Social profile"}</h3><p>{account.profileUrl || account.profileUrl || account.accountUrl || "Profile URL not provided"}</p><p className="so-small" style={{ marginTop: 5 }}>Status: {safeText(account.status, account.isActive === false ? "Inactive" : "Connected")} · {account.isDevelopment ? "Development account" : "Platform account"}</p></div><span className={`so-pill ${account.isActive !== false && !account.isDevelopment ? "good" : "warn"}`}>{account.isActive !== false && !account.isDevelopment ? "Active" : "Needs attention"}</span></div>)}</div> : <div className="so-empty">No social accounts are connected yet. Complete the official platform authorization flow to enable publishing.</div>}<div className="so-divider" /><p className="so-muted so-small">Platform publishing permissions are managed by each platform's official OAuth flow. Do not treat manually entering a username as authorization.</p></div></section>}

          {page === "Unified Inbox" && <section><PageHeader title="Unified Inbox" description="Review conversations and run intent triage. Replies should be reviewed before sending unless you have explicitly enabled a safe automation policy." actions={<button className="so-button so-secondary" onClick={load}><RefreshCw size={15} /> Refresh inbox</button>} /><div className="so-tabs" style={{ marginBottom: 14 }}>{["ALL", "BUYING", "QUESTION", "SPAM", "URGENT"].map((filter) => <button key={filter} className={inboxFilter === filter ? "active" : ""} onClick={() => setInboxFilter(filter)}>{filter}</button>)}</div><div className="so-list">{filteredInbox.length ? filteredInbox.map((item) => <article className="so-panel" key={item.id}><div className="so-row so-between"><div><span className="so-pill">{prettyPlatform(item.platform)}</span> <span className="so-pill">{safeText(item.intent || item.status, "UNCLASSIFIED")}</span></div><span className="so-muted so-small">{formatDate(item.createdAt || item.receivedAt)}</span></div><h3 style={{ margin: "12px 0 6px", fontSize: 14 }}>{item.authorName || item.author || item.username || "Social user"}</h3><p className="so-output-text">{item.message || item.text || item.body || "No message text available."}</p><div className="so-form-actions"><button className="so-button so-primary" disabled={triageBusyId === String(item.id)} onClick={() => triageInboxItem(item)}>{triageBusyId === String(item.id) ? <LoaderCircle className="so-spin" size={15} /> : <ScanSearch size={15} />} Triage conversation</button></div>{triageResults[item.id] && <div className="so-alert success" style={{ marginTop: 12, marginBottom: 0 }}><strong>Agent result</strong><p className="so-output-text">{typeof triageResults[item.id] === "string" ? triageResults[item.id] : JSON.stringify(triageResults[item.id], null, 2)}</p></div>}</article>) : <div className="so-empty">No inbox conversations match this filter.</div>}</div></section>}

          {page === "AI Agents" && <section><PageHeader title="AI Agent Workspace" description="Run focused tasks using the shared Brand Brain. Agent output is advisory until reviewed and applied." /><div className="so-grid so-grid-2"><div className="so-panel"><h2 className="so-section-title">Run an agent task</h2><form onSubmit={runAgent}><div className="so-field"><label>Agent role</label><select value={agentRole} onChange={(e) => setAgentRole(e.target.value)}>{["Content Strategist", "Copywriter", "Community Manager", "Social Analyst", "Brand Governance", "Campaign Planner"].map((value) => <option key={value}>{value}</option>)}</select></div><div className="so-field"><label>AI provider</label><select value={agentProvider} onChange={(e) => setAgentProvider(e.target.value)}>{["gemini", "openai", "groq", "deepseek", "anthropic"].map((value) => <option key={value}>{value}</option>)}</select></div><div className="so-field"><label>Task instructions</label><textarea rows={6} value={agentTask} onChange={(e) => setAgentTask(e.target.value)} placeholder="Example: Propose a 7-day LinkedIn campaign for our new product launch…" /></div><button className="so-button so-primary" disabled={agentBusy}>{agentBusy ? <LoaderCircle className="so-spin" size={16} /> : <Sparkles size={16} />}Run agent</button></form></div><div className="so-panel"><h2 className="so-section-title">Agent capacity</h2><div className="so-stat-value">{Number(agentUsage.totalUnits || agentUsage.used || 0).toLocaleString()} <span className="so-muted" style={{ fontSize: 14, fontWeight: 500 }}>/ {Number(agentUsage.limitUnits || agentUsage.limit || 0).toLocaleString()}</span></div><p className="so-muted so-small">Usage values are provided by the workspace API and may include different types of agent actions.</p><div className="so-progress"><span style={{ width: `${Math.min(100, Math.max(0, (Number(agentUsage.totalUnits || agentUsage.used || 0) / Math.max(1, Number(agentUsage.limitUnits || agentUsage.limit || 1))) * 100))}%` }} /></div><div className="so-divider" /><h3 className="so-section-title">Recent agent runs</h3>{data.runs.slice(0, 7).map((run) => <div className="so-list-item" key={run.id}><div><h3>{run.agent || run.type || "Agent run"}</h3><p>{run.status || "Completed"} · {formatDate(run.createdAt || run.startedAt)}</p></div><span className="so-pill">{run.provider || "AI"}</span></div>)}{!data.runs.length && <div className="so-empty">Agent runs will appear here after execution.</div>}</div></div>{agentResult && <div className="so-panel" style={{ marginTop: 16 }}><div className="so-row so-between"><h2 className="so-section-title">Agent output</h2><button className="so-icon-button" onClick={() => setAgentResult("")}><X size={15} /></button></div><pre className="so-output-text">{agentResult}</pre></div>}<div className="so-grid so-grid-2" style={{ marginTop: 16 }}><div className="so-panel"><h2 className="so-section-title">Calendar optimization</h2><p className="so-muted so-small">Ask the agent to analyze recent calendar data and return suggested timing or content improvements.</p><button className="so-button so-secondary" disabled={strategicBusy} onClick={() => runStrategicAgent("calendar")}>{strategicBusy ? "Analyzing…" : "Analyze publishing calendar"}</button></div><div className="so-panel"><h2 className="so-section-title">Trend & crisis radar</h2><div className="so-field"><label>Signals, mentions or context to analyze</label><textarea rows={3} value={trendSignals} onChange={(e) => setTrendSignals(e.target.value)} placeholder="Paste emerging themes, audience feedback or reputation signals…" /></div><button className="so-button so-secondary" disabled={strategicBusy} onClick={() => runStrategicAgent("trend")}>{strategicBusy ? "Analyzing…" : "Analyze signals"}</button></div></div>{strategicResult && <div className="so-panel" style={{ marginTop: 16 }}><h2 className="so-section-title">Strategic agent result</h2><pre className="so-output-text">{strategicResult}</pre></div>}</section>}

          {page === "Analytics" && <section><PageHeader title="Analytics" description="Review the performance metrics returned by your connected platforms and workspace analytics." actions={<button className="so-button so-secondary" onClick={load}><RefreshCw size={15} /> Refresh metrics</button>} /><div className="so-grid so-grid-4" style={{ marginBottom: 18 }}><StatCard label="Published / scheduled" value={data.calendar.length} icon={CalendarDays} /><StatCard label="Connected accounts" value={activeAccounts.length} icon={Radio} /><StatCard label="Content drafts" value={data.content.length} icon={FileText} /><StatCard label="Agent runs" value={data.runs.length} icon={Sparkles} /></div><div className="so-panel"><h2 className="so-section-title">Platform metrics</h2>{data.analytics.length ? <div className="so-list">{data.analytics.map((metric, index) => <div className="so-list-item" key={metric.id || `${metric.platform}-${metric.metric}-${index}`}><div><h3>{metric.metric || metric.name || "Metric"} · {prettyPlatform(metric.platform)}</h3><p>{formatDate(metric.recordedAt || metric.createdAt)}</p></div><strong>{safeText(metric.value, "—")}</strong></div>)}</div> : <div className="so-empty">No analytics data has been returned yet. Connect supported accounts and sync performance data to populate this view.</div>}</div></section>}

          {page === "Competitor Research" && <section><PageHeader title="Competitor Research" description="Organize competitor profiles and observations for strategic review." /><div className="so-panel"><h2 className="so-section-title">Tracked competitors</h2>{data.competitors.length ? <div className="so-list">{data.competitors.map((competitor) => <div className="so-list-item" key={competitor.id}><div><h3>{competitor.name || competitor.handle || "Competitor"} · {prettyPlatform(competitor.platform)}</h3><p>{competitor.profileUrl || competitor.notes || "No notes recorded."}</p><p className="so-small">{competitor.followers ? `${Number(competitor.followers).toLocaleString()} followers` : "Audience size not recorded"}</p></div><span className="so-pill">Tracked</span></div>)}</div> : <div className="so-empty">No competitor profiles have been added to this workspace.</div>}</div></section>}

          {page === "Social Listening" && <section><PageHeader title="Social Listening" description="Review listening signals surfaced by connected sources and organize topics for follow-up." /><div className="so-panel"><div className="so-row so-between"><h2 className="so-section-title">Listening signals</h2><span className="so-pill">Signal review</span></div><p className="so-muted so-small">This screen is ready to display listening events when the API provides them. Use Trend & Crisis Radar in AI Agents to analyze manually collected signals in the meantime.</p><button className="so-button so-secondary" onClick={() => setPage("AI Agents")}><Sparkles size={15} /> Open Trend & Crisis Radar</button></div></section>}

          {page === "Campaigns" && <section><PageHeader title="Campaigns" description="Maintain a simple campaign register for your team's current priorities." /><div className="so-panel" style={{ marginBottom: 16 }}><h2 className="so-section-title">Create campaign</h2><form onSubmit={(event) => { event.preventDefault(); if (!campaignForm.name.trim()) return; setCampaigns((old) => [{ id: crypto.randomUUID?.() || String(Date.now()), ...campaignForm, status: "ACTIVE", createdAt: new Date().toISOString() }, ...old]); setCampaignForm({ name: "", objective: "", channel: "LINKEDIN" }); flash("Campaign saved in this browser."); }}><div className="so-grid so-grid-3"><div className="so-field"><label>Campaign name</label><input value={campaignForm.name} onChange={(e) => setCampaignForm((old) => ({ ...old, name: e.target.value }))} required /></div><div className="so-field"><label>Objective</label><input value={campaignForm.objective} onChange={(e) => setCampaignForm((old) => ({ ...old, objective: e.target.value }))} placeholder="Leads, awareness, launch…" /></div><div className="so-field"><label>Primary channel</label><select value={campaignForm.channel} onChange={(e) => setCampaignForm((old) => ({ ...old, channel: e.target.value }))}>{PLATFORMS.map((platform) => <option key={platform}>{platform}</option>)}</select></div></div><button className="so-button so-primary"><Plus size={15} /> Add campaign</button></form></div><div className="so-list">{campaigns.length ? campaigns.map((campaign) => <div className="so-list-item" key={campaign.id}><div><h3>{campaign.name}</h3><p>{campaign.objective || "No objective recorded."} · {prettyPlatform(campaign.channel)}</p></div><button className="so-button so-danger" onClick={() => setCampaigns((old) => old.filter((item) => item.id !== campaign.id))}>Remove</button></div>) : <div className="so-empty">No campaigns added yet.</div>}</div><p className="so-muted so-small" style={{ marginTop: 12 }}>Campaign entries are stored in this browser only. They are not yet synchronized to the workspace API.</p></section>}

          {page === "Automations" && <section><PageHeader title="Automations" description="Review event-driven automation rules returned by the workspace API." /><div className="so-panel"><h2 className="so-section-title">Automation rules</h2>{data.automations.length ? <div className="so-list">{data.automations.map((rule) => <div className="so-list-item" key={rule.id}><div><h3>{rule.name || rule.trigger || "Automation rule"}</h3><p>{rule.description || `${rule.trigger || "Trigger"} → ${rule.action || "Action"}`}</p></div><span className={`so-pill ${rule.isActive === false ? "warn" : "good"}`}>{rule.isActive === false ? "Paused" : "Active"}</span></div>)}</div> : <div className="so-empty">No automation rules have been configured for this workspace yet.</div>}<p className="so-muted so-small" style={{ marginTop: 12 }}>Automation creation and editing require the corresponding server-side rule API. This screen does not fabricate local rules or pretend they execute.</p></div></section>}

          {page === "Approvals" && <section><PageHeader title="Approvals" description="Content awaiting an approval decision or review." /><div className="so-list">{pendingApprovals.length ? pendingApprovals.map((item) => <div className="so-list-item" key={item.id}><div><h3>{item.title || item.content?.title || "Content approval"}</h3><p>{item.body || item.content?.body || item.comment || "Review requested."}</p><p className="so-small" style={{ marginTop: 7 }}>{prettyPlatform(item.platform || item.content?.platform)} · {formatDate(item.createdAt || item.requestedAt)}</p></div><div className="so-row"><span className="so-pill warn">{item.status || "Pending"}</span><button className="so-button so-secondary" onClick={() => { const content = item.content || data.content.find((entry) => String(entry.id) === String(item.contentId)); if (content) editContent(content); else setError("The content item associated with this approval was not found in the content library."); }}>Review</button></div></div>) : <div className="so-empty">There are no pending approval requests.</div>}</div></section>}

          {page === "Team" && <section><PageHeader title="Team" description="Keep a local reference list of collaborators. Invite permissions must be managed by your workspace membership API." /><div className="so-panel" style={{ marginBottom: 16 }}><h2 className="so-section-title">Add team reference</h2><form onSubmit={(event) => { event.preventDefault(); if (!teamForm.name.trim() || !teamForm.email.trim()) return; setTeam((old) => [{ id: crypto.randomUUID?.() || String(Date.now()), ...teamForm }, ...old]); setTeamForm({ name: "", email: "", role: "Editor" }); }}><div className="so-grid so-grid-3"><div className="so-field"><label>Name</label><input value={teamForm.name} onChange={(e) => setTeamForm((old) => ({ ...old, name: e.target.value }))} required /></div><div className="so-field"><label>Email</label><input type="email" value={teamForm.email} onChange={(e) => setTeamForm((old) => ({ ...old, email: e.target.value }))} required /></div><div className="so-field"><label>Role</label><select value={teamForm.role} onChange={(e) => setTeamForm((old) => ({ ...old, role: e.target.value }))}><option>Admin</option><option>Editor</option><option>Viewer</option><option>Approver</option></select></div></div><button className="so-button so-primary"><Plus size={15} /> Add reference</button></form></div><div className="so-list">{team.length ? team.map((member) => <div className="so-list-item" key={member.id}><div><h3>{member.name}</h3><p>{member.email} · {member.role}</p></div><button className="so-button so-danger" onClick={() => setTeam((old) => old.filter((item) => item.id !== member.id))}>Remove</button></div>) : <div className="so-empty">No team references added.</div>}</div><p className="so-muted so-small" style={{ marginTop: 12 }}>These entries are browser-local notes, not actual invitations or membership permissions.</p></section>}

          {page === "Brand Profile" && <section><PageHeader title="Brand Brain" description="Save the context agents should use when creating, adapting and reviewing content." /><div className="so-panel"><form onSubmit={saveBrand}><div className="so-field"><label>Brand voice</label><textarea rows={4} value={brand.voice || ""} onChange={(e) => setBrand((old) => ({ ...old, voice: e.target.value }))} placeholder="Describe tone, vocabulary, personality and writing style…" /></div><div className="so-field"><label>Target audience</label><textarea rows={3} value={brand.audience || ""} onChange={(e) => setBrand((old) => ({ ...old, audience: e.target.value }))} placeholder="Who are you trying to reach? What do they care about?" /></div><div className="so-field"><label>Brand and governance guidelines</label><textarea rows={5} value={brand.guidelines || ""} onChange={(e) => setBrand((old) => ({ ...old, guidelines: e.target.value }))} placeholder="Product facts, claims to avoid, forbidden phrases, CTA rules and approval requirements…" /></div><div className="so-grid so-grid-2"><div className="so-field"><label>Primary brand color</label><input type="color" value={brand.primaryColor || "#7568ed"} onChange={(e) => setBrand((old) => ({ ...old, primaryColor: e.target.value }))} /></div><div className="so-field"><label>Secondary brand color</label><input type="color" value={brand.secondaryColor || "#35b8c8"} onChange={(e) => setBrand((old) => ({ ...old, secondaryColor: e.target.value }))} /></div></div><button className="so-button so-primary" disabled={brandBusy}>{brandBusy ? "Saving…" : <><Check size={15} /> Save Brand Brain</>}</button></form></div></section>}

          {page === "Settings" && <section><PageHeader title="Workspace Settings" description="Review the active workspace context and API connection." /><div className="so-panel"><div className="so-grid so-grid-2"><div><div className="so-stat-label">Workspace</div><h3>{workspaceName}</h3></div><div><div className="so-stat-label">Organization</div><h3>{organizationName}</h3></div><div><div className="so-stat-label">Workspace ID</div><p className="so-output-text">{workspaceId}</p></div><div><div className="so-stat-label">API base URL</div><p className="so-output-text">{API_BASE}</p></div></div><div className="so-divider" /><div className="so-row so-wrap"><button className="so-button so-secondary" onClick={load}><RefreshCw size={15} /> Reload workspace data</button><button className="so-button so-danger" onClick={logoutLocal}><LogOut size={15} /> Disconnect this browser</button></div><p className="so-muted so-small" style={{ marginTop: 14 }}>Disconnecting removes the saved workspace ID from this browser only. It does not delete the workspace or cancel a subscription.</p></div></section>}
        </main>
      </section>
      {selectedContent && <ContentDetailModal item={selectedContent} onClose={() => setSelectedContent(null)} onEdit={editContent} onGovernance={runGovernance} onApproval={requestApproval} onVisual={createContentVisual} onSchedule={publishNow} />}
    </div>
  );
}

function readLocalArray(key) {
  try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}

function PageHeader({ title, description, actions }) {
  return <div className="so-app-header"><div><h1>{title}</h1><p>{description}</p></div>{actions && <div className="so-row so-wrap">{actions}</div>}</div>;
}

function StatCard({ label, value, icon: Icon, foot }) {
  return <article className="so-panel"><div className="so-row so-between"><span className="so-stat-label">{label}</span><span className="so-module-icon"><Icon size={17} /></span></div><div className="so-stat-value">{value}</div>{foot && <div className="so-stat-foot">{foot}</div>}</article>;
}

function OverviewPage({ data, agentUsage, setPage, onRefresh }) {
  const publishedCount = data.calendar.filter((item) => String(item.status || "").toUpperCase() === "PUBLISHED").length;
  return <section><PageHeader title="Workspace overview" description="A live snapshot of your content operation, connected accounts and agent activity." actions={<button className="so-button so-secondary" onClick={onRefresh}><RefreshCw size={15} /> Refresh data</button>} /><div className="so-grid so-grid-4" style={{ marginBottom: 18 }}><StatCard label="Content drafts" value={data.content.length} icon={FileText} /><StatCard label="Scheduled items" value={data.calendar.length - publishedCount} icon={CalendarDays} /><StatCard label="Active accounts" value={data.accounts.filter((account) => account.isActive !== false && !account.isDevelopment).length} icon={Radio} /><StatCard label="Agent runs" value={data.runs.length} icon={Sparkles} /></div><div className="so-grid so-grid-2"><div className="so-panel"><div className="so-row so-between"><h2 className="so-section-title">Recent content</h2><button className="so-text-button" onClick={() => setPage("Content Studio")}>Open studio<ChevronRight size={14} /></button></div>{data.content.slice(0, 5).length ? <div className="so-list">{data.content.slice(0, 5).map((item) => <div className="so-list-item" key={item.id}><div><h3>{item.title || "Untitled post"}</h3><p>{safeText(item.body, "No content preview available.").slice(0, 140)}</p></div><span className="so-pill">{prettyPlatform(item.platform)}</span></div>)}</div> : <div className="so-empty">No content yet. Start with one source idea in Content Studio.</div>}</div><div className="so-panel"><div className="so-row so-between"><h2 className="so-section-title">Operational health</h2><Gauge size={18} color="#9b91ff" /></div><div className="so-row so-between"><span className="so-stat-label">Agent actions used</span><strong>{Number(agentUsage.totalUnits || agentUsage.used || 0).toLocaleString()} / {Number(agentUsage.limitUnits || agentUsage.limit || 0).toLocaleString()}</strong></div><div className="so-progress" style={{ margin: "10px 0 18px" }}><span style={{ width: `${Math.min(100, (Number(agentUsage.totalUnits || agentUsage.used || 0) / Math.max(1, Number(agentUsage.limitUnits || agentUsage.limit || 1))) * 100)}%` }} /></div><div className="so-list-item"><div><h3>Approval queue</h3><p>Content items waiting for review</p></div><strong>{data.approvals.length}</strong></div><div className="so-list-item" style={{ marginTop: 9 }}><div><h3>Inbox conversations</h3><p>Conversations available for triage</p></div><strong>{data.inbox.length}</strong></div><div className="so-form-actions"><button className="so-button so-secondary" onClick={() => setPage("Approvals")}>Review approvals</button><button className="so-button so-secondary" onClick={() => setPage("Unified Inbox")}>Open inbox</button></div></div></div><div className="so-panel" style={{ marginTop: 16 }}><div className="so-row so-between"><div><h2 className="so-section-title">Execution timeline</h2><p className="so-muted so-small">Latest agent runs recorded for this workspace.</p></div><button className="so-text-button" onClick={() => setPage("AI Agents")}>Open agents<ChevronRight size={14} /></button></div>{data.runs.slice(0, 6).length ? <div className="so-list">{data.runs.slice(0, 6).map((run) => <div className="so-list-item" key={run.id}><div><h3>{run.agent || run.type || "Agent execution"}</h3><p>{run.status || "Run recorded"} · {formatDate(run.createdAt || run.startedAt)}</p></div><span className="so-pill">{run.provider || "AI"}</span></div>)}</div> : <div className="so-empty">No agent executions recorded yet.</div>}</div></section>;
}

function ContentList({ items, onEdit, onGovernance, onApproval, onOpen, onVisual, onSchedule }) {
  if (!items.length) return <div className="so-empty">No content matches your search. Create a draft or run the repurposing agent.</div>;
  return <div className="so-list">{items.map((item) => <article className="so-panel" key={item.id}><div className="so-row so-between"><div className="so-row so-wrap"><span className="so-pill">{prettyPlatform(item.platform)}</span><span className="so-pill">{item.status || "DRAFT"}</span><span className="so-muted so-small">{formatDate(item.updatedAt || item.createdAt)}</span></div><button className="so-icon-button" aria-label="View content details" onClick={() => onOpen(item)}><ExternalLink size={15} /></button></div><h3 style={{ fontSize: 15, margin: "13px 0 7px" }}>{item.title || "Untitled post"}</h3><p className="so-output-text">{safeText(item.body, "No body provided.").slice(0, 480)}{safeText(item.body).length > 480 ? "…" : ""}</p>{item.visualSvg && <div style={{ marginTop: 12 }}><img alt="Generated branded post visual" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.visualSvg)}`} style={{ width: "min(100%, 240px)", borderRadius: 10, border: "1px solid #30435e" }} /></div>}<div className="so-form-actions"><button className="so-button so-secondary" onClick={() => onEdit(item)}>Edit</button><button className="so-button so-secondary" onClick={() => onGovernance(item)}><ShieldCheck size={14} /> Brand check</button><button className="so-button so-secondary" onClick={() => onVisual(item)}><Palette size={14} /> Generate visual</button><button className="so-button so-secondary" onClick={() => onApproval(item.id)}><CheckCircle2 size={14} /> Request approval</button><button className="so-button so-primary" onClick={() => onSchedule(item)}><CalendarDays size={14} /> Queue post</button></div></article>)}</div>;
}

function ScheduleList({ items }) {
  if (!items.length) return <div className="so-empty">No scheduled posts were returned by the calendar API.</div>;
  return <div className="so-list">{items.map((item) => <div className="so-list-item" key={item.id}><div><h3>{item.content?.title || item.title || "Scheduled post"}</h3><p>{prettyPlatform(item.platform || item.socialAccount?.platform)} · {formatDate(item.scheduledAt || item.publishAt || item.createdAt)}</p><p className="so-small">{item.account?.username || item.socialAccount?.username || item.socialAccount?.handle || "Social account"}</p></div><span className={`so-pill ${String(item.status).toUpperCase() === "PUBLISHED" ? "good" : "warn"}`}>{item.status || "Scheduled"}</span></div>)}</div>;
}

function ContentDetailModal({ item, onClose, onEdit, onGovernance, onApproval, onVisual, onSchedule }) {
  return <div className="so-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="so-modal so-panel" role="dialog" aria-modal="true" aria-label="Content details"><div className="so-row so-between"><div className="so-eyebrow">CONTENT DETAILS</div><button className="so-icon-button" onClick={onClose} aria-label="Close details"><X size={16} /></button></div><h2>{item.title || "Untitled post"}</h2><div className="so-row so-wrap"><span className="so-pill">{prettyPlatform(item.platform)}</span><span className="so-pill">{item.status || "DRAFT"}</span></div><p className="so-output-text" style={{ marginTop: 18 }}>{item.body || "No content body."}</p>{item.visualSvg && <img alt="Generated content visual" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.visualSvg)}`} style={{ maxWidth: "100%", maxHeight: 400, borderRadius: 12, marginTop: 14 }} />}<div className="so-form-actions"><button className="so-button so-secondary" onClick={() => onEdit(item)}>Edit</button><button className="so-button so-secondary" onClick={() => onGovernance(item)}>Governance check</button><button className="so-button so-secondary" onClick={() => onVisual(item)}>Generate visual</button><button className="so-button so-secondary" onClick={() => onApproval(item.id)}>Request approval</button><button className="so-button so-primary" onClick={() => onSchedule(item)}>Queue post</button></div></div><style>{`.so-modal-backdrop{position:fixed;inset:0;z-index:80;background:#020611c9;display:grid;place-items:center;padding:18px}.so-modal{width:min(720px,100%);max-height:90vh;overflow:auto}.so-modal h2{font-size:22px;margin:14px 0}.so-text-button{display:inline-flex;align-items:center;gap:5px;background:none;border:0;color:#a9a0ff;font:inherit;font-size:12px;font-weight:700;cursor:pointer}.so-live-dot{width:7px;height:7px;border-radius:50%;background:#49d7a0;display:inline-block;box-shadow:0 0 12px #49d7a0}`}</style></div>;
}

function createPosterSvg(item, brand = {}) {
  const palettes = {
    INSTAGRAM: ["#241345", "#875cf4", "#f06ba9"], FACEBOOK: ["#102951", "#2765cf", "#36b6e8"],
    LINKEDIN: ["#082d3c", "#087e8b", "#45c6a8"], X: ["#111827", "#374151", "#9ca3af"],
    TIKTOK: ["#10101b", "#0f766e", "#e879f9"], YOUTUBE: ["#3a1018", "#dc2626", "#fb923c"],
    PINTEREST: ["#4a101d", "#bd1e3b", "#fb7185"], THREADS: ["#171717", "#525252", "#d4d4d4"]
  };
  const platform = String(item.platform || "LINKEDIN").toUpperCase();
  const [bg, defaultAccent, defaultAccent2] = palettes[platform] || palettes.LINKEDIN;
  const accent = brand.primaryColor || defaultAccent;
  const accent2 = brand.secondaryColor || defaultAccent2;
  const title = escapeXml(String(item.title || "A fresh idea for your audience").slice(0, 90));
  const body = escapeXml(String(item.body || "").replace(/https?:\/\/\S+/g, "").slice(0, 260));
  const name = escapeXml(String(brand.name || "YOUR BRAND").toUpperCase().slice(0, 26));
  const width = platform === "INSTAGRAM" || platform === "TIKTOK" || platform === "PINTEREST" ? 1080 : 1200;
  const height = width;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#090d1c"/></linearGradient><linearGradient id="accent" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${accent2}"/></linearGradient><radialGradient id="glow"><stop offset="0" stop-color="${accent2}" stop-opacity=".8"/><stop offset="1" stop-color="${accent2}" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#bg)"/><circle cx="930" cy="180" r="400" fill="url(#glow)" opacity=".45"/><circle cx="120" cy="900" r="300" fill="${accent}" opacity=".13"/><rect x="100" y="120" width="110" height="12" rx="6" fill="url(#accent)"/><text x="100" y="95" font-family="Arial,sans-serif" font-size="28" font-weight="700" letter-spacing="6" fill="#dce5ff">${name}</text><text x="100" y="330" font-family="Arial,sans-serif" font-size="68" font-weight="800" fill="#fff">${title}</text><foreignObject x="100" y="390" width="880" height="390"><div xmlns="http://www.w3.org/1999/xhtml" style="font-family:Arial,sans-serif;color:#e8eaf6;font-size:30px;line-height:1.55;white-space:pre-wrap">${body}</div></foreignObject><path d="M100 930 H980" stroke="#fff" stroke-opacity=".25"/><text x="100" y="980" font-family="Arial,sans-serif" font-size="22" font-weight="700" letter-spacing="4" fill="#fff">MADE FOR ${escapeXml(prettyPlatform(platform).toUpperCase())}</text></svg>`;
}

function escapeXml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export default function App() {
  const [pathname, navigate] = usePathname();
  const hasWorkspace = Boolean(localStorage.getItem("socialops.workspace"));
  const isWorkspace = pathname === "/app" || pathname.startsWith("/app/");
  const goToPricing = () => navigate("/pricing");
  return (
    <AppErrorBoundary>
      <style>{PUBLIC_STYLES}</style>
      {isWorkspace
        ? <AuthGate api={apiRequest} styles={WORKSPACE_STYLES}><WorkspaceApp navigate={navigate} onBackToSite={() => navigate("/")} onOpenPricing={goToPricing} /></AuthGate>
        : <PublicSite pathname={pathname} navigate={navigate} hasWorkspace={hasWorkspace} />}
    </AppErrorBoundary>
  );
}

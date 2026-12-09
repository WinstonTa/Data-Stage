import { computeChurnScore } from "@/core/erosion/elevation";
import { clusterOf, hashString, layoutRepoTree } from "@/core/erosion/layout";
import {
  DAY_MS,
  type CommitImpulse,
  type FileLifecycle,
  type RepoFileNode,
  type RepoSnapshot,
} from "@/core/erosion/types";
import { mulberry32 } from "@/core/random";

/**
 * Three fictional repositories for the code terrain. Deterministic (seeded
 * PRNG), 12-month window plus 90 days of earlier history so the map already
 * has relief at the first frame. Each file follows one lifecycle:
 *
 * - evergreen: steady commits throughout → tall, smooth plateaus
 * - standard:  occasional commits → mid-height sandstone
 * - volcanic:  quiet, then a short bug-fix burst → jagged crags
 * - eroding:   busy early, then abandoned → sinks under the water table
 * - emerging:  created mid-window, ramps up → new peaks erupt
 * - dormant:   barely touched → low sediment
 */

const WINDOW_START = Date.UTC(2025, 11, 1);
const WINDOW_DAYS = 365;
const WARMUP_DAYS = 90;

type Mix = Partial<Record<FileLifecycle, number>>;

interface DirPlan {
  path: string;
  /** Space-separated base names; one file each. */
  names: string;
  /** Appended to each name, e.g. ".ts". */
  ext: string;
  mix: Mix;
}

interface SnapshotPlan {
  id: string;
  name: string;
  description: string;
  seed: number;
  dirs: DirPlan[];
}

const PLANS: SnapshotPlan[] = [
  {
    id: "default-monorepo",
    name: "Default Monorepo Snapshot",
    description:
      "A TypeScript monorepo: a maintained core, busy API and UI, a fading legacy/v1.",
    seed: 1,
    dirs: [
      {
        path: "src/core",
        names:
          "engine scheduler graph cache store events registry config errors hash diff reconciler queue pool context plugin serializer validator tokenizer parser resolver lifecycle allocator buffer stream clock index types",
        ext: ".ts",
        mix: { evergreen: 0.5, standard: 0.3, volcanic: 0.1, emerging: 0.1 },
      },
      {
        path: "src/api/routes",
        names:
          "users sessions orders products search health upload webhooks billing reports admin metrics feed comments tags invites",
        ext: ".ts",
        mix: { standard: 0.5, evergreen: 0.2, volcanic: 0.2, emerging: 0.1 },
      },
      {
        path: "src/api/middleware",
        names:
          "cors rateLimit logger auth compress etag tracing errors bodyParser cache",
        ext: ".ts",
        mix: { standard: 0.5, evergreen: 0.3, volcanic: 0.2 },
      },
      {
        path: "src/ui/components",
        names:
          "Button Modal Table Toolbar Sidebar Header Footer Card Avatar Tooltip Dropdown Tabs Form Input Select Chart Grid Badge Toast Menu Breadcrumbs Pagination Drawer Spinner Slider Switch Calendar Popover",
        ext: ".tsx",
        mix: { standard: 0.45, evergreen: 0.2, emerging: 0.2, volcanic: 0.15 },
      },
      {
        path: "src/ui/hooks",
        names:
          "useAuth useFetch useDebounce useTheme useMedia useStore useForm useHotkeys usePagination useResize useToast useQuery",
        ext: ".ts",
        mix: { standard: 0.5, evergreen: 0.3, emerging: 0.2 },
      },
      {
        path: "src/utils",
        names:
          "dates strings numbers arrays objects colors urls files retry throttle invariant assert format clone",
        ext: ".ts",
        mix: { standard: 0.5, dormant: 0.3, evergreen: 0.2 },
      },
      {
        path: "src/workers",
        names:
          "indexer thumbnailer exporter syncer mailer crawler digest cleanup",
        ext: ".ts",
        mix: { emerging: 0.6, standard: 0.4 },
      },
      {
        path: "legacy/v1",
        names:
          "app router controller model view helpers ajax templates forms session cart checkout account profile search admin reports mailer cron upload images i18n polyfills jqueryBridge widgets analytics storage auth bootstrap legacyConfig",
        ext: ".js",
        mix: { eroding: 0.8, dormant: 0.2 },
      },
      {
        path: "scripts",
        names:
          "build release deploy seed migrate lint bench clean changelog codegen bump smoke",
        ext: ".sh",
        mix: { dormant: 0.5, standard: 0.3, eroding: 0.2 },
      },
      {
        path: "docs",
        names:
          "README CONTRIBUTING architecture api-reference getting-started deployment faq security roadmap glossary testing styleguide migration-v2 performance accessibility i18n troubleshooting changelog",
        ext: ".md",
        mix: { standard: 0.4, dormant: 0.4, eroding: 0.2 },
      },
      {
        path: "tests/e2e",
        names:
          "login signup checkout search profile settings upload billing admin onboarding invite reset-password dashboard reports notifications comments feed tags export import",
        ext: ".spec.ts",
        mix: { standard: 0.5, volcanic: 0.3, evergreen: 0.2 },
      },
    ],
  },
  {
    id: "high-churn-microservices",
    name: "High-Churn Microservices",
    description:
      "Go services under constant firefighting: bursts of fixes all over the map.",
    seed: 2,
    dirs: [
      {
        path: "services/auth",
        names:
          "main server handlers tokens sessions oauth saml mfa passwords roles policies audit ratelimit store cache config metrics health middleware errors jwks claims",
        ext: ".go",
        mix: { volcanic: 0.45, standard: 0.35, evergreen: 0.2 },
      },
      {
        path: "services/billing",
        names:
          "main server invoices payments refunds subscriptions plans coupons taxes ledger webhooks stripe reconcile dunning currency store events config metrics errors receipts proration usage exports",
        ext: ".go",
        mix: { volcanic: 0.5, evergreen: 0.2, standard: 0.3 },
      },
      {
        path: "services/gateway",
        names:
          "main router proxy balancer retry circuit timeout cors auth ratelimit tracing logging metrics config health tls headers compression",
        ext: ".go",
        mix: { evergreen: 0.4, volcanic: 0.4, standard: 0.2 },
      },
      {
        path: "services/search",
        names:
          "main server indexer query ranker tokenizer synonyms facets suggest spellcheck shards replicas store cache config metrics vectors rerank highlight filters",
        ext: ".go",
        mix: { emerging: 0.5, volcanic: 0.3, standard: 0.2 },
      },
      {
        path: "services/notifications",
        names:
          "main server email sms push webhooks templates queue scheduler digest preferences unsubscribe store config metrics bounce",
        ext: ".go",
        mix: { volcanic: 0.4, standard: 0.4, eroding: 0.2 },
      },
      {
        path: "services/legacy-payments",
        names:
          "PaymentServlet GatewayClient CardValidator FraudCheck Settlement BatchJob ReportExporter XmlMapper SoapClient Config AuditLog RetryPolicy CurrencyTable LegacyBridge AccountDao TxnDao",
        ext: ".java",
        mix: { eroding: 0.7, dormant: 0.3 },
      },
      {
        path: "shared/proto",
        names:
          "auth billing gateway search notifications common errors events pagination money timestamps users orders health",
        ext: ".proto",
        mix: { evergreen: 0.5, standard: 0.5 },
      },
      {
        path: "shared/lib",
        names:
          "logger tracing metrics config retry backoff errors httpclient grpcclient featureflags secrets clock ids validation pagination testutil",
        ext: ".go",
        mix: { standard: 0.5, volcanic: 0.3, dormant: 0.2 },
      },
      {
        path: "infra/k8s",
        names:
          "auth-deploy auth-svc billing-deploy billing-svc gateway-deploy gateway-svc gateway-ingress search-deploy search-svc search-hpa notify-deploy notify-svc redis postgres kafka configmap secrets network-policy pdb cronjobs monitoring alerts",
        ext: ".yaml",
        mix: { volcanic: 0.5, standard: 0.5 },
      },
      {
        path: "infra/terraform",
        names:
          "main variables outputs vpc subnets eks rds elasticache s3 iam route53 cloudfront kms sqs sns backups waf bastion",
        ext: ".tf",
        mix: { standard: 0.5, dormant: 0.3, eroding: 0.2 },
      },
      {
        path: "ci",
        names:
          "build test lint release deploy-staging deploy-prod nightly security-scan canary rollback",
        ext: ".yaml",
        mix: { volcanic: 0.6, standard: 0.4 },
      },
    ],
  },
  {
    id: "legacy-decay",
    name: "Legacy Codebase Decay",
    description:
      "A PHP monolith being replaced: the old continent sinks as app/next rises.",
    seed: 3,
    dirs: [
      {
        path: "app/next",
        names:
          "layout page dashboard orders customers products invoices settings login signup search reports analytics inbox calendar billing profile team roles audit exports imports onboarding help",
        ext: ".tsx",
        mix: { emerging: 0.7, standard: 0.3 },
      },
      {
        path: "app/shared",
        names:
          "api auth session format money dates validation permissions flags errors telemetry theme",
        ext: ".ts",
        mix: { emerging: 0.4, evergreen: 0.3, standard: 0.3 },
      },
      {
        path: "legacy/v1/controllers",
        names:
          "Home Login Logout Register Account Profile Orders Order Cart Checkout Payment Products Product Category Search Admin Reports Invoice Customer Support Ticket Newsletter Upload Export Import Cron",
        ext: "Controller.php",
        mix: { eroding: 0.8, dormant: 0.2 },
      },
      {
        path: "legacy/v1/models",
        names:
          "User Session Order OrderItem Cart Payment Product Category Customer Address Invoice Ticket Coupon Tax Shipment Warehouse Supplier Report AuditLog Setting Newsletter Upload",
        ext: ".php",
        mix: { eroding: 0.7, dormant: 0.2, volcanic: 0.1 },
      },
      {
        path: "legacy/v1/views",
        names:
          "header footer sidebar home login register account profile orders order cart checkout payment products product category search admin reports invoice customer support ticket newsletter upload export import errors",
        ext: ".tpl.php",
        mix: { eroding: 0.85, dormant: 0.15 },
      },
      {
        path: "legacy/v2/services",
        names:
          "orderService cartService paymentService productService searchService userService mailService pdfService exportService importService reportService taxService shippingService inventoryService couponService auditService cacheService queueService authService sessionService ticketService newsletterService uploadService cronService",
        ext: ".js",
        mix: { eroding: 0.5, standard: 0.3, volcanic: 0.2 },
      },
      {
        path: "vendor/jquery-plugins",
        names:
          "datepicker colorbox validate cookie lazyload tooltip tablesorter autocomplete masonry fancybox slick chosen select2 dropzone moment-shim placeholder scrollto sticky",
        ext: ".js",
        mix: { dormant: 0.9, eroding: 0.1 },
      },
      {
        path: "admin",
        names:
          "index users orders products reports settings logs cache backups imports exports newsletter coupons taxes roles permissions",
        ext: ".php",
        mix: { eroding: 0.6, dormant: 0.2, volcanic: 0.2 },
      },
      {
        path: "db/migrations",
        names:
          "0001_init 0002_users 0003_orders 0004_products 0005_payments 0006_indexes 0007_audit 0008_coupons 0009_taxes 0010_shipments 0011_tickets 0012_newsletter 0013_uuid 0014_soft_delete 0015_next_users 0016_next_orders 0017_next_billing 0018_next_roles 0019_partition 0020_cleanup",
        ext: ".sql",
        mix: { standard: 0.3, eroding: 0.4, emerging: 0.3 },
      },
      {
        path: "docs",
        names:
          "README INSTALL UPGRADE architecture api deployment cron faq security changelog migration-plan glossary",
        ext: ".md",
        mix: { dormant: 0.6, eroding: 0.4 },
      },
    ],
  },
];

export interface ErosionSnapshotInfo {
  id: string;
  name: string;
  description: string;
  /** Imported from a git log this session (not a bundled sample). */
  imported?: boolean;
}

export const EROSION_SNAPSHOTS: ErosionSnapshotInfo[] = PLANS.map(
  ({ id, name, description }) => ({ id, name, description }),
);
export const DEFAULT_EROSION_SNAPSHOT_ID = PLANS[0].id;

function pickLifecycle(mix: Mix, rand: () => number): FileLifecycle {
  const entries = Object.entries(mix) as [FileLifecycle, number][];
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let r = rand() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

const range = (rand: () => number, lo: number, hi: number) =>
  lo + rand() * (hi - lo);

/**
 * Commits per day and fix probability for one file, as functions of the day
 * index (negative = before the window).
 */
function lifecycleProfile(kind: FileLifecycle, rand: () => number) {
  const T = WINDOW_DAYS;
  switch (kind) {
    case "evergreen": {
      const r = range(rand, 0.12, 0.3);
      const phase = rand() * Math.PI * 2;
      return {
        born: -WARMUP_DAYS,
        rate: (d: number) => r * (1 + 0.3 * Math.sin(d / 29 + phase)),
        fix: () => 0.08,
        weight: [1, 2.5] as const,
      };
    }
    case "standard": {
      const r = range(rand, 0.03, 0.08);
      const born =
        rand() < 0.75 ? -WARMUP_DAYS : Math.round(range(rand, 0, T * 0.5));
      return {
        born,
        rate: () => r,
        fix: () => 0.15,
        weight: [0.5, 2] as const,
      };
    }
    case "volcanic": {
      const c = range(rand, 0.2, 0.85) * T;
      const hw = range(rand, 7, 18);
      const peak = range(rand, 0.8, 1.6);
      const inBurst = (d: number) => Math.exp(-(((d - c) / hw) ** 2));
      return {
        born: -WARMUP_DAYS,
        rate: (d: number) => 0.02 + peak * inBurst(d),
        fix: (d: number) => 0.15 + 0.6 * inBurst(d),
        weight: [1, 3] as const,
      };
    }
    case "eroding": {
      const r = range(rand, 0.1, 0.25);
      const stop = range(rand, 0.1, 0.4) * T;
      return {
        born: -WARMUP_DAYS,
        rate: (d: number) => (d < stop ? r : 0.002),
        fix: () => 0.2,
        weight: [1, 2.5] as const,
      };
    }
    case "emerging": {
      const born = Math.round(range(rand, 0.3, 0.7) * T);
      const r = range(rand, 0.2, 0.4);
      return {
        born,
        rate: (d: number) => 0.1 + (r - 0.1) * Math.min(1, (d - born) / 60),
        fix: () => 0.12,
        weight: [1, 2.5] as const,
      };
    }
    case "dormant":
      return {
        born: -WARMUP_DAYS,
        rate: () => 0.006,
        fix: () => 0.1,
        weight: [0.5, 1.5] as const,
      };
  }
}

function generateHistory(
  kind: FileLifecycle,
  rand: () => number,
): CommitImpulse[] {
  const p = lifecycleProfile(kind, rand);
  const at = (day: number) => WINDOW_START + day * DAY_MS;
  // Creation commit.
  const history: CommitImpulse[] = [{ timestamp: at(p.born), weight: 2 }];
  for (let d = p.born + 1; d < WINDOW_DAYS; d++) {
    const rate = Math.max(0, p.rate(d));
    let n = Math.floor(rate);
    if (rand() < rate - n) n++;
    const times: number[] = [];
    for (let k = 0; k < n; k++) times.push(at(d + rand()));
    times.sort((a, b) => a - b);
    for (const t of times) {
      const isFix = rand() < p.fix(d);
      const weight = range(rand, p.weight[0], p.weight[1]);
      history.push(
        isFix ? { timestamp: t, weight, isFix } : { timestamp: t, weight },
      );
    }
  }
  return history;
}

/** Builds one snapshot from its plan. Exported for tests; use getErosionSnapshot. */
export function buildErosionSnapshot(id: string): RepoSnapshot {
  const plan = PLANS.find((p) => p.id === id);
  if (!plan) throw new Error(`Unknown erosion snapshot "${id}"`);

  const drafts: Omit<RepoFileNode, "x" | "z">[] = [];
  for (const dir of plan.dirs) {
    for (const base of dir.names.split(/\s+/).filter(Boolean)) {
      const name = base + dir.ext;
      const path = `${dir.path}/${name}`;
      const rand = mulberry32(hashString(path) ^ plan.seed);
      const lifecycle = pickLifecycle(dir.mix, rand);
      const commitHistory = generateHistory(lifecycle, rand);
      drafts.push({
        id: path,
        name,
        directory: clusterOf(path),
        totalCommits: commitHistory.length,
        churnScore: computeChurnScore(commitHistory),
        lastUpdatedAt: commitHistory[commitHistory.length - 1].timestamp,
        commitHistory,
        lifecycle,
      });
    }
  }

  const layout = layoutRepoTree(
    drafts.map((d) => d.id),
    { seed: plan.seed },
  );
  const files: RepoFileNode[] = drafts.map((d) => {
    const pos = layout.positions.get(d.id)!;
    return { ...d, x: pos.x, z: pos.z };
  });

  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    startAt: WINDOW_START,
    endAt: WINDOW_START + WINDOW_DAYS * DAY_MS,
    files,
    directories: layout.directories,
  };
}

const cache = new Map<string, RepoSnapshot>();

/**
 * Make an imported snapshot available under its id for this session. Ids must
 * be unique per import: engines are cached by id.
 */
export function registerErosionSnapshot(snapshot: RepoSnapshot) {
  cache.set(snapshot.id, snapshot);
}

/** Memoized: the same object is returned for the same id. */
export function getErosionSnapshot(id: string): RepoSnapshot {
  let snap = cache.get(id);
  if (!snap) {
    snap = buildErosionSnapshot(id);
    cache.set(id, snap);
  }
  return snap;
}

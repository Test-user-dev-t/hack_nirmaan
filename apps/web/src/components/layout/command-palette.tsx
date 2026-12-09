"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarDays,
  ClipboardCheck,
  CornerDownLeft,
  FolderKanban,
  Handshake,
  Inbox,
  Layers,
  LayoutDashboard,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import {
  MANAGER_ROLES,
  hasRole,
  isStaffRole,
  type AuthenticatedUser,
  type PartnerListItem,
  type ProjectListItem,
} from "@nirman/shared";
import { apiGet } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, type NavIconKey } from "./nav-items";

const OPEN_EVENT = "nirman:open-command-palette";
const MAX_PER_GROUP = 6;

const PAGE_ICONS: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  inbox: Inbox,
  ops: Activity,
  projects: FolderKanban,
  reviews: ClipboardCheck,
  calendar: CalendarDays,
  partners: Handshake,
  programs: Layers,
  admin: ShieldCheck,
  field: Smartphone,
  portal: Building2,
};

const GO_KEYS: Record<string, string> = {
  d: "/dashboard",
  i: "/inbox",
  o: "/ops",
  p: "/projects",
  r: "/reviews",
  c: "/calendar",
  a: "/partners",
  t: "/programs",
  x: "/admin",
};

interface Command {
  id: string;
  group: "Pages" | "Actions" | "Projects" | "Partners";
  label: string;
  hint?: string;
  href: string;
  icon: LucideIcon;
  keywords: string;
}

/** Ask the palette to open, e.g. from the header search button. */
export function openCommandPalette(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function useData(open: boolean, isStaff: boolean, canSeePartners: boolean) {
  const [projects, setProjects] = useState<ProjectListItem[] | null>(null);
  const [partners, setPartners] = useState<PartnerListItem[]>([]);
  useEffect(() => {
    if (!open || !isStaff || projects) return;
    apiGet<{ projects: ProjectListItem[] }>("/api/projects?limit=100")
      .then((r) => setProjects(r.projects))
      .catch(() => setProjects([]));
    if (canSeePartners) {
      apiGet<{ partners: PartnerListItem[] }>("/api/partners?limit=100")
        .then((r) => setPartners(r.partners))
        .catch(() => setPartners([]));
    }
  }, [open, isStaff, projects, canSeePartners]);
  return { projects, partners };
}

function buildCommands(user: AuthenticatedUser, projects: ProjectListItem[], partners: PartnerListItem[]): Command[] {
  const pages: Command[] = NAV_ITEMS.filter((item) => item.roles.includes(user.role)).map((item) => ({
    id: `page-${item.href}`,
    group: "Pages",
    label: item.label,
    href: item.href,
    icon: PAGE_ICONS[item.icon],
    keywords: item.label,
  }));
  const actions: Command[] = hasRole(user, MANAGER_ROLES)
    ? [{ id: "new-project", group: "Actions", label: "Create a new project", href: "/projects/new", icon: Plus, keywords: "new add create project" }]
    : [];
  const projectItems: Command[] = projects.map((p) => ({
    id: `project-${p.id}`,
    group: "Projects",
    label: p.name,
    hint: p.code,
    href: `/projects/${p.id}`,
    icon: FolderKanban,
    keywords: `${p.name} ${p.code} ${p.partners.join(" ")}`,
  }));
  const partnerItems: Command[] = partners.map((p) => ({
    id: `partner-${p.id}`,
    group: "Partners",
    label: p.name,
    href: `/partners/${p.id}`,
    icon: Handshake,
    keywords: p.name,
  }));
  return [...pages, ...actions, ...projectItems, ...partnerItems];
}

function filterCommands(commands: Command[], query: string): Command[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const counts: Record<string, number> = {};
  return commands.filter((command) => {
    const text = command.keywords.toLowerCase();
    if (!words.every((word) => text.includes(word))) return false;
    counts[command.group] = (counts[command.group] ?? 0) + 1;
    return counts[command.group]! <= MAX_PER_GROUP;
  });
}

/** Ctrl+K (or /) opens global navigation & quick search across pages, projects, and partners. */
export function CommandPalette({ user }: { user: AuthenticatedUser }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const gPressedAt = useRef(0);
  const listId = useId();
  const isStaff = isStaffRole(user.role);
  const canSeePartners = NAV_ITEMS.some((item) => item.href === "/partners" && item.roles.includes(user.role));
  const { projects, partners } = useData(open, isStaff, canSeePartners);
  const items = useMemo(() => filterCommands(buildCommands(user, projects ?? [], partners), query), [user, projects, partners, query]);

  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => returnFocus.current?.focus());
  }, []);

  const show = useCallback(() => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery("");
    setActive(0);
    setOpen(true);
  }, []);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router]
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) close();
        else show();
        return;
      }
      if (open || isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "/") {
        event.preventDefault();
        show();
      } else if (key === "g") {
        gPressedAt.current = Date.now();
      } else if (Date.now() - gPressedAt.current < 1000 && GO_KEYS[key]) {
        gPressedAt.current = 0;
        const target = GO_KEYS[key]!;
        const allowed = NAV_ITEMS.some((item) => item.href === target && item.roles.includes(user.role));
        if (allowed) {
          event.preventDefault();
          router.push(target);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, [open, show, close, router, user.role]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  if (!open) return null;
  const clamped = items.length ? Math.min(active, items.length - 1) : -1;

  function onInputKey(event: React.KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" && items.length) {
      event.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (event.key === "ArrowUp" && items.length) {
      event.preventDefault();
      setActive((i) => (i - 1 + items.length) % items.length);
    } else if (event.key === "Enter" && clamped >= 0 && items[clamped]) {
      event.preventDefault();
      go(items[clamped].href);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center p-4 pt-[12vh] print:hidden" role="dialog" aria-modal="true" aria-label="Search and jump">
      <div className="motion-fade fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={close} aria-hidden="true" />
      <div className="motion-fade relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
            placeholder="Jump to a project, partner or page..."
            aria-label="Search projects, partners and pages"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={clamped >= 0 && items[clamped] ? items[clamped].id : undefined}
            className="h-12 w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-400">Esc</kbd>
        </div>
        <ul id={listId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
          {isStaff && projects === null ? (
            <li className="px-3 py-6 text-center text-sm text-slate-500" role="presentation">Loading projects...</li>
          ) : items.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-slate-500" role="presentation">
              Nothing matches &ldquo;{query}&rdquo;.
            </li>
          ) : (
            items.map((command, index) => {
              const Icon = command.icon;
              const selected = index === clamped;
              const showHeading = index === 0 || items[index - 1]?.group !== command.group;
              return (
                <li key={command.id} role="presentation">
                  {showHeading ? (
                    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{command.group}</p>
                  ) : null}
                  <button
                    id={command.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(command.href)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                      selected ? "bg-indigo-50 text-indigo-900" : "text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0", selected ? "text-indigo-600" : "text-slate-400")} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-medium">{command.label}</span>
                    {command.hint ? <span className="text-xs tabular-nums text-slate-400">{command.hint}</span> : null}
                    <ArrowRight className={cn("h-3.5 w-3.5 text-indigo-500 transition-opacity", selected ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                  </button>
                </li>
              );
            })
          )}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <CornerDownLeft className="h-3 w-3" aria-hidden="true" /> Enter to open · ↑↓ to move
          </span>
          <span>Shortcuts: G then D (dashboard), P (projects), O (ops), R (reviews), A (partners)</span>
        </div>
      </div>
    </div>
  );
}

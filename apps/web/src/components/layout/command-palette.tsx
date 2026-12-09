"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, CornerDownLeft, FolderKanban, Handshake, Plus, Search, X } from "lucide-react";
import { MANAGER_ROLES, ROLES, hasRole, type AuthenticatedUser, type PartnerListItem, type ProjectListItem } from "@nirman/shared";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api-client";
import { ApiRequestError } from "@/lib/api-error";
import { trapDialogFocus } from "@/lib/dialog-focus";
import { FIELD_TABS, navigationForRole } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NAV_ICONS } from "./nav-items";

const OPEN_EVENT = "nirman:open-command-palette";
const MAX_PER_GROUP = 6;

interface Command {
  id: string;
  group: "Pages" | "Actions" | "Projects" | "Partners";
  label: string;
  hint?: string;
  href: string;
  icon: LucideIcon;
  keywords: string;
}

/** Ask the palette to open, e.g. from a "Search" button. */
export function openCommandPalette(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

interface SearchData {
  projects: ProjectListItem[];
  partners: PartnerListItem[];
  message?: string;
}

const EMPTY_DATA: SearchData = { projects: [], partners: [] };

function useData(open: boolean, canSeeProjects: boolean, canSeePartners: boolean): SearchData | null {
  const [data, setData] = useState<SearchData | null>(null);
  useEffect(() => {
    if (!open || !canSeeProjects) return;
    let cancelled = false;
    setData(null);

    async function loadData(): Promise<void> {
      const [projects, partners] = await Promise.allSettled([
        apiGet<{ projects: ProjectListItem[] }>("/api/projects"),
        canSeePartners ? apiGet<{ partners: PartnerListItem[] }>("/api/partners") : Promise.resolve({ partners: [] }),
      ]);
      if (cancelled) return;
      const errors = [projects, partners].flatMap((result) => result.status === "rejected" ? [result.reason as unknown] : []);
      const forbidden = errors.some((error) => error instanceof ApiRequestError && error.status === 403);
      setData({
        projects: projects.status === "fulfilled" ? projects.value.projects : [],
        partners: partners.status === "fulfilled" ? partners.value.partners : [],
        message: forbidden
          ? "Some search results are outside your access."
          : errors.length ? "Could not load all search results. Reopen search to try again." : undefined,
      });
    }
    void loadData();
    return () => { cancelled = true; };
  }, [open, canSeeProjects, canSeePartners]);
  return canSeeProjects ? data : EMPTY_DATA;
}

function buildCommands(user: AuthenticatedUser, projects: ProjectListItem[], partners: PartnerListItem[]): Command[] {
  const items = user.role === "field" ? FIELD_TABS : navigationForRole(user.role);
  const pages: Command[] = items.map((item) => ({
    id: `page-${item.href}`,
    group: "Pages",
    label: item.label,
    href: item.href,
    icon: NAV_ICONS[item.icon],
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
    return command.group === "Pages" || counts[command.group]! <= MAX_PER_GROUP;
  });
}

/** Ctrl+K or Command+K opens the workspace search. */
export function CommandPalette({ user }: { user: AuthenticatedUser }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionsRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const canSeeProjects = hasRole(user, ROLES);
  const canSeePartners = hasRole(user, MANAGER_ROLES);
  const data = useData(open, canSeeProjects, canSeePartners);
  const searchLabel = canSeePartners ? "Search pages, projects and partners" : canSeeProjects ? "Search pages and projects" : "Search pages";

  const results = useMemo(
    () => filterCommands(buildCommands(user, data?.projects ?? [], data?.partners ?? []), query),
    [user, data, query]
  );

  const show = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || document.querySelector("dialog:modal")) return;
    setQuery("");
    setActive(0);
    dialog.showModal();
    inputRef.current?.focus();
    setOpen(true);
  }, []);

  const close = useCallback(() => dialogRef.current?.close(), []);

  const go = useCallback(
    (href: string) => {
      close();
      router.push(href);
    },
    [close, router]
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        if (!open && document.querySelector("dialog:modal")) return;
        event.preventDefault();
        if (open) close();
        else show();
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, [open, show, close]);

  function onInputKey(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!results.length) return;
      const offset = event.key === "ArrowDown" ? 1 : -1;
      const next = (active + offset + results.length) % results.length;
      setActive(next);
      optionsRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      const choice = results[active];
      if (choice) go(choice.href);
    }
  }

  const optionId = (i: number) => `${listId}-option-${i}`;
  let lastGroup = "";

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search and jump"
      onClose={() => setOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      onKeyDown={trapDialogFocus}
      className="toast-in fixed top-[12dvh] mx-auto w-[calc(100%-2rem)] max-w-xl overflow-auto rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface shadow-lg backdrop:bg-black/40 print:hidden"
    >
      <div>
        <div className="flex items-center gap-3 border-b border-outline-variant px-4 py-2">
          <Search className="h-5 w-5 shrink-0 text-outline" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
            placeholder={searchLabel}
            aria-label={searchLabel}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[active] ? optionId(active) : undefined}
            aria-autocomplete="list"
            className="h-11 min-w-0 flex-1 rounded-sm bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant"
          />
          <Button type="button" variant="ghost" size="icon" aria-label="Close search" onClick={close}>
            <X aria-hidden="true" />
          </Button>
        </div>

        {!data || data.message || results.length === 0 ? (
          <p className="px-4 py-3 text-sm text-on-surface-variant" role="status">
            {!data ? "Loading search results…" : data.message ?? <>Nothing matches &ldquo;{query}&rdquo;.</>}
          </p>
        ) : null}
        <ul ref={optionsRef} id={listId} role="listbox" aria-label="Results" className="max-h-[50dvh] overflow-y-auto p-2">
          {results.map((command, i) => {
            const heading = command.group !== lastGroup ? command.group : null;
            lastGroup = command.group;
            const Icon = command.icon;
            return (
              <li key={command.id} role="presentation">
                {heading ? (
                  <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-on-surface-variant uppercase" aria-hidden="true">
                    {heading}
                  </p>
                ) : null}
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(command.href)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
                    i === active ? "bg-primary-container/10 text-primary" : "text-on-surface-variant"
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {command.label}
                    <span className="sr-only">, {command.group.slice(0, -1).toLowerCase()}</span>
                  </span>
                  {command.hint ? <span className="shrink-0 font-mono text-xs text-on-surface-variant">{command.hint}</span> : null}
                  {i === active ? <ArrowRight className="size-4 shrink-0" aria-hidden="true" /> : null}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-4 border-t border-outline-variant bg-surface-container-low px-4 py-2.5 text-[11px] text-on-surface-variant sm:flex">
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded-sm border border-outline-variant bg-white px-1">↑</kbd>
            <kbd className="rounded-sm border border-outline-variant bg-white px-1">↓</kbd> to move
          </span>
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft className="h-3 w-3" aria-hidden="true" /> to open
          </span>
        </div>
      </div>
    </dialog>
  );
}

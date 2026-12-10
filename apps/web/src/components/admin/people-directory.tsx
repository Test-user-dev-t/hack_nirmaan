"use client";

import { useState } from "react";
import { FolderOpen, Pencil, ShieldAlert, UserCheck, Users } from "lucide-react";
import { ROLE_LABELS, type PeopleOptions } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/table";

type Staff = PeopleOptions["staff"][number];
type External = PeopleOptions["people"][number];
export type DirectoryPerson = Staff | External;
export type PersonAction = { person: DirectoryPerson; type: "projects" | "role" | "disable" | "enable" | "revoke" };

function PersonName({ person, isSelf }: { person: DirectoryPerson; isSelf: boolean }) {
  return (
    <div className="min-w-0">
      <p className="font-semibold text-slate-900">{person.name}{isSelf ? " (you)" : ""}</p>
      <p className="break-all text-sm text-slate-600">{person.email}</p>
      {"disabledReason" in person && person.disabledReason ? (
        <p className="mt-1 break-words text-sm text-slate-700">Reason given: {person.disabledReason}</p>
      ) : null}
    </div>
  );
}

function PersonActions({ person, isSelf, onAction }: {
  person: DirectoryPerson; isSelf: boolean; onAction: (action: PersonAction) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <Button size="sm" variant="outline" aria-label={`View projects for ${person.name}`} onClick={() => onAction({ person, type: "projects" })}>
        <FolderOpen aria-hidden="true" /> Projects {"projectCount" in person ? `(${person.projectCount})` : null}
      </Button>
      {isSelf ? <p className="self-center text-xs text-slate-600">Ask another admin to change your access.</p> : (
        <>
          {"projectCount" in person ? (
            <Button size="sm" variant="ghost" onClick={() => onAction({ person, type: "role" })}>
              <Pencil aria-hidden="true" /> Change role
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => onAction({ person, type: person.disabledAt ? "enable" : "disable" })}>
            {person.disabledAt ? <><UserCheck aria-hidden="true" /> Re-enable</> : <><ShieldAlert aria-hidden="true" /> Disable</>}
          </Button>
          {"contactId" in person && person.contactId ? (
            <Button size="sm" variant="ghost" onClick={() => onAction({ person, type: "revoke" })}>Revoke portal access</Button>
          ) : null}
        </>
      )}
    </div>
  );
}

export function PeopleDirectory({ data, currentUserId, onAction }: {
  data: PeopleOptions; currentUserId: string; onAction: (action: PersonAction) => void;
}) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");

  const query = search.trim().toLowerCase();
  const people = [...data.staff, ...data.people]
    .filter((person) => role === "all" || person.role === role)
    .filter((person) => status === "all" || Boolean(person.disabledAt) === (status === "disabled"))
    .filter((person) => person.name.toLowerCase().includes(query) || person.email.toLowerCase().includes(query));
  const key = (person: DirectoryPerson) => `${person.id}-${"scope" in person ? person.contactId ?? person.scope : ""}`;
  const access = (person: DirectoryPerson) => (
    <>
      <Badge variant="secondary">{ROLE_LABELS[person.role]}</Badge>
      {"scope" in person ? <p className="mt-1 break-words text-sm text-slate-600">{person.scope}</p> : null}
    </>
  );
  const statusBadge = (person: DirectoryPerson) => (
    <Badge variant={person.disabledAt ? "danger" : "success"}>{person.disabledAt ? "Disabled" : "Active"}</Badge>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>People directory</CardTitle>
        <CardDescription>Find an account to review its projects or update its access.</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="people-search">Search people</Label>
          <Input id="people-search" type="search" className="placeholder:text-slate-600" placeholder="Name or email" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="people-role">Role</Label>
          <NativeSelect id="people-role" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="all">All roles</option>
            {Object.entries(ROLE_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </NativeSelect>
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="people-status">Status</Label>
          <NativeSelect id="people-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </NativeSelect>
        </div>
        <p role="status" className="text-sm text-slate-600 sm:col-span-3">
          {people.length} {people.length === 1 ? "match" : "matches"}
        </p>
      </CardContent>
      {people.length === 0 ? (
        <CardContent><EmptyState icon={Users} title="No people match" description="Try another name, role or status." /></CardContent>
      ) : (
        <>
          <ul aria-label="People matches" className="space-y-3 px-4 pb-4 lg:hidden">
            {people.map((person) => (
              <li key={key(person)} className="space-y-3 rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <PersonName person={person} isSelf={person.id === currentUserId} />
                  {statusBadge(person)}
                </div>
                <div>{access(person)}</div>
                <PersonActions person={person} isSelf={person.id === currentUserId} onAction={onAction} />
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
            <Table caption="People directory">
              <THead><tr><TH>Person</TH><TH>Role</TH><TH>Status</TH><TH>Actions</TH></tr></THead>
              <TBody>
                {people.map((person) => (
                  <TR key={key(person)}>
                    <TD><PersonName person={person} isSelf={person.id === currentUserId} /></TD>
                    <TD>{access(person)}</TD>
                    <TD>{statusBadge(person)}</TD>
                    <TD><PersonActions person={person} isSelf={person.id === currentUserId} onAction={onAction} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </>
      )}
    </Card>
  );
}

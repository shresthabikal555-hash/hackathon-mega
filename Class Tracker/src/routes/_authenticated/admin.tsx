import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, type ErrorComponentProps } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { CampusMap } from "@/components/CampusMap";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import {
  coursesQuery,
  DAYS,
  formatTime,
  isAdminQuery,
  peopleQuery,
  roomsQuery,
  toMinutes,
  type ClassItem,
  type Person,
  type Room,
} from "@/lib/schedule";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — Class Tracker" },
      { name: "description", content: "Manage classes, rooms and students." },
      { property: "og:title", content: "Admin — Class Tracker" },
      { property: "og:description", content: "Manage classes, rooms and students." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  // Page-level gate only; the database rules are what actually stop non-admins from changing data.
  beforeLoad: async ({ context }) => {
    const isAdmin = await context.queryClient.ensureQueryData(isAdminQuery(context.userId));
    if (!isAdmin) throw redirect({ to: "/dashboard" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(coursesQuery()),
      context.queryClient.ensureQueryData(roomsQuery()),
      context.queryClient.ensureQueryData(peopleQuery()),
    ]);
  },
  component: AdminPage,
  errorComponent: AdminError,
  notFoundComponent: () => <p className="p-8 text-center">Page not found.</p>,
});

function AdminError({ error }: ErrorComponentProps) {
  console.error(error);
  return (
    <p role="alert" className="glass m-6 rounded-2xl p-6 text-center">
      The admin area didn't load. Please refresh the page.
    </p>
  );
}

const SCHEDULE_KEYS = [["courses"], ["rooms"], ["people"], ["my-schedule"]] as const;

function useRefresh() {
  const queryClient = useQueryClient();
  return () => Promise.all(SCHEDULE_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

function fail(err: unknown) {
  console.error(err);
  toast.error("That change wasn't saved. Please try again.");
}

function AdminPage() {
  return (
    <main className="mx-auto max-w-6xl px-3 pt-4 sm:px-6">
      <h1 className="text-3xl font-bold">Admin</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Manage classes, rooms on the map, and who takes which class.
      </p>
      <Tabs defaultValue="classes" className="mt-5">
        <TabsList>
          <TabsTrigger value="classes">Classes</TabsTrigger>
          <TabsTrigger value="rooms">Rooms</TabsTrigger>
          <TabsTrigger value="people">People</TabsTrigger>
        </TabsList>
        <TabsContent value="classes">
          <ClassesTab />
        </TabsContent>
        <TabsContent value="rooms">
          <RoomsTab />
        </TabsContent>
        <TabsContent value="people">
          <PeopleTab />
        </TabsContent>
      </Tabs>
    </main>
  );
}

/* ---------- Classes ---------- */

const classSchema = z
  .object({
    code: z.string().trim().min(1, "Enter a course code").max(20),
    name: z.string().trim().min(1, "Enter a course name").max(120),
    instructor_name: z.string().trim().max(120),
    room_id: z.string().nullable(),
    day_of_week: z.number().int().min(0).max(6),
    start_time: z.string().regex(/^\d{2}:\d{2}/, "Choose a start time"),
    end_time: z.string().regex(/^\d{2}:\d{2}/, "Choose an end time"),
  })
  .refine((v) => toMinutes(v.end_time) > toMinutes(v.start_time), {
    message: "The end time must be after the start time",
  });

type ClassForm = z.infer<typeof classSchema>;

const emptyClass: ClassForm = {
  code: "",
  name: "",
  instructor_name: "",
  room_id: null,
  day_of_week: 0,
  start_time: "09:00",
  end_time: "10:00",
};

function ClassesTab() {
  const { data: courses } = useSuspenseQuery(coursesQuery());
  const { data: rooms } = useSuspenseQuery(roomsQuery());
  const refresh = useRefresh();
  const [editing, setEditing] = useState<{ id: string | null; form: ClassForm } | null>(null);

  const save = useMutation({
    mutationFn: async ({ id, form }: { id: string | null; form: ClassForm }) => {
      const values = classSchema.parse(form);
      const { error } = id
        ? await supabase.from("courses").update(values).eq("id", id)
        : await supabase.from("courses").insert(values);
      if (error) throw error;
    },
    onSuccess: async () => {
      setEditing(null);
      toast.success("Class saved.");
      await refresh();
    },
    onError: fail,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("courses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Class deleted.");
      await refresh();
    },
    onError: fail,
  });

  function openEdit(c: ClassItem) {
    setEditing({
      id: c.id,
      form: {
        code: c.code,
        name: c.name,
        instructor_name: c.instructor_name,
        room_id: c.room?.id ?? null,
        day_of_week: c.day_of_week,
        start_time: c.start_time.slice(0, 5),
        end_time: c.end_time.slice(0, 5),
      },
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const parsed = classSchema.safeParse(editing.form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check the form.");
      return;
    }
    save.mutate(editing);
  }

  const form = editing?.form;
  const set = (patch: Partial<ClassForm>) =>
    setEditing((cur) => (cur ? { ...cur, form: { ...cur.form, ...patch } } : cur));

  return (
    <div className="glass mt-3 rounded-2xl p-4">
      <div className="mb-3 flex justify-end">
        <Button size="sm" onClick={() => setEditing({ id: null, form: emptyClass })}>
          <Plus />
          Add class
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Class</TableHead>
            <TableHead>When</TableHead>
            <TableHead>Room</TableHead>
            <TableHead>Instructor</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {courses.map((c) => (
            <TableRow key={c.id}>
              <TableCell>
                <span className="font-semibold text-primary">{c.code}</span> {c.name}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {DAYS[c.day_of_week]?.slice(0, 3)} {formatTime(c.start_time)} – {formatTime(c.end_time)}
              </TableCell>
              <TableCell>{c.room?.name ?? "—"}</TableCell>
              <TableCell>{c.instructor_name || "—"}</TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <Button variant="ghost" size="icon" aria-label={`Edit ${c.code} ${DAYS[c.day_of_week] ?? ""}`} onClick={() => openEdit(c)}>
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${c.code} ${DAYS[c.day_of_week] ?? ""}`}
                  onClick={() => {
                    if (window.confirm(`Delete ${c.code} on ${DAYS[c.day_of_week] ?? ""}?`)) remove.mutate(c.id);
                  }}
                >
                  <Trash2 />
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {courses.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground">
                No classes yet.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit class" : "Add class"}</DialogTitle>
            <DialogDescription>Course details, when it meets and where.</DialogDescription>
          </DialogHeader>
          {form ? (
            <form onSubmit={submit} className="grid gap-4">
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="c-code">Course code</Label>
                  <Input id="c-code" value={form.code} onChange={(e) => set({ code: e.target.value })} required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="c-name">Course name</Label>
                  <Input id="c-name" value={form.name} onChange={(e) => set({ name: e.target.value })} required />
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="c-instructor">Instructor</Label>
                <Input
                  id="c-instructor"
                  value={form.instructor_name}
                  onChange={(e) => set({ instructor_name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="c-day">Day</Label>
                  <Select
                    value={String(form.day_of_week)}
                    onValueChange={(v) => set({ day_of_week: Number(v) })}
                  >
                    <SelectTrigger id="c-day">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DAYS.map((d, i) => (
                        <SelectItem key={d} value={String(i)}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="c-room">Room</Label>
                  <Select
                    value={form.room_id ?? "none"}
                    onValueChange={(v) => set({ room_id: v === "none" ? null : v })}
                  >
                    <SelectTrigger id="c-room">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No room yet</SelectItem>
                      {rooms.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="c-start">Start time</Label>
                  <Input
                    id="c-start"
                    type="time"
                    value={form.start_time}
                    onChange={(e) => set({ start_time: e.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="c-end">End time</Label>
                  <Input
                    id="c-end"
                    type="time"
                    value={form.end_time}
                    onChange={(e) => set({ end_time: e.target.value })}
                    required
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={save.isPending}>
                  Save class
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------- Rooms ---------- */

type RoomForm = { name: string; building: string; lat: number | null; lng: number | null };

function RoomsTab() {
  const { data: rooms } = useSuspenseQuery(roomsQuery());
  const refresh = useRefresh();
  const [editing, setEditing] = useState<{ id: string | null; form: RoomForm } | null>(null);

  const save = useMutation({
    mutationFn: async ({ id, form }: { id: string | null; form: RoomForm }) => {
      if (form.lat === null || form.lng === null) throw new Error("no position");
      const values = {
        name: form.name.trim(),
        building: form.building.trim(),
        lat: form.lat,
        lng: form.lng,
      };
      const { error } = id
        ? await supabase.from("rooms").update(values).eq("id", id)
        : await supabase.from("rooms").insert(values);
      if (error) throw error;
    },
    onSuccess: async () => {
      setEditing(null);
      toast.success("Room saved.");
      await refresh();
    },
    onError: fail,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("rooms").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Room deleted.");
      await refresh();
    },
    onError: fail,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    if (!editing.form.name.trim()) {
      toast.error("Enter a room name.");
      return;
    }
    if (editing.form.lat === null || editing.form.lng === null) {
      toast.error("Click the map to place the room.");
      return;
    }
    save.mutate(editing);
  }

  const form = editing?.form;
  const set = (patch: Partial<RoomForm>) =>
    setEditing((cur) => (cur ? { ...cur, form: { ...cur.form, ...patch } } : cur));
  const otherRooms = rooms.filter((r) => r.id !== editing?.id);

  return (
    <div className="glass mt-3 rounded-2xl p-4">
      <div className="mb-3 flex justify-end">
        <Button
          size="sm"
          onClick={() => setEditing({ id: null, form: { name: "", building: "", lat: null, lng: null } })}
        >
          <Plus />
          Add room
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Room</TableHead>
            <TableHead>Building</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rooms.map((r: Room) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">{r.name}</TableCell>
              <TableCell>{r.building || "—"}</TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${r.name}`}
                  onClick={() =>
                    setEditing({
                      id: r.id,
                      form: { name: r.name, building: r.building, lat: r.lat, lng: r.lng },
                    })
                  }
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${r.name}`}
                  onClick={() => {
                    if (window.confirm(`Delete ${r.name}? Classes there will have no room.`)) remove.mutate(r.id);
                  }}
                >
                  <Trash2 />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit room" : "Add room"}</DialogTitle>
            <DialogDescription>Click the map to place the room's pin.</DialogDescription>
          </DialogHeader>
          {form ? (
            <form onSubmit={submit} className="grid gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="r-name">Room name</Label>
                  <Input id="r-name" value={form.name} onChange={(e) => set({ name: e.target.value })} required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="r-building">Building</Label>
                  <Input
                    id="r-building"
                    value={form.building}
                    onChange={(e) => set({ building: e.target.value })}
                  />
                </div>
              </div>
              <CampusMap
                rooms={otherRooms}
                pickPoint={form.lat !== null && form.lng !== null ? { lat: form.lat, lng: form.lng } : null}
                onPick={(lat, lng) => set({ lat, lng })}
                className="h-64"
              />
              <p className="text-xs text-muted-foreground">
                {form.lat !== null ? "Pin placed. Click elsewhere to move it." : "No pin placed yet."}
              </p>
              <DialogFooter>
                <Button type="submit" disabled={save.isPending}>
                  Save room
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------- People ---------- */

function PeopleTab() {
  const { userId } = Route.useRouteContext();
  const { data: people } = useSuspenseQuery(peopleQuery());
  const { data: courses } = useSuspenseQuery(coursesQuery());
  const refresh = useRefresh();
  const [managingId, setManagingId] = useState<string | null>(null);
  const managing = people.find((p) => p.id === managingId) ?? null;

  const toggleCourse = useMutation({
    mutationFn: async (v: { studentId: string; courseId: string; enrolled: boolean }) => {
      const { error } = v.enrolled
        ? await supabase.from("enrollments").insert({ student_id: v.studentId, course_id: v.courseId })
        : await supabase
            .from("enrollments")
            .delete()
            .eq("student_id", v.studentId)
            .eq("course_id", v.courseId);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: fail,
  });

  const toggleAdmin = useMutation({
    mutationFn: async (p: Person) => {
      const { error } = p.isAdmin
        ? await supabase.from("user_roles").delete().eq("user_id", p.id).eq("role", "admin")
        : await supabase.from("user_roles").insert({ user_id: p.id, role: "admin" });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Access updated.");
      await refresh();
    },
    onError: fail,
  });

  return (
    <div className="glass mt-3 rounded-2xl p-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Person</TableHead>
            <TableHead>Access</TableHead>
            <TableHead>Classes</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <div className="font-medium">{p.full_name || "No name"}</div>
                <div className="text-xs text-muted-foreground">{p.email}</div>
              </TableCell>
              <TableCell>
                <Badge variant={p.isAdmin ? "default" : "secondary"}>{p.isAdmin ? "Admin" : "Student"}</Badge>
              </TableCell>
              <TableCell>{p.courseIds.length}</TableCell>
              <TableCell className="text-right whitespace-nowrap">
                <Button variant="outline" size="sm" onClick={() => setManagingId(p.id)}>
                  Assign classes
                </Button>
                {p.id !== userId ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-2"
                    disabled={toggleAdmin.isPending}
                    onClick={() => {
                      const q = p.isAdmin
                        ? `Remove admin access from ${p.email}?`
                        : `Give ${p.email} full admin access?`;
                      if (window.confirm(q)) toggleAdmin.mutate(p);
                    }}
                  >
                    {p.isAdmin ? "Remove admin" : "Make admin"}
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={managing !== null} onOpenChange={(open) => !open && setManagingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Classes for {managing?.full_name || managing?.email}</DialogTitle>
            <DialogDescription>Tick the classes this person takes. Changes save right away.</DialogDescription>
          </DialogHeader>
          {managing ? (
            <ul className="grid max-h-[55vh] gap-1 overflow-y-auto pr-1">
              {courses.map((c) => {
                const id = `enrol-${c.id}`;
                return (
                  <li key={c.id} className="flex items-center gap-3 rounded-lg p-2 hover:bg-glass-strong">
                    <Checkbox
                      id={id}
                      checked={managing.courseIds.includes(c.id)}
                      disabled={toggleCourse.isPending}
                      onCheckedChange={(checked) =>
                        toggleCourse.mutate({
                          studentId: managing.id,
                          courseId: c.id,
                          enrolled: checked === true,
                        })
                      }
                    />
                    <Label htmlFor={id} className="min-w-0 flex-1 cursor-pointer font-normal">
                      <span className="font-semibold text-primary">{c.code}</span> {c.name}
                      <span className="block text-xs text-muted-foreground">
                        {DAYS[c.day_of_week]} {formatTime(c.start_time)} – {formatTime(c.end_time)}
                      </span>
                    </Label>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

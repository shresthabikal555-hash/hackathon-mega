import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

// day_of_week matches JavaScript's Date.getDay(): 0 = Sunday.
export const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export type Room = { id: string; name: string; building: string; lat: number; lng: number };

export type ClassItem = {
  id: string;
  code: string;
  name: string;
  instructor_name: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room: Room | null;
};

export type Person = {
  id: string;
  full_name: string;
  email: string;
  isAdmin: boolean;
  courseIds: string[];
};

export function toMinutes(time: string): number {
  const [h, m] = time.split(":");
  return Number(h ?? 0) * 60 + Number(m ?? 0);
}

export function formatTime(time: string): string {
  const total = toMinutes(time);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function sortClasses<T extends { day_of_week: number; start_time: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => a.day_of_week - b.day_of_week || toMinutes(a.start_time) - toMinutes(b.start_time),
  );
}

/** The class happening now, or else the soonest one still to come this week. */
export function getNextClass<
  T extends { day_of_week: number; start_time: string; end_time: string },
>(items: T[], now: Date): { item: T; inProgress: boolean } | null {
  const today = now.getDay();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let best: { item: T; until: number } | null = null;
  for (const item of items) {
    let offset = (item.day_of_week - today + 7) % 7;
    if (offset === 0 && toMinutes(item.end_time) <= nowMin) offset = 7;
    const until = offset * 1440 + toMinutes(item.start_time) - nowMin;
    if (!best || until < best.until) best = { item, until };
  }
  return best ? { item: best.item, inProgress: best.until <= 0 } : null;
}

export const isAdminQuery = (userId: string) =>
  queryOptions({
    queryKey: ["is-admin", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
      if (error) throw error;
      return data === true;
    },
  });

export const myScheduleQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-schedule", userId],
    queryFn: async (): Promise<ClassItem[]> => {
      const { data, error } = await supabase
        .from("enrollments")
        .select(
          "course:courses(id, code, name, instructor_name, day_of_week, start_time, end_time, room:rooms(id, name, building, lat, lng))",
        )
        .eq("student_id", userId);
      if (error) throw error;
      return sortClasses(data.flatMap((row) => (row.course ? [row.course] : [])));
    },
  });

export const coursesQuery = () =>
  queryOptions({
    queryKey: ["courses"],
    queryFn: async (): Promise<ClassItem[]> => {
      const { data, error } = await supabase
        .from("courses")
        .select(
          "id, code, name, instructor_name, day_of_week, start_time, end_time, room:rooms(id, name, building, lat, lng)",
        );
      if (error) throw error;
      return sortClasses(data);
    },
  });

export const roomsQuery = () =>
  queryOptions({
    queryKey: ["rooms"],
    queryFn: async (): Promise<Room[]> => {
      const { data, error } = await supabase
        .from("rooms")
        .select("id, name, building, lat, lng")
        .order("building")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

export const peopleQuery = () =>
  queryOptions({
    queryKey: ["people"],
    queryFn: async (): Promise<Person[]> => {
      const [profiles, roles, enrollments] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email").order("created_at"),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("enrollments").select("student_id, course_id"),
      ]);
      if (profiles.error) throw profiles.error;
      if (roles.error) throw roles.error;
      if (enrollments.error) throw enrollments.error;
      return profiles.data.map((p) => ({
        ...p,
        isAdmin: roles.data.some((r) => r.user_id === p.id && r.role === "admin"),
        courseIds: enrollments.data.filter((e) => e.student_id === p.id).map((e) => e.course_id),
      }));
    },
  });

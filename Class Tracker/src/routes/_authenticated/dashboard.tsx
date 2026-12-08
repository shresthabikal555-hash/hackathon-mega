import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { Clock, MapPin, User } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { CampusMap, type MapSelection } from "@/components/CampusMap";
import { Button } from "@/components/ui/button";
import {
  DAYS,
  formatTime,
  getNextClass,
  isAdminQuery,
  myScheduleQuery,
  roomsQuery,
  type ClassItem,
} from "@/lib/schedule";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "My schedule — Class Tracker" },
      { name: "description", content: "Your classes for the week and where to find them." },
      { property: "og:title", content: "My schedule — Class Tracker" },
      { property: "og:description", content: "Your classes for the week and where to find them." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(myScheduleQuery(context.userId)),
      context.queryClient.ensureQueryData(roomsQuery()),
    ]);
  },
  component: Dashboard,
  errorComponent: DashboardError,
  notFoundComponent: () => <p className="p-8 text-center">Page not found.</p>,
});

function DashboardError({ error }: ErrorComponentProps) {
  console.error(error);
  return (
    <p role="alert" className="glass m-6 rounded-2xl p-6 text-center">
      Your schedule didn't load. Please refresh the page.
    </p>
  );
}

function selectionFor(item: ClassItem): MapSelection | null {
  if (!item.room) return null;
  return {
    roomId: item.room.id,
    title: `${item.code} · ${item.room.name}`,
    lines: [
      item.name,
      `${DAYS[item.day_of_week] ?? ""} ${formatTime(item.start_time)} – ${formatTime(item.end_time)}`,
      item.instructor_name,
      item.room.building,
    ].filter((line) => line.length > 0),
  };
}

function Dashboard() {
  const { userId } = Route.useRouteContext();
  const { data: classes } = useSuspenseQuery(myScheduleQuery(userId));
  const { data: rooms } = useSuspenseQuery(roomsQuery());
  const { data: isAdmin } = useQuery(isAdminQuery(userId));
  const [day, setDay] = useState(() => new Date().getDay());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mapWrapRef = useRef<HTMLDivElement>(null);

  const next = useMemo(() => getNextClass(classes, new Date()), [classes]);
  const todays = classes.filter((c) => c.day_of_week === day);
  const selection = useMemo(() => {
    const item = classes.find((c) => c.id === selectedId);
    return item ? selectionFor(item) : null;
  }, [classes, selectedId]);

  function showOnMap(item: ClassItem) {
    if (!item.room) {
      toast.info("This class doesn't have a room yet.");
      return;
    }
    setDay(item.day_of_week);
    setSelectedId(item.id);
    mapWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return (
    <main className="mx-auto grid max-w-7xl gap-4 px-3 pt-4 sm:px-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <section className="flex min-w-0 flex-col gap-4" aria-label="Schedule">
        <h1 className="sr-only">My schedule</h1>

        {next ? (
          <div className="glass rounded-2xl p-5">
            <p className="text-xs font-medium tracking-widest text-coral uppercase">
              {next.inProgress ? "Happening now" : "Next class"}
            </p>
            <p className="mt-2 font-display text-2xl font-semibold">
              {next.item.code} · {next.item.name}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {DAYS[next.item.day_of_week]} {formatTime(next.item.start_time)} –{" "}
              {formatTime(next.item.end_time)}
              {next.item.room ? ` · ${next.item.room.name}` : ""}
            </p>
            <Button className="mt-4" size="sm" onClick={() => showOnMap(next.item)}>
              <MapPin />
              Show on map
            </Button>
          </div>
        ) : (
          <div className="glass rounded-2xl p-5">
            <p className="font-display text-xl font-semibold">No classes assigned yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {isAdmin
                ? "Assign classes to yourself or your students in the admin area."
                : "Your classes will appear here once your college adds them."}
            </p>
            {isAdmin ? (
              <Button asChild className="mt-4" size="sm">
                <Link to="/admin">Open admin area</Link>
              </Button>
            ) : null}
          </div>
        )}

        <div className="glass rounded-2xl p-3">
          <div className="grid grid-cols-7 gap-1" role="tablist" aria-label="Day of the week">
            {DAYS.map((label, i) => {
              const count = classes.filter((c) => c.day_of_week === i).length;
              return (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  aria-selected={day === i}
                  aria-label={label}
                  onClick={() => setDay(i)}
                  className={`rounded-xl py-2 text-center text-sm transition-colors ${
                    day === i
                      ? "bg-primary font-semibold text-primary-foreground"
                      : "text-muted-foreground hover:bg-glass-strong hover:text-foreground"
                  }`}
                >
                  {label.slice(0, 3)}
                  <span
                    className={`mx-auto mt-1 block size-1.5 rounded-full ${count > 0 ? "bg-current" : "bg-transparent"}`}
                  />
                </button>
              );
            })}
          </div>

          <ul className="mt-3 flex flex-col gap-2">
            {todays.length === 0 ? (
              <li className="p-4 text-center text-sm text-muted-foreground">
                No classes on {DAYS[day]}.
              </li>
            ) : null}
            {todays.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => showOnMap(item)}
                  aria-pressed={selectedId === item.id}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    selectedId === item.id
                      ? "border-primary bg-glass-strong"
                      : "border-transparent bg-glass hover:bg-glass-strong"
                  }`}
                >
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <p className="min-w-0 font-display font-semibold">
                      <span className="text-primary">{item.code}</span> {item.name}
                    </p>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="size-3.5" aria-hidden="true" />
                      {formatTime(item.start_time)} – {formatTime(item.end_time)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <MapPin className="size-3.5" aria-hidden="true" />
                      {item.room ? `${item.room.name}, ${item.room.building}` : "Room to be announced"}
                    </span>
                    {item.instructor_name ? (
                      <span className="flex items-center gap-1">
                        <User className="size-3.5" aria-hidden="true" />
                        {item.instructor_name}
                      </span>
                    ) : null}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        ref={mapWrapRef}
        aria-label="Campus map"
        className="glass scroll-mt-28 rounded-2xl p-2 lg:sticky lg:top-24 lg:self-start"
      >
        <CampusMap
          rooms={rooms}
          selected={selection}
          className="h-[360px] lg:h-[calc(100vh-8.5rem)]"
        />
      </section>
    </main>
  );
}

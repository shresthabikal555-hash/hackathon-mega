import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CalendarClock, MapPinned, MessagesSquare } from "lucide-react";
import { useEffect } from "react";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Class Tracker — your classes, mapped" },
      {
        name: "description",
        content:
          "See today's classes, find every room on the campus map and ask the assistant where to go next.",
      },
      { property: "og:title", content: "Class Tracker — your classes, mapped" },
      {
        property: "og:description",
        content:
          "See today's classes, find every room on the campus map and ask the assistant where to go next.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  {
    icon: CalendarClock,
    title: "Your own schedule",
    text: "Course, time, room and instructor for every class you take, day by day.",
  },
  {
    icon: MapPinned,
    title: "Find the room",
    text: "Tap a class and the campus map flies straight to where it happens.",
  },
  {
    icon: MessagesSquare,
    title: "Ask the assistant",
    text: "\u201cWhere is my next class?\u201d \u2014 it knows your timetable and points you there.",
  },
];

function Index() {
  const navigate = useNavigate();

  // Signed-in visitors (including those returning from Google sign-in) go straight to their schedule.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-6">
      <header className="glass grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-4 py-3">
        <Logo />
        <Button asChild size="sm">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>

      <main className="flex flex-1 flex-col justify-center py-16">
        <p className="mb-4 text-sm font-medium tracking-widest text-primary uppercase">
          MEGA College · Kumaripati
        </p>
        <h1 className="max-w-3xl text-5xl leading-[1.05] font-bold sm:text-7xl">
          Never wonder where your next class is.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Class Tracker puts your timetable, the campus map and a helpful assistant in one place.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/auth">Open my schedule</Link>
          </Button>
        </div>

        <ul className="mt-16 grid gap-4 md:grid-cols-3">
          {features.map((f) => (
            <li key={f.title} className="glass rounded-2xl p-6">
              <f.icon className="size-7 text-primary" aria-hidden="true" />
              <h2 className="mt-4 text-xl font-semibold">{f.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

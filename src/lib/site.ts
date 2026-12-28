export const site = {
  name: "After Bell",
  title: "After Bell: Speak once. Reach every parent.",
  description:
    "After Bell turns your spoken class feedback into notes, calls each parent once you approve, and tells you who still needs you.",
};

/** `id` is the section each link scrolls to and is highlighted for. */
export const navLinks = [
  { label: "Home", id: "home" },
  { label: "Features", id: "features" },
  { label: "How It Works", id: "how-it-works" },
  { label: "About", id: "about" },
] as const;

export const routes = { signIn: "/sign-in", getStarted: "/get-started", home: "/home", classroom: "/classroom", students: "/students", calls: "/calls", messages: "/messages", report: "/report", setup: "/setup", enquiry: "/enquiry", tests: "/tests", newTest: "/tests/new", test: (id: number) => `/tests/${id}`, student: (id: number) => `/students/${id}`, notes: (id: number) => `/notes/${id}` } as const;

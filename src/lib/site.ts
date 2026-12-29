export const site = {
  name: "After Bell",
  title: "After Bell: Speak once. Reach every parent.",
  description:
    "After Bell calls parents with the class feedback you approve, and answers new enquiries for coaching centres.",
};

/** `id` is the section each link scrolls to and is highlighted for. */
export const navLinks = [
  { label: "Home", id: "home" },
  { label: "Features", id: "features" },
  { label: "For Coaching", id: "coaching" },
  { label: "How It Works", id: "how-it-works" },
  { label: "About", id: "about" },
] as const;

export const routes = { signIn: "/sign-in", getStarted: "/get-started", home: "/home", classroom: "/classroom", students: "/students", calls: "/calls", messages: "/messages", report: "/report", setup: "/setup", enquiry: "/enquiry", tests: "/tests", newTest: "/tests/new", test: (id: number) => `/tests/${id}`, student: (id: number) => `/students/${id}`, notes: (id: number) => `/notes/${id}` } as const;

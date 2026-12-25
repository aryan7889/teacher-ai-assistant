export const site = {
  name: "Teacher AI",
  title: "Teacher AI Assistant: Teaching, Reimagined with AI",
  description:
    "Your intelligent teaching companion to simplify lesson planning, automate everyday tasks, and create more meaningful learning experiences.",
};

/** `id` is the section each link scrolls to and is highlighted for. */
export const navLinks = [
  { label: "Home", id: "home" },
  { label: "Features", id: "features" },
  { label: "How It Works", id: "how-it-works" },
  { label: "About", id: "about" },
] as const;

export const routes = { signIn: "/sign-in", getStarted: "/get-started", classroom: "/classroom" } as const;

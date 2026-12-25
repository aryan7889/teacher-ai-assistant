import Link from "next/link";

const variants = {
  primary:
    "bg-sun text-ink shadow-[0_10px_30px_-10px_rgb(246_189_95/0.65)] hover:bg-sun-light hover:-translate-y-0.5",
  glass: "border border-white/35 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 hover:-translate-y-0.5",
};

const sizes = { sm: "h-10 px-5 text-[0.9375rem]", lg: "h-14 px-7 text-lg" };

type Props = React.ComponentProps<typeof Link> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
};

export function ButtonLink({ variant = "primary", size = "lg", className = "", ...props }: Props) {
  return (
    <Link
      {...props}
      className={`group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition duration-300 ease-settle active:translate-y-0 active:scale-[0.98] ${variants[variant]} ${sizes[size]} ${className}`}
    />
  );
}

import Image from "next/image";

// Intrinsic size of /public/brand/emergeflow-lockup.png. Width is always
// derived from height so the lockup is never stretched.
const WIDTH = 878;
const HEIGHT = 186;

/**
 * EmergeFlow lockup: mark, wordmark, and tagline. Design-system rules: keep it
 * at least 24px tall, on white or a light surface, and never recolor or crop it.
 */
export function Logo({ height = 32 }: { height?: number }) {
  return (
    <Image
      src="/brand/emergeflow-lockup.png"
      alt="EmergeFlow"
      width={Math.round((height * WIDTH) / HEIGHT)}
      height={height}
      priority
    />
  );
}

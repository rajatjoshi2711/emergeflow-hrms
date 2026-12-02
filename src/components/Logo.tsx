/**
 * EmergeFlow lockup.
 *
 * PLACEHOLDER: the design system forbids hand-drawn approximations of the
 * connected-node mark, and the official files are not in the repo yet. This is
 * the approved stand-in - the wordmark set in Sora, with "Flow" in brand green.
 *
 * To use the real logo: put the official `emergeflow-lockup-light.svg` in
 * /public/brand/ and replace the <span> below with
 *   <img src="/brand/emergeflow-lockup-light.svg" alt="EmergeFlow" height={24} />
 * Keep it at 24px tall or more, and never stretch or recolor it.
 */
export function Logo() {
  return (
    <span
      aria-label="EmergeFlow"
      style={{
        fontFamily: "var(--font-display)",
        fontWeight: 700,
        fontSize: 20,
        lineHeight: 1,
        letterSpacing: "-0.01em",
        color: "var(--blue-500)",
      }}
    >
      Emerge<span style={{ color: "var(--green-500)" }}>Flow</span>
    </span>
  );
}

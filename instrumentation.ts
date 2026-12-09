export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "edge") return;
  const { installSocketCapture } = await import("@/lib/socket-address");
  installSocketCapture();
}

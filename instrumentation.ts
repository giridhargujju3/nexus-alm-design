export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SDLM_ENABLE_VERIFICATION_WORKER === "true") {
    const { startVerificationWorker } = await import("@/lib/verification-worker")
    startVerificationWorker()
  }
}

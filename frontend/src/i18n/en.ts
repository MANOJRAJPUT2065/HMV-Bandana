export const en = {
  app: {
    title: "HMV Hostel Hub",
    subtitle: "Hans Raj Mahila Maha Vidyalaya, Jalandhar",
    footer: "Student project · not an official HMV system",
    offlineBanner:
      "You are offline. Changes are paused — emergency call links still work.",
    livePaused: "Live updates paused",
    enableSound: "Enable alert sound",
    envErrorTitle: "Configuration error",
    forbiddenTitle: "You don't have access",
    forbiddenBody: "Your role does not allow viewing this page.",
    notFoundTitle: "Page not found",
    notFoundBody: "The page you are looking for does not exist.",
    errorTitle: "Something went wrong",
    retry: "Retry",
  },
  auth: {
    signIn: "Sign in",
    emailOrRoll: "Email or Roll Number",
    password: "Password",
    showPassword: "Show password",
    hidePassword: "Hide password",
    logout: "Logout",
    sessionExpired: "Please sign in again.",
    lockedPrefix: "Too many attempts. Try again in",
  },
  sos: {
    openLabel: "Open emergency SOS alert",
    title: "Emergency SOS",
    holdHint:
      "Hold the red button for 2 seconds to alert your warden, guard and chief warden immediately.",
    holdLabel: "HOLD 2s",
    keepHolding: "KEEP HOLDING",
    sending: "SENDING...",
    sentToast:
      "SOS sent. Your hostel warden, gate guard and chief warden have been alerted.",
    activeTitle: "Active SOS Alert",
    callWarden: "Call Warden",
    call112: "Call 112",
  },
  outpass: {
    brightnessTip: "Increase screen brightness so the guard can scan easily.",
    onMyWay: "I'm on my way",
  },
} as const;

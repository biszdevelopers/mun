import { isIP } from "node:net";
import { pathToFileURL } from "node:url";

export function serverHostname(args) {
  let hostname = "0.0.0.0"; // Next's default when no hostname flag is supplied.
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--hostname" || arg === "-H") hostname = args[++index];
    else if (arg.startsWith("--hostname=")) hostname = arg.slice("--hostname=".length);
    else if (arg.startsWith("-H") && arg.length > 2) hostname = arg.slice(2);
  }
  return hostname;
}

export function warnIfNetworkHost(args, warn = console.warn) {
  const hostname = serverHostname(args);
  if (!hostname) return; // Let Next report a missing flag argument.
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const loopback = host === "localhost" || host === "::1"
    || (isIP(host) === 4 && host.startsWith("127."))
    || (host.startsWith("::ffff:") && isIP(host.slice(7)) === 4 && host.slice(7).startsWith("127."));
  if (!loopback) {
    warn(`WARNING: Server is binding to ${hostname} and may be reachable from the network. Use --hostname localhost to restrict it to this computer.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  warnIfNetworkHost(process.argv.slice(2));
  // Run Next in this process so Ctrl+C and the root runner's shutdown still work.
  await import("next/dist/bin/next");
}

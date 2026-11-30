// Default entry point of the synopsys:2025.06-agent image.
//
// The image is built to run a Bun agent project from /agent:
//
//   nerdctl run ... -v "$PWD:/agent" synopsys:2025.06-agent
//
// and its ENTRYPOINT is `bun run /agent/main.ts`.  Mounting the project over
// /agent replaces this placeholder.  If you see this message, the container
// was started without a project.
const message = [
    "synopsys:2025.06-agent: /agent/main.ts is the image placeholder.",
    "",
    "Mount a Bun agent project at /agent and run the image; the entry point",
    "is `bun run /agent/main.ts`.  Everything passed after the image name is",
    "forwarded to main.ts.",
    "",
    "See the image README for the nerdctl and Kubernetes forms.",
].join("\n");

console.error(message);
process.exit(1);

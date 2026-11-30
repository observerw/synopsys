# Synopsys EDA agent runtime (all tools, Bun, no desktop)

The agent variant of the all-in-one image: every Synopsys product tree this
repository ships, the same VIP tree, the same open PDKs and the same
modulefiles as [`../2025.06`](../2025.06), plus the latest stable Bun — and no
desktop stack. It is the container an agent runs in, not a remote desktop.

| Component | Version | Module | Entry point |
| --- | --- | --- | --- |
| VCS | X-2025.06-SP1 | `vcs` | `vcs` |
| Verdi | X-2025.06-SP1 (+ `verdi_supp`) | `verdi` | `verdi` |
| Design Compiler (`syn`) | X-2025.06-SP4 | `dc` | `dc_shell` |
| Fusion Compiler | X-2025.06 | `fc` | `fc_shell` |
| PrimeTime (`prime`) | X-2025.06 | `pt` | `pt_shell` |
| Formality (`fm`) | X-2025.06 | `fm` | `fm_shell` |
| Library Compiler | X-2025.06 | `lc` | `lc_shell` |
| SpyGlass | X-2025.06 | `spyglass` | `spyglass`, `sg_shell` |
| VC Static / VC Formal | X-2025.06-SP2 | `vcst` | `vc_static_shell`, `vcf` |
| VIP | V-2023.12 (`library19`, `ecpri`, `memory`) | — (image `ENV`) | `DESIGNWARE_HOME`, `bin` on `PATH` |
| Open PDKs | 2026.11 | — (image `ENV`) | `PDK_ROOT=/opt/pdk` (DC views); pristine in `/opt/pdk/pristine` |
| Bun | latest stable 1.x at build time | — | `bun`, `bunx` |

```
local.io/synopsys/synopsys:2025.06-agent
```

The image's `ENTRYPOINT` is the agent itself: it starts

```sh
bun run /agent/main.ts
```

so the way to use it is to mount a Bun agent project at `/agent` and run the
image. Everything after the image name is passed to `main.ts`.

There is no license server, daemon or license file in the image. Set
`SNPSLMD_LICENSE_FILE=2700@license` and `LM_LICENSE_FILE=2700@license` in the
Pod `env` (or pass `-e` to `nerdctl`).

## What differs from `synopsys:2025.06`

| | `synopsys:2025.06` | `synopsys:2025.06-agent` |
| --- | --- | --- |
| Entry point | `eda-vnc` | `bun run /agent/main.ts` |
| Desktop | XFCE over KasmVNC on `6901` | none: no X server, no VNC, no `EXPOSE` |
| Bun | not installed | `/usr/local/bin/bun` and `bunx` |
| Tool trees, VIP, PDKs, modules | all | same |
| Host-staged file needed to build | KasmVNC RPM | none |

The tool environment is unchanged: no product `bin` directory is on `PATH` by
default, and `module load <tool>` selects a tool and its `LD_LIBRARY_PATH` /
`LD_PRELOAD` quirks. The desktop stack and its CLI extras are the only thing
dropped, so the image is roughly the desktop image minus 2 GB.

## Mount an agent project at `/agent`

`/agent` is the working directory and the mount point. Mount the project
directory there (or at least its `main.ts`):

```sh
sudo nerdctl run -it --rm \
  -e SNPSLMD_LICENSE_FILE=2700@license \
  -e LM_LICENSE_FILE=2700@license \
  -e HOME=/tmp \
  -v "$PWD:/agent" \
  -v /data2:/data2 \
  local.io/synopsys/synopsys:2025.06-agent
```

* `$PWD` must contain `main.ts`; it replaces the placeholder the image ships.
  Running the image without a mount prints that placeholder's message and
  exits 1.
* Arguments after the image name reach `main.ts`:
  `nerdctl run ... synopsys:2025.06-agent --task synth` leaves `--task synth`
  in `process.argv` after the script path.
* To get a shell instead of the agent, replace the entry point:
  `nerdctl run -it --rm --entrypoint /bin/bash -v "$PWD:/agent" <image>`.
* To run another entry file, replace the entry point too:
  `--entrypoint bun <image> run /agent/other.ts`.

### Install the project's dependencies

`node_modules` is not in the image; it belongs to the mounted project. Install
it on the host with the same Bun major, or once through the image:

```sh
sudo nerdctl run -it --rm -v "$PWD:/agent" -w /agent \
  --entrypoint bun local.io/synopsys/synopsys:2025.06-agent install
```

Bun writes its install cache under `$HOME`, and `/agent` must be writable when
the agent installs or updates dependencies. With an arbitrary UID, set
`HOME` to a writable directory (`-e HOME=/tmp`, or mount one) or point the
cache elsewhere with `BUN_INSTALL_CACHE_DIR`.

The image copies Bun from the official `oven/bun:1` image at build time, so it
is the latest stable 1.x when the image was built; `bun --version` reports the
exact version. Pin an exact tag with `--opt build-arg:BUN_IMAGE=oven/bun:<x.y.z>`
when a build must not move.

`bunx <package>` runs an npm package without installing it. A global
`bun add -g` writes under `$HOME/.bun/bin`, which is not on `PATH`; prefer a
project-local `bun install` or `bunx`.

## An agent selects a tool through the modules

The agent process itself does not have a tool on `PATH`. A module only affects
the process that loads it, so load it in the same shell that starts the tool:

```sh
bash -lc 'module load dc; dc_shell -f run.tcl'
bash -lc 'module load vcs verdi; vcs -full64 -f sim.f'
```

From Bun, that is one shell command per EDA step:

```ts
const dc = Bun.spawn(
    ["bash", "-lc", "module load dc; dc_shell -f run.tcl"],
    { cwd: "/agent", stdout: "inherit", stderr: "inherit" },
);
process.exit(await dc.exited);
```

`eda-shell` is available for interactive debugging; it loads the modules you
name and then starts a login `bash`:

```sh
eda-shell              # no tool loaded
eda-shell dc pt        # Design Compiler and PrimeTime loaded
module avail
```

### Modules

| Module | Sets |
| --- | --- |
| `vcs` | `VCS_HOME`, `PATH` |
| `verdi` | `VERDI_HOME`, `PATH` |
| `dc` | `PATH` |
| `fc`, `pt`, `fm` | `PATH`, `LD_PRELOAD=/lib64/libudev.so.1` |
| `lc` | `LC_HOME`, `LC_STARTUP_CHECKOUT_LIC=1`, `PATH`, `LD_PRELOAD` |
| `spyglass` | `SPYGLASS_HOME`, `SPYGLASS_LD_PRELOAD=/lib64/libudev.so.1`, `PATH` |
| `vcst` | `VC_STATIC_HOME`, `PATH`, bundled Qt/xcb `LD_LIBRARY_PATH` |

`PDK`, `PDK_ROOT`, `DESIGNWARE_HOME` and `PATH` are ordinary image `ENV`, not
modules, so they are set in every process. Switching PDK variant or root is
just an assignment:

```sh
PDK=gf180mcuD bash -lc 'echo "$PDK_ROOT/$PDK"'
PDK_ROOT=/opt/pdk/pristine bash -lc 'echo "$PDK_ROOT/$PDK"'
```

## No desktop

The image contains no XFCE session, no KasmVNC server, no X server, no desktop
fonts and no GUI helpers, and exposes no port. Tools that open a window need a
display and will not start; use their shell or batch modes instead. For
interactive GUI work use [`synopsys:2025.06`](../2025.06/README.md).

## Kubernetes

[`k8s/synopsys-agent-job.yaml`](k8s/synopsys-agent-job.yaml) runs an agent
project mounted at `/agent`:

```sh
kubectl -n synopsys apply -f synopsys/2025.06-agent/k8s/synopsys-agent-job.yaml
kubectl -n synopsys get job,pod
kubectl -n synopsys logs -f job/synopsys-agent
```

It mounts `/data2` at `/data2` and, for a flow that references it, a PDK root
read-only at `/pdks` (`/opt/pdk` is baked into the image), sets `HOME=/tmp` for
Bun's cache and leaves `command` unset, so the image's entry point runs. Change
the project `hostPath` and `args` before applying.

[`k8s/synopsys-agent-smoke.yaml`](k8s/synopsys-agent-smoke.yaml) checks an
assembled image: trees, modulefiles, PDKs, Bun and the absence of the desktop
stack.

## Build

CI builds this image after `tools`, `vip` and `ciel`, like the desktop image,
and copies the installed trees out of `local.io/synopsys/vcs:2025.06-SP1`,
`.../verdi:2025.06-SP1`, `.../dc:2025.06-SP4`, `.../fc:2025.06`,
`.../pt:2025.06`, `.../fm:2025.06`, `.../lc:2025.06`,
`.../spyglass:2025.06`, `.../vcst:2025.06-SP2`, `.../vip:2023.12`,
`.../ciel-pdk:2026.11` and `.../ciel-pdk-dc:2026.11`. Those images must be in
the registry; a product whose sources did not change keeps its existing image.

Unlike the desktop image, this build stages **no file from the host** (no
KasmVNC RPM): Bun comes from `oven/bun:1`, which BuildKit pulls at build time.
A local build therefore only needs the checkout:

```sh
buildctl --addr tcp://buildkitd.buildkit.svc.cluster.local:1234 build \
  --frontend dockerfile.v0 \
  --local context=synopsys/2025.06-agent \
  --local dockerfile=synopsys/2025.06-agent \
  --opt filename=Containerfile \
  --opt build-arg:EDABASE=local.io/synopsys \
  --opt build-arg:CIEL_VERSION=2026.11 \
  --output type=image,name=local.io/synopsys/synopsys:2025.06-agent,push=true
```

`BUN_IMAGE` can be pointed at a registry mirror when Docker Hub is not
reachable from the builder.

## Layout

```
synopsys/2025.06-agent/
  Containerfile                 assembly: COPY --from the product/vip/ciel images + Bun
  agent/main.ts                 placeholder at the default entry point
  modulefiles/<tool>/...        copy of ../2025.06/modulefiles (keep in sync)
  scripts/eda-shell             interactive shell with modules loaded
  k8s/synopsys-agent-job.yaml   Job running a project mounted at /agent
  k8s/synopsys-agent-smoke.yaml Job: trees, modules, PDKs, Bun, no desktop
```

`modulefiles/` and `scripts/eda-shell` are copies of the desktop image's files
because each image directory is its own build context. When a modulefile or
`eda-shell` changes in [`../2025.06`](../2025.06), copy it here too.

## Environment in the image

```sh
SYNOPSYS=/opt/synopsys
DESIGNWARE_HOME=/opt/designware
PDK_ROOT=/opt/pdk
PDK=sky130A
PATH=/opt/designware/bin:$PATH      # the VIP setup helpers only
MODULEPATH=/opt/modulefiles
```

There are no `VNC_*` or `EDA_MODULES` variables: there is no session to start.
`HOME` is whatever the caller sets; mount a writable one (or use `/tmp`) when
the agent installs packages.

## Runtime fixes carried over from the single-product images

The tool trees are the same as the desktop image's, so the same fixes apply:
`verdi_supp` is integrated under Verdi's `platform/`, the bundled
`libk5crypto.so.3`/`libcrypto.so.1.1` copies are gone from
PrimeTime/Formality/Fusion Compiler/Library Compiler, and the libudev preload
is set by the `fc`/`pt`/`fm`/`lc`/`spyglass` modules. See the desktop
[README](../2025.06/README.md) for the full list; the desktop packages that
are not needed headless are the only thing this image omits.

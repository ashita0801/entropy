# Running ENTROPY in a Dev Container (Docker)

A step-by-step guide to developing ENTROPY inside a Linux container with Kiro IDE and Docker. The container is optional: the normal Windows workflow in the README keeps working.

Configuration: `.devcontainer/devcontainer.json`. Verified on 2026-12-04 (Windows 11, Docker Desktop 29.1.3 with WSL 2, Kiro IDE); see `docs/KIRO_USAGE.md`.

## What the container gives you

- Linux with Node 24 and pnpm 12.23.0, the versions the repository requires.
- Dependencies installed exactly from `pnpm-lock.yaml` (`pnpm install --frozen-lockfile`).
- Kiro's terminal, tools and agent running inside the container, while the editor stays on your computer.
- Ports forwarded to your normal browser: 4173 (integrated site), 5173 (Clockspire alone), 5174 (Gilded Abyss alone).

## 1. One-time setup

1. Install **Docker Desktop** for Windows and choose the **WSL 2** option during setup.
2. Start Docker Desktop and wait until it says **Engine running** (bottom left). The whale icon in the taskbar tray stops animating.
3. Check in a terminal:
   ```
   docker info
   ```
   A line `Server Version: …` means the engine is running. `failed to connect to the docker API` means it is not: start Docker Desktop and try again.
4. Install **Kiro IDE** if you have not already.

## 2. Open ENTROPY in the container

1. In Kiro IDE: **File > Open Folder…** and choose the `entropy` folder (the one that contains `.devcontainer`, `.kiro`, `apps` and `packages`).
2. Open the Command Palette: **Ctrl+Shift+P**.
3. Choose **Dev Containers: Reopen in Container**.
4. Approve **workspace trust** when asked. Only do this for a configuration you trust: it runs setup commands.
5. Wait. The first time, Kiro downloads the image (about 1 GB) and installs the packages, which takes several minutes. To watch progress: Command Palette > **Dev Containers: Show Container Log**.
6. When it is ready, the window title and the bottom-left corner show **Dev Container: ENTROPY**.

Later openings reuse the container and start in seconds.

## 3. Check that you are inside the container

Open the terminal (**Ctrl+`**) and run:

```
uname -s
node --version
pnpm --version
pwd
```

Expected: `Linux`, `v24.x`, `12.23.0`, `/workspaces/entropy`.

Optional, to check the Kiro agent: in the chat of the container window, ask *"Read `.nvmrc` and `.devcontainer/devcontainer.json`, and tell me the Node version and the forwarded ports."* The answer should be 24.7.0 and ports 4173, 5173, 5174.

## 4. Run the tests

```
pnpm check
```

Type checks, the package boundary check and all unit tests. In the container this takes several minutes, because reading files from the shared folder is slower than reading them locally.

## 5. Run the application

Integrated site (both realms, one shared world):

```
pnpm build:site
pnpm start
```

The terminal prints `ENTROPY integrated host: http://127.0.0.1:4173/`. Then:

1. Open the **Ports** panel (next to the terminal).
2. Find port **4173** and open its **Forwarded Address** in your browser.

If 4173 is already in use on your computer (for example the Windows site is running), Kiro forwards to another free port, such as `localhost:61186`. That is normal.

Each app on its own:

```
pnpm dev:clockspire      # port 5173
pnpm dev:gilded-abyss    # port 5174
```

Stop a server with **Ctrl+C** in its terminal.

## 6. Where your data lives

ENTROPY saves the world in the **browser's IndexedDB**, not in the project folder or the container. Each browser, browser profile and web address has its own separate world:

- The container site (for example `localhost:61186`) and the Windows site (`127.0.0.1:4173`) are two different worlds. A task added in one does not appear in the other.
- Edge, Chrome and Firefox each keep their own world, even at the same address. So do different browser profiles and private windows.
- Within one browser, one profile and one address, Clockspire and Gilded Abyss share the same world.

Press **Load Demo** on any new address or browser to get the sample world. For the demo and the owner checklist, use one place: Edge at `http://127.0.0.1:4173/` on Windows.

## 7. What is shared with Windows, and what is not

| Item | Shared with Windows? |
|---|---|
| Source code, docs, `.kiro/` | **Yes**: the same files. An edit on either side shows on the other. |
| `node_modules` (every package) | No: Docker volumes inside the container, so Linux packages never replace your Windows ones. |
| `apps/entropy-host/dist` (the built site) | No: a Docker volume, so the container and Windows each build and serve their own copy. |
| Kiro chat history and sign-in | No: the container window has its own. |
| Browser data (the ENTROPY world) | No: see section 6. |

## 8. Return to Windows

Close the container window, or use **File > Open Folder** and choose the `entropy` folder again. The container keeps its packages for next time.

## 9. What does not run in the container

- The headless-Edge browser checks (`apps/entropy-host/e2e/`) and the `logs\*.cmd` helper scripts need Windows and Microsoft Edge. Run them on Windows.
- Don't run `pnpm start` in the container and on Windows on port 4173 at the same time if you want predictable addresses. Kiro will pick another port for the container if 4173 is taken.

## 10. Troubleshooting

| Problem | What to do |
|---|---|
| `failed to connect to the docker API` | Docker Desktop is not running. Start it and wait for **Engine running**. |
| Image download fails with `TLS handshake timeout` | A network or proxy problem reaching the registry. The ENTROPY image comes from `mcr.microsoft.com`; retry, or check your network or proxy. (On 2026-12-04 Docker Hub timed out on this network but `mcr.microsoft.com` worked.) |
| **Reopen in Container** is missing | Make sure you opened the `entropy` folder itself, the one with `.devcontainer/` inside. |
| Setup fails | Command Palette > **Dev Containers: Show Container Log** and read the last lines. |
| Changed `devcontainer.json` | Command Palette > **Dev Containers: Rebuild Container**. Save your work first: a rebuild stops anything running in the container. Your source files are safe (they live on your computer). |
| `EPERM` writing into `apps/entropy-host/dist` | You are on an old version of the configuration that built into the shared folder. Pull the current `.devcontainer/devcontainer.json` and rebuild the container. |
| The site shows an empty world | Expected on a new address or browser. Press **Load Demo**. |
| Port 4173 opens a different site | The Windows site holds 4173. Use the address the **Ports** panel shows for the container. |

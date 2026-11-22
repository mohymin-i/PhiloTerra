# PhiloTerra

Explore any place on Earth at any moment: Wikipedia, weather and climate, the night sky, history, deep time and more. See [about.md](about.md) for the idea.

## Run it

You need [Node.js](https://nodejs.org) 20.19+ or 22.12+ (the current LTS works).

- **macOS / Linux:** `./launch.sh`
- **Windows:** double-click `launch.cmd`
- **Anywhere:** `npm start`

The first run installs dependencies; then the app opens in your browser. Press Ctrl+C in the terminal to stop it.

Options (add after the command, e.g. `./launch.sh --prod`; with npm use `npm start -- --prod`):

| Option      | What it does                                                   |
| ----------- | -------------------------------------------------------------- |
| `--prod`    | Build the optimised version and serve that (what you'd deploy) |
| `--lan`     | Also serve on your local network, e.g. to try it on your phone |
| `--no-open` | Don't open a browser tab                                       |

Development commands are listed in [CLAUDE.md](CLAUDE.md).

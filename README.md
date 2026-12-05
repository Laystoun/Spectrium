<h1 align="center">Spectrium</h1>

<p align="center">
  Desktop tool for multi-chain blockchain analysis.<br>
  Builds a graph of a wallet's transactions and its counterparties.
</p>

<p align="center">
  <img src="readme-photo/trace-chain.png" alt="Tracing a chain of transactions in Spectrium" width="720">
</p>

Spectrium is a desktop program for **multi-chain blockchain analysis**. It builds a **graph of a wallet's transactions**, so you can see where an address sends funds to, where it receives funds from, and how it is connected to other addresses.

The goal is a single tool and a single interface for exploring on-chain activity, regardless of the network. Support for different blockchains is meant to be added as separate modules, so new networks can be plugged in without touching the rest of the application.

> **Note:** this project is educational and experimental. It is not intended for real-world use.

## Screenshots

<p align="center">
  <img src="readme-photo/first-trans.png" alt="Wallet transactions" width="640"><br>
  <sub>Wallet transactions</sub>
</p>

<p align="center">
  <img src="readme-photo/new-tab.png" alt="Multiple tabs" width="640"><br>
  <sub>Working with several wallets in tabs</sub>
</p>

<p align="center">
  <img src="readme-photo/white-theme.png" alt="Light theme" width="640"><br>
  <sub>Light theme</sub>
</p>

## Features

- Graph of a wallet's transactions and its counterparties
- Tracing chains of transfers between addresses
- Per-transaction details: identifier, time, fee, wallet balance change, status
- Transfer extraction: sender, receiver, amount, asset and its symbol
- Incremental loading: fetch only transactions newer than a given timestamp
- Parallel requests with automatic retries on errors
- Light and dark themes
- Network-specific logic is kept separate from the UI, which makes adding new chains straightforward

## Supported networks

| Network | Status      |
|---------|-------------|
| Solana  | Implemented |
| Bitcoin | Planned     |
| Others  | Planned     |

## Tech stack

| Part     | Technology                     |
|----------|--------------------------------|
| Backend  | Go                             |
| Desktop  | [Wails v2](https://wails.io)   |
| Frontend | HTML / CSS / JavaScript (Vite) |

## Project structure

```
.
├── main.go          # Wails entry point
├── app.go           # backend methods exposed to the frontend
├── internal/
│   ├── config/      # configuration
│   ├── helius/      # Helius API provider
│   └── rpc/
│       └── solana/  # Solana RPC client, balances, tokens, transfers
├── frontend/        # UI (HTML/CSS/JS)
├── readme-photo/    # screenshots for this README
├── build/           # Wails build assets
└── wails.json       # Wails project config
```

## Requirements

- [Go](https://go.dev/dl/)
- [Node.js](https://nodejs.org/) and npm
- [Wails CLI](https://wails.io/docs/gettingstarted/installation): `go install github.com/wailsapp/wails/v2/cmd/wails@latest`
- API access for the networks you want to analyze (for the current Solana module, a [Helius](https://www.helius.dev/) API key)

## Configuration

<!-- TODO: replace with the real variable name used in internal/config or internal/helius -->
Network providers need API keys. Create a `.env` file in the project root:

```env
HELIUS_API_KEY=your-key
```

## Run

```bash
git clone https://github.com/Laystoun/Spectrium.git
cd Spectrium
wails dev
```

`wails dev` starts live development mode with hot reload for the frontend.

## Build

```bash
wails build
```

The executable will appear in `build/bin/`.

## Roadmap

- Bitcoin support
- More networks (EVM chains and others)
- Deeper graph expansion (follow counterparties' transactions)
- Filters by asset, amount and time range
- Export of the graph

## Disclaimer

Spectrium is a learning project. Results may be incomplete or inaccurate, so don't rely on them for financial, legal or investigative decisions.
# Pa-Mine lab: three Fiber testnet nodes for Live mode

This folder sets up the three Fiber nodes that Pa-Mine's Live mode runs against, on **CKB testnet**:

| Role | What it does | RPC | P2P |
|---|---|---|---|
| buyer (node1) | the buyer's "demo wallet": the hub pays the hold invoices from it | `http://127.0.0.1:8227` | `/ip4/127.0.0.1/tcp/8228` |
| seller (node2) | issues, settles and cancels the hold invoices; pays the rider's fee | `http://127.0.0.1:8237` | `/ip4/127.0.0.1/tcp/8238` |
| rider (node3) | receives the delivery fee | `http://127.0.0.1:8247` | `/ip4/127.0.0.1/tcp/8248` |

Channels: **buyer → seller, 3,000 CKB** and **seller → rider, 1,000 CKB**, funded by the opening node. The accepting node adds 100 CKB to each (fnn v0.10.1 requires it), so on the CKB explorer the funding cells show 3,100 and 1,100 CKB. These are the hub's defaults, so the hub needs no configuration.

Allow about 30 minutes. Most of it is waiting for the faucet and for the channels to confirm on CKB testnet.

**Testnet only.** The keys created here sit unencrypted on disk until the first start. Never send mainnet funds to them.

## What you need

- **bash**: Git Bash on Windows, or any bash on Linux and macOS. The scripts detect Git Bash by `cygpath` and pass Windows paths to `fnn.exe` there.
- **curl** and **tar** (both ship with Git for Windows, Linux and macOS).
- **Node 24** for the tools and the hub. There is no `npm install` anywhere.
- About **4,500 testnet CKB** in total, from the faucet (free).

## Files

| Path | What it is |
|---|---|
| `get-fnn.sh` | downloads fnn v0.10.1 from the official release, verifies its sha256 and installs `fnn` and `fnn-cli` into `bin/` |
| `init.sh` | creates a wallet key and a key password for each node |
| `start-nodes.sh`, `stop-nodes.sh` | start the three nodes in the foreground and stop them |
| `config/buyer.yml`, `config/seller.yml`, `config/rider.yml` | node configs: the release's `config/testnet/config.yml` with loopback addresses, the ports above and a node name |
| `rpc.sh`, `cli.sh` | raw JSON-RPC and `fnn-cli` against one node: `./rpc.sh seller node_info`, `./cli.sh seller info` |
| `tools/status.mjs` | addresses to fund, on-chain balances and channels of all three nodes |
| `tools/open-channel.mjs` | opens a channel between two nodes and waits until it is ready |
| `tools/hold-test.mjs`, `tools/two-payee-test.mjs`, `tools/e2e-pay.mjs` | the lab tests behind [`../hub/LAB.md`](../hub/LAB.md) |
| `tools/gen-key.mjs`, `tools/lib.mjs` | key generator; shared helpers of the tools |

Created on your machine and ignored by git: `bin/`, `dl/` (downloads), `nodes/<role>/` (keys and node stores), `secrets/` (passwords) and `logs/`.

## 1. Get fnn v0.10.1 and check it

```bash
cd lab
./get-fnn.sh
```

The script picks the archive for your platform from the [v0.10.1 release](https://github.com/nervosnetwork/fiber/releases/tag/v0.10.1), downloads it into `dl/`, compares its sha256 with the digest below and installs `fnn` and `fnn-cli` into `bin/`. It stops on a mismatch.

| Release asset | sha256 (as shown on the release page) |
|---|---|
| `fnn_v0.10.1-x86_64-windows.tar.gz` | `sha256:d4830db4d73e398d20531a512590f1231c694e4d9d42e3fe882bfd0acb5241ac` |
| `fnn_v0.10.1-x86_64-linux-portable.tar.gz` | `sha256:a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7` |
| `fnn_v0.10.1-aarch64-linux-portable.tar.gz` | `sha256:015241859f52abfd3d3c3debb4081f879b97fca73700ec007488c1468e34e06b` |
| `fnn_v0.10.1-aarch64-darwin-portable.tar.gz` | `sha256:8562ae74db9182412f1bc5032f490a061b63aae22d9ce9038d0bfed340f518c8` |
| `fnn_v0.10.1-x86_64-darwin-portable.tar.gz` | `sha256:cf61e8023aca89d19b02a4a5d8faf328715501c9076a9cde7322c8402bf05be2` |

Prefer to download it yourself? Check it with `sha256sum <file>` (Linux, Git Bash), `shasum -a 256 <file>` (macOS) or `Get-FileHash <file>` (PowerShell), then install it with `./get-fnn.sh <file>`. An `fnn` you built or installed elsewhere works too: set `FNN=/path/to/fnn` (and `FNN_CLI` for `cli.sh`).

At the end the script prints the installed versions, `fnn Fiber v0.10.1 (…)` and `fnn-cli 0.10.1`. Stay on v0.10.1: the hub and these notes were tested with it.

## 2. Create the keys

```bash
./init.sh
```

For each node this writes a random secp256k1 key to `nodes/<role>/ckb/key` and a random password to `secrets/<role>.pass`. It prints no secret and never overwrites a file. To use a testnet key of your own, put it into `nodes/<role>/ckb/key` (64 hex characters, no `0x`) before you run `init.sh`.

On its first start, fnn encrypts `ckb/key` in place with that password (its log says `secret key migration done`), and every later start needs the same password. **Back up `nodes/` and `secrets/` together**, or you lose the funds in the channels.

## 3. Start the nodes

In a terminal of its own:

```bash
./start-nodes.sh
```

It starts the three nodes, waits until each answers on its RPC (`buyer ready at http://127.0.0.1:8227`, …) and keeps running. Logs go to `logs/<role>.log`. Stop the nodes with **Ctrl+C** in that terminal, or with `./stop-nodes.sh` from another one.

- `FIBER_LAB_NODES="seller rider" ./start-nodes.sh` starts a subset.
- `RUST_LOG=debug` makes fnn more verbose.
- **Wrapper hook:** to run each node under a resource limiter or a supervisor, set `FIBER_LAB_WRAPPER` to its command and `FIBER_LAB_WRAPPER_ARGS` to the arguments that go before the fnn command line. Example (Linux): `FIBER_LAB_WRAPPER=systemd-run FIBER_LAB_WRAPPER_ARGS="--user --scope -p MemoryMax=1G" ./start-nodes.sh`.

The nodes listen on 127.0.0.1 only: they talk to each other locally and reach the testnet bootnodes outbound, so no firewall prompt appears.

## 4. Fund the nodes from the faucet

```bash
node tools/status.mjs
```

prints each node's testnet address (`ckt1…`), its free on-chain CKB and its channels. Then, for each of the three addresses:

1. Open the Nervos Pudge Faucet at **https://faucet.nervos.org**.
2. Paste the address, choose **10,000 CKB** and claim. The faucet has a monthly limit per address.

Run `node tools/status.mjs` again after a minute or two until the balances show up. What each node needs at least:

| Node | Needs on-chain | Why |
|---|---|---|
| buyer | ~3,100 CKB | opens the 3,000 CKB channel to the seller, plus ~62 CKB for the change cell and the fee |
| seller | ~1,200 CKB | adds 100 CKB when it accepts the buyer's channel, and opens the 1,000 CKB channel to the rider |
| rider | ~200 CKB | adds 100 CKB when it accepts the seller's channel |

**The rider needs CKB of its own.** fnn v0.10.1 refuses to accept a channel with less than 100 CKB from the accepting side (`The funding amount (0) should be greater than or equal to 10000000000`), so a rider node with no on-chain CKB cannot receive a channel. The faucet is the easy way. [`../hub/LAB.md`](../hub/LAB.md) describes how our rider got its CKB without the faucet: a cooperative close of a short-lived channel whose `close_script` paid the rider.

## 5. Open the channels

```bash
node tools/open-channel.mjs --from buyer --to seller --ckb 3000
node tools/open-channel.mjs --from seller --to rider --ckb 1000 --public true
```

Each command connects the peers, calls `open_channel`, prints the state changes and ends with `channel-ready` once the funding transaction is confirmed, typically after 50–90 seconds. The accepting node adds its 100 CKB share by itself. `node tools/status.mjs` now shows both channels as `ChannelReady`.

`channel-ready` reports `local 2900 CKB, remote 0 CKB` for the buyer channel: 100 CKB of each side's funding stays locked as a reserve and cannot be spent. The seller likewise has 900 CKB to spend on the rider channel.

## 6. Optional: run the lab tests

They move a few testnet CKB over the new channels, and print and record what Fiber does. The results of our runs are in [`../hub/LAB.md`](../hub/LAB.md).

```bash
node tools/hold-test.mjs            # hold invoice with an external hash: settle, cancel, duplicate hash (1 CKB each)
node tools/two-payee-test.mjs       # one secret, two payees: tests A to E (up to 5 CKB at a time)
node tools/e2e-pay.mjs --count 5    # five plain 1 CKB payments buyer -> seller, with latencies
```

`two-payee-test.mjs` and `e2e-pay.mjs` write a JSON record to `logs/`. `two-payee-test.mjs B,E` runs a subset.

## 7. Run the hub

```bash
cd ../hub
node test/e2e.mjs           # optional: the whole flow through the hub API on the real channels, 21 checks
node server.mjs             # hub API and web app on http://127.0.0.1:8790/
```

The end-to-end test starts its own hub on a free port and checks the final Fiber states on all three nodes. On startup, `server.mjs` checks that every node is on CKB testnet and reconnects the peers. [`../hub/README.md`](../hub/README.md) lists the environment variables and the API.

Every delivered order moves CKB from the buyer to the seller and the rider. `node rebalance.mjs` in `hub/` moves liquidity back when the buyer runs low.

## 8. Open Live mode

Open **http://127.0.0.1:8790/?mode=live**, the web app served by the hub. The badge at the top says *Live*. The page talks to the hub once you close the intro with **Open the studio** (or add `&intro=0`).

- Tap **Mine** on the buyer phone: your browser makes the secret, the hub creates a hold invoice for its hash on the seller node, and the demo wallet pays it (**locked**).
- **Book rider** on the seller phone locks the rider's fee with the same hash on the rider node (**shipped**).
- On the rider phone, scan or paste the buyer's code: the check runs offline in the browser, and the hand-over settles both holds (**delivered**). Or mark a refusal at the door: both holds are cancelled and the buyer is refunded (**refused**).
- One role per screen: `?mode=live&role=buyer`, `seller`, `rider` or `live`.
- `node record.mjs` in `hub/` records a session into `web/data/` for Replay mode.

## 9. Stop and restart

Ctrl+C in the `start-nodes.sh` terminal stops the nodes: they get the interrupt and time to shut down. `./stop-nodes.sh` does the same from another terminal and, as a last resort, force-stops any fnn process that still runs from `bin/`. On Windows a node stopped from outside its terminal ends at once, so prefer Ctrl+C while channels are open.

`./start-nodes.sh` brings the nodes back with their channels. Stop the hub before the nodes.

**Unattended operation.** `start-nodes.sh` runs in the foreground and does not restart a node that crashes or a machine that reboots. For a demo that runs for days, start the nodes and the hub under a supervisor (systemd, a scheduled task or launchd) that restarts them. First copy `config/<role>.yml` to `nodes/<role>/config.yml` (the script prefers that file) and turn on `store_sync_writes: true` there, so a hard stop cannot lose channel state. For a hub reachable from the internet, set `HUB_PUBLIC=1`: [`../hub/README.md`](../hub/README.md) lists what it changes.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `fnn not found in …/bin` | run `./get-fnn.sh`, or set `FNN` |
| a node exits right after the start | read `logs/<role>.log`; a wrong password for an encrypted `ckb/key` is the usual cause |
| `fnn-cli` fails with `invalid multiaddr` in Git Bash | Git Bash rewrites `/ip4/…` arguments into Windows paths; `cli.sh` sets `MSYS_NO_PATHCONV=1` |
| `fnn-cli` or `curl` get HTTP 503 | a local HTTP proxy is in the way; the scripts set `NO_PROXY=127.0.0.1,localhost`, do the same in your shell |
| `open-channel.mjs` warns about on-chain CKB, or fails with `The funding amount (0) should be …` | both sides of a channel need on-chain CKB, the accepting side at least 100 CKB plus ~62 for change and fee; fund them (step 4) |
| `open-channel.mjs` waits longer than a few minutes | CKB testnet is slow at times; it gives up after 20 minutes |
| the hub answers 502 or 504 | `node tools/status.mjs`: are all three nodes up and both channels `ChannelReady`? |
| the buyer has too little outbound liquidity | `cd hub && node rebalance.mjs` |

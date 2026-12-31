# ANTVERSE Exchange | BMverse

## Public terminal at [bmverse.io/dex](https://bmverse.io/dex/)

The default static build quotes the existing ANTv/USDT PancakeSwap V3 market on BNB Chain. Liquidity can be too thin to sell even small amounts. Inspect both directions and review approvals, output limits and gas in your wallet. No trade is guaranteed. Liquidity supports creating full-range V3 positions, inspecting a position ID, fee collection and full withdrawal through the PancakeSwap V3 position manager. Custom range configuration opens PancakeSwap. These live writes require wallet authorization and have not been exercised with real funds. NFT Studio can export metadata and deploy an independent open-mint contract. That contract is separate from the official paid collection. Private Circle services and fiat purchases are disabled on the static site.

Run `npm ci`, `npm test` and `node publish.mjs` with Node 22 on Linux. Serve `dist` as the site root and visit `/dex/`. Publish just the contents of `dist/dex` under the existing site's dex directory. Preserve the rest of the site. No server secrets belong in static files.

### Activating official markets

After reviewing and deploying the BNB vault, prepare the production plan and recompute both salts as described below. Set RPC_56, RPC_1, RPC_137, RPC_5042, RPC_42161, RPC_43114, RPC_8453 and RPC_10 to trusted endpoints. Run `node preflight.mjs` before any destination deployment. For a configured release use `PUBLISH_REGISTRY=yes node publish.mjs` with verified deployments.json entries. This checks occupied addresses, backing and selected contract fields. Verify code, owners, reward contracts and token addresses independently. The bridge relies on the operator to attest actual deposits and burns. Per-chain caps alone cannot enforce aggregate backing.

## Marketplace and LP vault release

The standalone marketplace entry is [bmverse.io/dex/market/](https://bmverse.io/dex/market/). Serve the entire dex folder including market/index.html. The buyer selects the network on each asset. Payment and minting occur on that same network. No checkout sends funds while the deployment registry is empty.

The catalog combines the 32 names in [BMverse frontend](https://github.com/beautifullminds/bmverse-frontend/blob/61cee9bdf296c456979b3ef8b7b63c72cad0f698/platform/lib/nfts.ts), additional platform artwork, five galaxy images and six epic assets. The 51 entries are proposed editions. Review the titles, artwork associations, rights and availability before listing. Missing images block checkout. Prices were sampled once per character from 100 to 1,000 ETH inclusive and saved in catalog.json. Galaxy editions cost 10,000 ETH each. ETH quotes settle in 18-decimal WETH. Other items start at 100 USDC using six decimals. No automatic fiat conversion is performed.

1. Verify and pin durable media before creating listings. Changing an image URL changes the embedded metadata. Independently verify the payment token contract on each chain. Omit ETH listings where no approved WETH exists.
2. Set treasury, weth, usd and market per chain in deployments.json. Generate unsigned multisig data with `node listings.mjs 1 AV003 1` for one edition of AV003 on Ethereum. Review the arguments with the collection owner. Record the confirmed Listed event number in that chain's items object under AV003. Each network needs separate inventory. Do not list the same global one-of-one on multiple networks.
3. Run the registry build above. It checks each configured listing's payment token, precision, treasury, metadata, availability and price. The UI checks again before submitting. These checks cannot prove the authenticity of a token solely from its decimals.
4. Deploy LPVault against an independently verified ExchangeV2 pool and set lpVault on that chain. The ERC-4626 vault holds fungible LP tokens. It uses 24-decimal shares for 18-decimal LP assets. Depositing does not stake in Rewards. The separate bridge vault holds backing on BNB Chain. V3 NFT positions stay in their owner's wallet.

The [V3 position escrow proposal](V3-REVIEW.md) is for local review only. It has no deployment entry or UI. Never send a position directly to a vault.

## Local contracts and deployment guide

Unaudited. No token, LP, NFT or vault has been deployed to a public chain by this package. No private keys are included.

## Exchange V2

Run `npm ci`, `npm test` and `npm start` with Node 24. Open http://127.0.0.1:8787. The default private demo uses simulated balances. An optional browser test uses Python Playwright and Chromium. Run `python browser_test.py` against a freshly started local demo with no wallet extensions.

| Screen | Behavior |
| --- | --- |
| Swap | Constant-product ANTVERSE/USDC trades with a ten-minute deadline, minimum output, fee breakdown and ANTVERSE rebate claim |
| Limit | Escrow a fixed input and specify minimum output. Anyone can trigger a full fill on the pool. The order owner receives output. Cancel to reclaim an unfilled order, including after expiry. |
| Liquidity | Ratio matching, LP share previews, proportional redemption and fees retained in reserves |
| Farm | Stake LP tokens, withdraw principal at any time and claim ANTVERSE separately |
| Activity | Seven UTC dates of executed pool trades, counting the USDC side once. Orders, deposits and NFT activity do not count toward swap volume. |
| NFT Studio | Generate Orbit, Crystal or Bloom artwork, choose a color, or provide an image URI. Use generated artwork to embed a snapshot in the metadata. |
| Market and Nesting | Buy two editions, escrow them as a parent and child, view active pairs and release both by parent ID. The vault holds both tokens until release. Nesting does not alter their metadata. |

### Fee and reward assumptions

The 0.30% swap fee applies to the input used by the AMM. A separate ANTVERSE fee is 0.05% of gross sell input or gross buy output, rounded down in token base units. One fifth of that fee, rounded down, is credited to the trader for later claim. The rest accrues to liquidity providers inside the pool. With a 100 ANTVERSE sell, 0.05 is charged, 0.01 is claimable and 0.04 stays with LPs. The AMM prices the remaining 99.95 before its own fee. Reserve balances exclude unclaimed rebates and open order escrow.

A separate 30-day schedule starts on funding. A single sponsor deposits the whole budget. The demo uses 30,000 test ANTVERSE. The LP stream gets 80% by staked LP amount and time. The nesting stream gets 20% by active pair count and time. Claims do not mint tokens. A stake or pair cannot earn during periods before it joins. Clicking, approvals, deposits alone and repeated nesting in the same block earn no extra allocation. Rates depend on other positions. No volume, price or yield target is guaranteed.

After expiry, anyone may settle idle intervals and rate rounding back to the original sponsor. Earned but unpaid rewards stay reserved. Fractional index and user rounding dust can remain. Use the intended sponsor wallet for funding. Keep the pool, vault, treasury and NFT collection addresses distinct. Never send NFTs or tokens directly to the vault. Use stake or nest. Approvals can persist after failed operations.

### Deployment changes

The frontend requires ExchangeV2 for pool addresses. Deploy a fresh pool and use its address in the pool field. Existing LP shares do not migrate automatically. After configuring the pool and marketplace, use Deploy to create Rewards with the planned whole-token budget, record its address in rewards and restart. Verify lp, editions, reward and requiredFunding on chain. Fund or settle rewards handles the sponsor transaction and later settlement. No campaign runs on a public chain by default.

This release uses one pair per configured chain. It includes no automatic order keeper, concentrated liquidity, multi-hop router, derivatives, automated market-making bot or liquidity capital. Network menus indicate available integrations. They do not establish funded markets. The local browser checks cover the app screens. Live Circle calls, external providers, multisig operations and chain deployments need separate verification.
## Paid NFT marketplace and address parity

Local fixtures only. Do not send funds or NFTs to these addresses.

| Contract | Local CREATE2 example | Salt (decimal) |
| --- | --- | --- |
| WrappedANTVERSE | `0x2CD2fec78e659dD9f812052D2750A16AFbDEC0DE` | 50164370 |
| Marketplace | `0xC52e44Ce752C1db30E24C651A5dcDd0C7cA00001` | 3072673 |

The suffix checks use EIP-55 casing. Some wallets display lowercase addresses. One ERC-721 collection per network shares the same address. Each paid mint gets a sequential ID. Identify the NFT by chain ID, collection and token ID together. Each network has independent inventory. A unique item listed once on seven networks can sell seven times. For a global one-of-one, list on one network only.

In the local demo, select the network using the header, connect the wallet and choose an edition. Each listing has a single fixed currency, either native USDC or ANTVERSE. The buyer needs that asset and gas on the chosen network. An allowance transaction may precede checkout. The buy transaction transfers the exact price to the listed treasury and mints to the buyer atomically. A revert leaves the NFT unminted and payment uncollected. Gas and prior approvals may remain. No automatic cross-chain payment, card capture or royalty distribution occurs.

For custom editions outside the public catalog, use NFT Studio to prepare metadata and a listing per network. The collection owner can publish directly. Other wallets export unsigned list calldata for independent review and execution by the owner multisig. Check chain, collection, decimals, treasury, supply, price and metadata. To delist, the owner calls close(item). Existing editions stay transferable. Prefer pinned IPFS assets. The demo has two test editions and a separate free mint fixture. Production uses only the paid collection.

### Regenerate production salts

Prepare plan.json with real verified inputs. On a little-endian Linux machine with GCC and OpenMP run the following after npm ci.

```sh
gcc -O3 -march=native -fopenmp vanity.c -o vanity
node search.mjs plan.json
```

Record the two printed integers in salt and collectionSalt respectively, then run node deterministic.mjs plan.json. The search covers a 32-bit salt range and can take time. It verifies checksum casing with ethers. The plan rejects nonmatching outputs. Use the same reviewed plan on all supported destinations. Never use the fixture operator or vault.


## Cross-chain address and liquidity

The target chains are Ethereum, Polygon PoS, Arbitrum One, Avalanche C-Chain, Base, OP Mainnet and Arc. The existing BNB token cannot change address. Solana uses a different address format. ANTv is a display label only. EVM addresses accept 0–9 and A–F. The required suffixes are DEC0DE and A00001. Always verify the entire checksummed address and chain ID.

Run `node deterministic.mjs plan.example.json` for an offline example. The example addresses, supply cap and decimals are placeholders. Never fund or deploy the example. For production create a local plan.json with the same keys, using verified inputs. Use a single operator multisig address already deployed on every destination, a BNB vault, the original decimals and one common per-chain cap in whole token units as a string. The cap alone cannot enforce global supply. Never put secrets here.

Run `node deterministic.mjs plan.json` to compute the CREATE2 address. Freeze the compiler, sources, dependencies, salt and constructor inputs for all chains. Changing any input can change the address. The app checks the deterministic deployment proxy runtime against the local Anvil reference on the selected chain. Confirm that proxy, multisig code and ownership, destination availability and RPC responses on all seven before deploying anywhere. Stop if any differ. Circle Console’s ordinary contract creation flow does not guarantee address parity. The Deploy tab uses the connected EVM wallet and the deterministic proxy for wrapped tokens. No Circle API key authorizes that action. The parity test runs seven independent local chain IDs with the same sample inputs. It does not contact public RPCs.

The Buy tab requires an existing liquid pair. On live networks users choose a [USDC provider](https://www.usdc.com/providers) to fund their own wallet, then return to check native USDC and review a separate swap. [Circle Mint](https://www.circle.com/circle-mint) is for eligible institutions. This app never collects bank or card information, handles fiat, verifies a particular fiat payment or submits an automatic trade. Provider availability and fees vary. Arc also offers optional embedded USDC funding. See [Circle setup](CIRCLE.md).

Liquidity calculates a matching second asset, estimated LP shares, position value in token units and proportional withdrawal previews. Swaps display price impact excluding the pool fee. Estimates can change. Fees accrue inside reserves. LPs bear price divergence, contract and bridge risks. Each chain needs its own liquidity.

## Start on Windows

Extract the ZIP, open PowerShell in the antverse folder and use Node.js 24 with npm.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd start
```

Open http://127.0.0.1:8787 in Chrome. On Linux or macOS use npm instead of npm.cmd. Keep ports 18545 and 8787 free. Stop the server with Ctrl+C before testing again. The server spawns Foundry Anvil using the platform npm package. If installation omits optional packages, reinstall with optional dependencies enabled.

Local mode creates fresh test tokens, a pool with 1,000,000 demo ANTVERSE and 10,000 demo USDC, and an ERC-721 collection. This arbitrary ratio is only a test fixture. Everything resets on restart. Never transfer assets to these development addresses. Keep the server on loopback.

Try a swap of 1 USDC, reverse the arrow, or add both assets under Liquidity. LP shares have 18 decimals. The AMM charges 0.30% plus the ANTVERSE fee described above, with 0.5% minimum-output tolerance and a ten-minute trade deadline. The amounts in Add are maximums. Unused approvals may remain. NFT Studio accepts a hosted image URI and embeds the JSON in the token URI. Pin artwork separately for durability. Only the demo Studio permits free minting. Metadata cannot be changed by the creator.

## Circle connectivity

Open the [Circle and Arc guide](CIRCLE.md) for server-only API configuration, public network checks and wallet operations. The Circle tab supports Arc wallet balances, USDC and EURC sends and swap estimates, Gateway balance lookup, Earn and Borrow discovery, and optional Onramp sessions. Run npm run check-arc and npm run check-circle to distinguish network readiness from account permissions.

The Chains page lists the 39 mainnets in the [native USDC directory](https://developers.circle.com/stablecoins/usdc-contract-addresses) at packaging. Bridge Kit 1.17.7 reports 26 mainnets. The bridge uses injected wallets, including window.solana for Solana and window.ethereum for EVM. Actual route and fee availability require a successful estimate and working RPCs. The other 13 entries are informational. Circle's bridge moves USDC only. BNB Smart Chain is separate. Solana ANTVERSE is outside this EVM issuance system. Reconcile any existing supply on Solana and other chains before setting caps.

## Production preparation

1. Have an independent team review the contracts, origin token behavior, custody, finality rules, RPCs and signing controls. Test on staging forks. No external audit or live network tests were performed. The app is an operator workstation, not a public web host.
2. Verify BNB chain 56 ANTVERSE at 0xf9FA938a18D73246298ef99C7d6D75DCA7Eb2A48, its decimals, mint authority, supply and exact-transfer behavior. Rebasing or taxed assets are unsupported. Choose a multisig on each chain and explicit outstanding issuance caps. Operator keys cannot be rotated in these contracts. Use a multisig whose signers can rotate.
3. Copy deployments.example.json to deployments.json. To expose real wallet actions only after review, set $env:ENABLE_MAINNET="yes" in PowerShell and start the server. Unset with Remove-Item Env:ENABLE_MAINNET. Connect the intended wallet and verify chain and calldata before every signature. The local RPC proxy is disabled in this mode.
4. Deploy the Vault once on BNB. Record the vault address. On Ethereum (1), Arc (5042), Polygon PoS (137), Arbitrum One (42161), Base (8453), OP Mainnet (10) and Avalanche C-Chain (43114), use the same plan.json and Review CREATE2 deployment for WrappedANTVERSE on each chain. Supply starts at zero. Save each address as ant. Restart after config changes. Check runtime code, source, parameters and chain IDs independently.
5. Use Review paid NFT deployment and deploy ExchangeV2 separately on each selected chain. Save market and pool and restart. Recheck USDC addresses before signing. Pool creation does not supply capital. The first depositor sets the ratio. Protect initial funding from front-running, verify reserves immediately before funding and use a private or atomic launch procedure reviewed by your team. Never use the demo price as a valuation.

## Manual ANTVERSE transfers

Generate artifacts.json with npm run artifacts and use the compiled ABIs with a reviewed contract interface. There is no automated relayer. Approve only the intended amount to Vault and call lock(destination,recipient,rawAmount). On return, call redeem(bscRecipient,rawAmount) on that destination's WrappedANTVERSE. Verify the recipient and deployment first. Lock and burn require a cooperating operator to finish, with no automatic refunds.

Set RPC_56 and RPC_<destination ID> in the operator environment. Run node attest.mjs SOURCE_CHAIN_ID TX_HASH LOG_INDEX with the receipt's block-wide log index. This prepares unsigned issue or release calldata from the configured emitter after the RPC reports finality. If finalized is unsupported, the tool stops. Independently verify the event, finality, chain, amount, recipient, transaction and canonical contracts with another provider before multisig approval. Track pending transfers and reconcile per-chain outstanding supply against locked balances. Stop signing on any discrepancy.

The operator is trusted. Contracts prevent reuse of the same event ID locally and limit issuance, but cannot authenticate remote events. A compromised operator can invent claims or release backing. This is not a trustless bridge. No live attestation, Circle Wallets request, cross-chain transfer, mainnet deployment, or production liquidity has been verified.

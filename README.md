# ANTVERSE Exchange | BMverse

Local development release, unaudited. No token, LP, NFT or vault has been deployed to a public chain by this package. No private keys are included.

## Paid NFT marketplace and address parity

Local fixtures only. Do not send funds or NFTs to these addresses.

| Contract | Local CREATE2 example | Salt (decimal) |
| --- | --- | --- |
| WrappedANTVERSE | `0x3A26f938ad8a484E4989746623c081fe3dDEC0DE` | 512516894 |
| Marketplace | `0xC52e44Ce752C1db30E24C651A5dcDd0C7cA00001` | 3072673 |

The suffix checks use EIP-55 casing. Some wallets display lowercase addresses. One ERC-721 collection per network shares the same address. Each paid mint gets a sequential ID. Identify the NFT by chain ID, collection and token ID together. Each network has independent inventory. A unique item listed once on five networks can sell five times. For a global one-of-one, list on one network only.

In Market, select the network using the header, connect the wallet and choose an edition. Each listing has a single fixed currency, either native USDC or ANTVERSE. The buyer needs that asset and gas on the chosen network. An allowance transaction may precede checkout. The buy transaction transfers the exact price to the listed treasury and mints to the buyer atomically. A revert leaves the NFT unminted and payment uncollected. Gas and prior approvals may remain. No automatic cross-chain payment, card capture or royalty distribution occurs.

Use NFT Studio to prepare metadata and a listing per network. The collection owner can publish directly. Other wallets export unsigned list calldata for independent review and execution by the owner multisig. Check chain, collection, decimals, treasury, supply, price and metadata. To delist, the owner calls close(item). Existing editions stay transferable. Prefer pinned IPFS assets. The demo has two test editions and a separate free mint fixture. Production uses only the paid collection.

### Regenerate production salts

Prepare plan.json with real verified inputs. On a little-endian Linux machine with GCC and OpenMP run the following after npm ci.

```sh
gcc -O3 -march=native -fopenmp vanity.c -o vanity
node search.mjs plan.json
```

Record the two printed integers in salt and collectionSalt respectively, then run node deterministic.mjs plan.json. The search covers a 32-bit salt range and can take time. It verifies checksum casing with ethers. The plan rejects nonmatching outputs. Use the same reviewed plan on all supported destinations. Never use the fixture operator or vault.


## Cross-chain address and liquidity

The target chains are Ethereum, Polygon PoS, Arbitrum One, Avalanche C-Chain and Arc. The existing BNB token cannot change address. Solana uses a different address format. ANTv is a display label only. EVM addresses accept 0–9 and A–F. The required suffixes are DEC0DE and A00001. Always verify the entire checksummed address and chain ID.

Run `node deterministic.mjs plan.example.json` for an offline example. The example addresses, supply cap and decimals are placeholders. Never fund or deploy the example. For production create a local plan.json with the same keys, using verified inputs. Use a single operator multisig address already deployed on every destination, a BNB vault, the original decimals and one common per-chain cap in whole token units as a string. The cap alone cannot enforce global supply. Never put secrets here.

Run `node deterministic.mjs plan.json` to compute the CREATE2 address. Freeze the compiler, sources, dependencies, salt and constructor inputs for all chains. Changing any input can change the address. The app checks the deterministic deployment proxy runtime against the local Anvil reference on the selected chain. Confirm that proxy, multisig code and ownership, destination availability and RPC responses on all five before deploying anywhere. Stop if any differ. Circle Console’s ordinary contract creation flow does not guarantee address parity. The Deploy tab uses the connected EVM wallet and the deterministic proxy for wrapped tokens. No Circle API key authorizes that action. The parity test runs five independent local chain IDs with the same sample inputs. It does not contact public RPCs.

The Buy tab requires an existing liquid pair. On live networks users choose a [USDC provider](https://www.usdc.com/providers) to fund their own wallet, then return to check native USDC and review a separate swap. [Circle Mint](https://www.circle.com/circle-mint) is for eligible institutions. This app never collects bank or card information, handles fiat, verifies a particular fiat payment or submits an automatic trade. Provider availability and fees vary. No embedded checkout is enabled.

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

Try a swap of 1 USDC, reverse the arrow, or add both assets under Liquidity. LP shares have 18 decimals. The AMM charges 0.30% retained by the pool, with 0.5% minimum-output tolerance and a ten-minute trade deadline. The amounts in Add are maximums. Unused approvals may remain. NFT Studio accepts a hosted image URI and embeds the JSON in the token URI. Pin artwork separately for durability. Only the demo Studio permits free minting. Metadata cannot be changed by the creator.

## Circle connectivity

The optional server-side CIRCLE_API_KEY environment variable enables a read-only Circle Wallets list check. Inject a restricted key through a local secret manager and run npm.cmd run check-circle. No secret is sent to the browser. The check does not authorize signing or indicate Circle Mint approval. Do not paste credentials into chat. No Circle-hosted signer or account funds are used.

The Chains page lists the 39 mainnets in the [native USDC directory](https://developers.circle.com/stablecoins/usdc-contract-addresses) at packaging. Bridge Kit 1.17.7 reports 26 mainnets. The bridge uses injected wallets, including window.solana for Solana and window.ethereum for EVM. Actual route and fee availability require a successful estimate and working RPCs. The other 13 entries are informational. Circle's bridge moves USDC only. BNB Smart Chain is separate. Solana ANTVERSE is outside this EVM issuance system. Reconcile any existing supply on Solana and other chains before setting caps.

## Production preparation

1. Have an independent team review the contracts, origin token behavior, custody, finality rules, RPCs and signing controls. Test on staging forks. No external audit or live network tests were performed. The app is an operator workstation, not a public web host.
2. Verify BNB chain 56 ANTVERSE at 0xf9FA938a18D73246298ef99C7d6D75DCA7Eb2A48, its decimals, mint authority, supply and exact-transfer behavior. Rebasing or taxed assets are unsupported. Choose a multisig on each chain and explicit outstanding issuance caps. Operator keys cannot be rotated in these contracts. Use a multisig whose signers can rotate.
3. Copy deployments.example.json to deployments.json. To expose real wallet actions only after review, set $env:ENABLE_MAINNET="yes" in PowerShell and start the server. Unset with Remove-Item Env:ENABLE_MAINNET. Connect the intended wallet and verify chain and calldata before every signature. The local RPC proxy is disabled in this mode.
4. Deploy the Vault once on BNB. Record the vault address. On Ethereum (1), Arc (5042), Polygon PoS (137), Arbitrum One (42161) and Avalanche C-Chain (43114), use the same plan.json and Review CREATE2 deployment for WrappedANTVERSE on each chain. Supply starts at zero. Save each address as ant. Restart after config changes. Check runtime code, source, parameters and chain IDs independently.
5. Use Review paid NFT deployment and deploy Pool separately on each selected chain. Save market and pool and restart. Recheck USDC addresses before signing. Pool creation does not supply capital. The first depositor sets the ratio. Protect initial funding from front-running, verify reserves immediately before funding and use a private or atomic launch procedure reviewed by your team. Never use the demo price as a valuation.

## Manual ANTVERSE transfers

Generate artifacts.json with npm run artifacts and use the compiled ABIs with a reviewed contract interface. There is no automated relayer. Approve only the intended amount to Vault and call lock(destination,recipient,rawAmount). On return, call redeem(bscRecipient,rawAmount) on that destination's WrappedANTVERSE. Verify the recipient and deployment first. Lock and burn require a cooperating operator to finish, with no automatic refunds.

Set RPC_56 and RPC_<destination ID> in the operator environment. Run node attest.mjs SOURCE_CHAIN_ID TX_HASH LOG_INDEX with the receipt's block-wide log index. This prepares unsigned issue or release calldata from the configured emitter after the RPC reports finality. If finalized is unsupported, the tool stops. Independently verify the event, finality, chain, amount, recipient, transaction and canonical contracts with another provider before multisig approval. Track pending transfers and reconcile per-chain outstanding supply against locked balances. Stop signing on any discrepancy.

The operator is trusted. Contracts prevent reuse of the same event ID locally and limit issuance, but cannot authenticate remote events. A compromised operator can invent claims or release backing. This is not a trustless bridge. No live attestation, Circle Wallets request, cross-chain transfer, mainnet deployment, or production liquidity has been verified.
